# VERITAS // DOSSIER

VERITAS is a local-first fake-news screening prototype that combines a
TF-IDF + Logistic Regression classifier with optional DuckDuckGo source
leads. It provides a browser dashboard for checking claims, adding labeled
training examples, and reviewing a small holdout evaluation.

> **Experimental prototype:** VERITAS is not an authoritative fact-checking
> system. Its predictions and source leads can be incomplete or incorrect.
> Inspect the cited material and original context before relying on or sharing
> a verdict.

## Project status

- Python 3.12 is the tested runtime.
- The included dataset contains 60 labeled examples: 20 `REAL`, 20
  `MISLEADING`, and 20 `FABRICATED`.
- The application is intended for local use and development.
- Internet access is optional. It is used only for DuckDuckGo source searches
  and Google Fonts loaded by the browser.
- No API key, account, or paid service is required.

## Features

- Submit a claim through a responsive light/dark dashboard.
- Run a local TF-IDF + Logistic Regression prediction.
- Retrieve optional DuckDuckGo source leads for further review.
- Add labeled examples to `dataset.csv` and retrain the in-memory model.
- Review current dataset size and reproducible holdout metrics.
- Keep recent checks in browser-local audit history.
- Fall back to the local model when web search is unavailable.

## Technologies

- **Backend:** FastAPI and Uvicorn
- **Machine learning:** scikit-learn, pandas, Pydantic, and threadpoolctl
- **Search:** duckduckgo-search
- **Frontend:** HTML, CSS, and vanilla JavaScript
- **Data:** CSV-based local training data

## Requirements

- Windows with PowerShell
- Python 3.12
- Internet access is optional

The dependency versions in `requirements.txt` are pinned to the versions tested
with Python 3.12.

## Installation

From the project root:

```powershell
py -3.12 -m venv .venv
.\\.venv\\Scripts\\Activate.ps1
python -m pip install -r requirements.txt
```

If PowerShell blocks the activation script, use:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\\.venv\\Scripts\\Activate.ps1
```

## Run locally

With the virtual environment activated:

```powershell
python -m uvicorn main:app --reload
```

Open:

```text
http://127.0.0.1:8000
```

Use `127.0.0.1` rather than `localhost` if Windows resolves `localhost` to an
IPv6 address while Uvicorn is bound to IPv4.

The model trains from `dataset.csv` during application startup. Keep the CSV in
the project root and preserve the `text,label` columns.

## Evaluation

Run the reproducible 80/20 stratified evaluation:

```powershell
python evaluate.py
```

The script trains the same TF-IDF + Logistic Regression pipeline on 48 examples
and evaluates it on 12 holdout examples. The included starter dataset is small,
so these results are indicative rather than production-grade.

### Tested metrics

| Metric | Score |
| --- | ---: |
| Accuracy | 0.500 |
| Macro Precision | 0.500 |
| Macro Recall | 0.500 |
| Macro F1 | 0.478 |

The evaluated confusion matrix, with rows as actual labels and columns as
predicted labels, is:

```text
Labels: REAL, MISLEADING, FABRICATED

2    1    1
1    1    2
1    0    3
```

## API endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/` | Serve the dashboard |
| `GET` | `/style.css` | Serve the stylesheet |
| `GET` | `/script.js` | Serve the frontend JavaScript |
| `GET` | `/api/stats` | Return the current dataset row count |
| `GET` | `/api/evaluate` | Return holdout metrics and confusion matrix |
| `POST` | `/api/verify` | Classify claim text and return optional source leads |
| `POST` | `/api/train` | Append a labeled example and retrain the model |

### Verify a claim

```powershell
Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/verify" `
  -Method POST `
  -ContentType "application/json" `
  -Body '{"text":"NASA Perseverance landed on Mars in February 2021."}'
```

The response includes a score, verdict, summary, reasons, and source leads.

### Add training data

```powershell
Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/train" `
  -Method POST `
  -ContentType "application/json" `
  -Body '{"text":"A verified claim example","label":"REAL"}'
```

Supported labels are `REAL`, `MISLEADING`, and `FABRICATED`.

> The training endpoint writes to `dataset.csv`. Run the application only in a
> trusted local environment.

## How the system works

1. `main.py` starts FastAPI and trains the local pipeline from `dataset.csv`.
2. The frontend sends claim text to `POST /api/verify`.
3. The TF-IDF vectorizer converts text into features.
4. Logistic Regression predicts one of the three labels and returns class
   probabilities.
5. A clickbait-language signal adjusts the score.
6. DuckDuckGo search is attempted for source leads. Search failure is handled as
   a best-effort fallback to the local model.
7. The browser displays the result and saves recent checks in local storage.

The score is a prototype screening score, not a probability that a claim is true.
Search relevance is not evidence of accuracy.

## Project structure

```text
VERITAS/
├── dataset.csv       # Local labeled training data
├── evaluate.py       # Reproducible holdout evaluation runner
├── index.html        # Dashboard markup
├── main.py           # FastAPI application and prediction logic
├── README.md         # Project documentation
├── requirements.txt  # Pinned Python dependencies
├── script.js         # Frontend behavior and API calls
└── style.css         # Dashboard styling
```

## Limitations

- The included dataset is deliberately small and may not generalize.
- Classification quality depends on the wording and coverage of training examples.
- Search results are source leads, not verified evidence.
- The training endpoint is local and writes directly to the CSV.
- Browser audit history is stored only in the current browser.

## Repository hygiene

The `.gitignore` excludes Python bytecode/cache files, virtual environments,
and machine-specific VS Code settings. Do not commit credentials or secrets.
