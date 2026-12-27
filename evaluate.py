from main import evaluate_dataset


def main() -> None:
    metrics = evaluate_dataset()
    print(f"Dataset samples: {metrics['total_samples']}")
    print(
        "Train/test split: "
        f"{metrics['train_samples']}/{metrics['test_samples']} (80/20, stratified)"
    )
    print(f"Accuracy:  {metrics['accuracy']:.3f}")
    print(f"Precision: {metrics['precision']:.3f} (macro)")
    print(f"Recall:    {metrics['recall']:.3f} (macro)")
    print(f"F1-Score:  {metrics['f1_score']:.3f} (macro)")
    print("Confusion Matrix (rows = actual, columns = predicted):")
    print(f"Labels: {', '.join(metrics['labels'])}")
    for row in metrics["confusion_matrix"]:
        print(row)


if __name__ == "__main__":
    main()
