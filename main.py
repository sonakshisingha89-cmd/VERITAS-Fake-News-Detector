import logging
import os
import re
import tempfile
import threading
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal
from urllib.parse import urlparse

import pandas as pd
from duckduckgo_search import DDGS
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, field_validator
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, precision_score, recall_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from threadpoolctl import threadpool_limits


logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("veritas")

BASE_DIR = Path(__file__).resolve().parent
DATASET_PATH = BASE_DIR / "dataset.csv"
LABELS = ("REAL", "MISLEADING", "FABRICATED")
VERDICTS = {
    "REAL": "VERIFIED AUTHENTIC",
    "MISLEADING": "MISLEADING CONTEXT",
    "FABRICATED": "FABRICATED CLAIM",
}
_model_lock = threading.RLock()
_model: Pipeline | None = None
_sample_count = 0

_CLICKBAIT_TERMS = {
    "breaking", "exposed", "guaranteed", "miracle", "secret", "shocking",
    "unbelievable", "urgent", "instantly", "conspiracy", "cure", "everyone",
}
_WORD_PATTERN = re.compile(r"[a-z0-9]{3,}")
_SEARCH_STOP_WORDS = {
    "about", "after", "again", "also", "and", "are", "because", "been",
    "before", "being", "but", "can", "claim", "could", "does", "during",
    "from", "have", "into", "just", "more", "most", "not", "news", "over",
    "said", "some", "than", "that", "the", "their", "there", "these",
    "they", "this", "those", "through", "under", "very", "was", "were",
    "what", "when", "where", "which", "while", "with", "would",
}


def create_pipeline() -> Pipeline:
    return Pipeline(
        [
            ("tfidf", TfidfVectorizer(ngram_range=(1, 2), stop_words="english")),
            ("classifier", LogisticRegression(max_iter=1000, class_weight="balanced")),
        ]
    )


def read_dataset() -> pd.DataFrame:
    if not DATASET_PATH.is_file():
        raise RuntimeError(f"Training dataset not found: {DATASET_PATH}")
    frame = pd.read_csv(DATASET_PATH, dtype=str, keep_default_na=False)
    if not {"text", "label"}.issubset(frame.columns):
        raise RuntimeError("dataset.csv must contain text and label columns.")
    frame = frame.loc[:, ["text", "label"]].copy()
    frame["text"] = frame["text"].str.strip()
    frame["label"] = frame["label"].str.strip().str.upper()
    frame = frame[(frame["text"] != "") & (frame["label"] != "")]
    invalid_labels = sorted(set(frame["label"]) - set(LABELS))
    if invalid_labels:
        raise RuntimeError(f"dataset.csv contains unsupported labels: {', '.join(invalid_labels)}")
    if frame.empty or frame["label"].nunique() < 2:
        raise RuntimeError("dataset.csv needs examples from at least two labels.")
    return frame.reset_index(drop=True)


def train_pipeline(frame: pd.DataFrame) -> Pipeline:
    pipeline = create_pipeline()
    with threadpool_limits(limits=1):
        pipeline.fit(frame["text"], frame["label"])
    return pipeline


def evaluate_dataset() -> dict:
    with _model_lock:
        frame = read_dataset()
        if frame["label"].value_counts().min() < 2:
            raise ValueError("Each label needs at least two examples for a stratified split.")
        x_train, x_test, y_train, y_test = train_test_split(
            frame["text"],
            frame["label"],
            test_size=0.2,
            random_state=42,
            stratify=frame["label"],
        )
        training_frame = pd.DataFrame({"text": x_train, "label": y_train})
        evaluation_model = train_pipeline(training_frame)
        predictions = evaluation_model.predict(x_test)
        return {
            "total_samples": len(frame),
            "train_samples": len(x_train),
            "test_samples": len(x_test),
            "accuracy": float(accuracy_score(y_test, predictions)),
            "precision": float(precision_score(y_test, predictions, labels=LABELS, average="macro", zero_division=0)),
            "recall": float(recall_score(y_test, predictions, labels=LABELS, average="macro", zero_division=0)),
            "f1_score": float(f1_score(y_test, predictions, labels=LABELS, average="macro", zero_division=0)),
            "labels": list(LABELS),
            "confusion_matrix": confusion_matrix(y_test, predictions, labels=LABELS).tolist(),
        }


def load_model() -> None:
    global _model, _sample_count
    with _model_lock:
        frame = read_dataset()
        trained_model = train_pipeline(frame)
        _model = trained_model
        _sample_count = len(frame)
        logger.info("Local classifier trained on %d labeled examples.", _sample_count)


@asynccontextmanager
async def lifespan(_: FastAPI):
    load_model()
    yield


app = FastAPI(title="Veritas Local News Verifier", lifespan=lifespan)


class VerifyRequest(BaseModel):
    text: str = Field(min_length=12, max_length=12000)

    @field_validator("text")
    @classmethod
    def normalize_text(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 12:
            raise ValueError("Enter at least 12 non-whitespace characters.")
        return value


class TrainRequest(BaseModel):
    text: str = Field(min_length=12, max_length=12000)
    label: Literal["REAL", "MISLEADING", "FABRICATED"]

    @field_validator("text")
    @classmethod
    def normalize_text(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 12:
            raise ValueError("Enter at least 12 non-whitespace characters.")
        return value


@app.get("/")
def serve_home():
    return FileResponse(BASE_DIR / "index.html")


@app.get("/style.css")
def serve_styles():
    return FileResponse(BASE_DIR / "style.css", media_type="text/css")


@app.get("/script.js")
def serve_script():
    return FileResponse(BASE_DIR / "script.js", media_type="application/javascript")


@app.get("/api/stats")
def get_stats():
    with _model_lock:
        if _model is None:
            raise HTTPException(status_code=503, detail="The local classifier is not ready.")
        return {"total_samples": _sample_count}


@app.get("/api/evaluate")
def get_evaluation():
    try:
        return evaluate_dataset()
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.post("/api/train")
def add_training_example(request: TrainRequest):
    global _model, _sample_count
    with _model_lock:
        current_frame = read_dataset()
        new_row = pd.DataFrame([{"text": request.text, "label": request.label}])
        updated_frame = pd.concat([current_frame, new_row], ignore_index=True)
        candidate_model = train_pipeline(updated_frame)
        temporary_path: Path | None = None
        try:
            with tempfile.NamedTemporaryFile(
                mode="w",
                encoding="utf-8",
                newline="",
                suffix=".csv.tmp",
                prefix="dataset-",
                dir=BASE_DIR,
                delete=False,
            ) as temporary_file:
                temporary_path = Path(temporary_file.name)
                updated_frame.to_csv(temporary_file, index=False)
            os.replace(temporary_path, DATASET_PATH)
        except OSError as exc:
            if temporary_path is not None and temporary_path.exists():
                temporary_path.unlink()
            logger.exception("Could not save the new training example.")
            raise HTTPException(
                status_code=500,
                detail="Could not save the training example to dataset.csv.",
            ) from exc
        _model = candidate_model
        _sample_count = len(updated_frame)
        logger.info("Added one labeled example; dataset now has %d samples.", _sample_count)
        return {"status": "ok", "total_samples": _sample_count}


def _search_claim(text: str) -> tuple[list[dict[str, str]], bool]:
    query = text[:450]
    try:
        results = list(DDGS().text(query, max_results=5))
    except Exception as exc:
        logger.warning("DuckDuckGo search unavailable; using local model only (%s).", type(exc).__name__)
        return [], False

    sources: list[dict[str, str]] = []
    for result in results:
        url = str(result.get("href") or result.get("url") or "").strip()
        parsed_url = urlparse(url)
        if parsed_url.scheme not in {"http", "https"} or not parsed_url.netloc:
            continue
        title = str(result.get("title") or parsed_url.netloc).strip()
        sources.append({"title": title[:240], "url": url})
    return sources[:5], True


def _search_relevance(text: str, sources: list[dict[str, str]]) -> float:
    claim_terms = set(_WORD_PATTERN.findall(text.lower())) - _SEARCH_STOP_WORDS
    if not claim_terms or not sources:
        return 0.0
    overlap_scores = []
    for source in sources:
        source_text = f"{source['title']} {source['url']}".lower()
        source_terms = set(_WORD_PATTERN.findall(source_text))
        overlap_scores.append(len(claim_terms & source_terms) / min(len(claim_terms), 12))
    coverage = min(1.0, len(sources) / 3)
    return min(1.0, max(overlap_scores) * coverage)


def _linguistic_signal(text: str) -> tuple[list[str], int]:
    terms = [term for term in _CLICKBAIT_TERMS if re.search(rf"\b{re.escape(term)}\b", text, re.I)]
    exclamations = text.count("!")
    penalty = min(14, len(terms) * 3 + min(exclamations, 3) * 2)
    return sorted(terms), penalty


def verify_claim(text: str) -> dict:
    with _model_lock:
        if _model is None:
            raise HTTPException(status_code=503, detail="The local classifier is not ready.")
        with threadpool_limits(limits=1):
            probabilities = _model.predict_proba([text])[0]
        classes = list(_model.classes_)
        probability_by_label = dict(zip(classes, probabilities))
        predicted_label = classes[int(probabilities.argmax())]
        sample_count = _sample_count

    real_probability = float(probability_by_label.get("REAL", 0.0))
    misleading_probability = float(probability_by_label.get("MISLEADING", 0.0))
    fabricated_probability = float(probability_by_label.get("FABRICATED", 0.0))
    base_score = 100 * real_probability + 48 * misleading_probability + 5 * fabricated_probability
    clickbait_terms, language_penalty = _linguistic_signal(text)
    model_score = max(0.0, min(100.0, base_score - language_penalty))

    sources, search_available = _search_claim(text)
    relevance = _search_relevance(text, sources)
    if sources:
        score = 50 + (model_score - 50) * (0.8 + 0.2 * relevance)
    else:
        score = model_score
    score = round(max(0.0, min(100.0, score)))

    if clickbait_terms:
        language_reason = (
            "Language scan flagged sensational wording: "
            + ", ".join(clickbait_terms[:4])
            + ". This signal is not proof that a claim is false."
        )
    else:
        language_reason = "Language scan found no strong clickbait wording; neutral phrasing does not prove a claim is true."

    if sources:
        search_reason = (
            f"DuckDuckGo returned {len(sources)} source lead(s); text overlap is about "
            f"{round(relevance * 100)}%. Search relevance is not proof of accuracy."
        )
    elif search_available:
        search_reason = "DuckDuckGo returned no usable source links; the score relies on the local model."
    else:
        search_reason = "Web search was unavailable; the score relies on the local model only."

    confidence = max(real_probability, misleading_probability, fabricated_probability)
    return {
        "score": score,
        "verdict": VERDICTS[predicted_label],
        "summary": (
            f"The local classifier favors {predicted_label} "
            f"({confidence:.0%} class probability). "
            + (
                f"Web search supplied {len(sources)} source lead(s) for further review."
                if sources
                else "No live source links were available for this check."
            )
        ),
        "reasons": [
            f"Local TF-IDF model: {predicted_label} is the strongest class at {confidence:.0%} probability across {sample_count} training examples.",
            language_reason,
            search_reason,
        ],
        "sources": sources,
    }


@app.post("/api/verify")
def verify_endpoint(request: VerifyRequest):
    return verify_claim(request.text)
