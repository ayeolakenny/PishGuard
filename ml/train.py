"""
Training script: TF-IDF + Random Forest + SVM + Soft Voting
Dataset: Nazario (phishing) + Ling (legitimate)
"""
import sys, csv, json, os
csv.field_size_limit(sys.maxsize)
import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.ensemble import RandomForestClassifier, VotingClassifier
from sklearn.svm import SVC
from sklearn.calibration import CalibratedClassifierCV
from sklearn.model_selection import train_test_split
from sklearn.metrics import (accuracy_score, precision_score,
                             recall_score, f1_score, confusion_matrix,
                             classification_report)
import joblib

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(BASE, 'data')
MODEL_DIR = os.path.join(BASE, 'ml', 'model')
os.makedirs(MODEL_DIR, exist_ok=True)

def load_data():
    texts, labels = [], []

    # Nazario — all phishing (label=1)
    print("Loading Nazario phishing dataset...")
    with open(os.path.join(DATA, 'Nazario.csv'), encoding='utf-8', errors='ignore') as f:
        for row in csv.DictReader(f):
            subject = row.get('subject', '') or ''
            body = row.get('body', '') or ''
            text = (subject + ' ' + body).strip()
            if len(text) > 20:
                texts.append(text[:5000])
                labels.append(1)
    print(f"  Loaded {labels.count(1)} phishing emails")

    # SpamAssassin — legitimate (label=0) and spam (label=1 → also phishing)
    print("Loading SpamAssassin dataset...")
    before_legit = len([l for l in labels if l == 0])
    before_phish = len([l for l in labels if l == 1])
    with open(os.path.join(DATA, 'SpamAssasin.csv'), encoding='utf-8', errors='ignore') as f:
        for row in csv.DictReader(f):
            lbl = row.get('label', '').strip()
            if lbl not in ('0', '1'):
                continue
            subject = row.get('subject', '') or ''
            body = row.get('body', '') or ''
            text = (subject + ' ' + body).strip()
            if len(text) > 20:
                texts.append(text[:5000])
                labels.append(int(lbl))
    new_legit = len([l for l in labels if l == 0]) - before_legit
    new_phish = len([l for l in labels if l == 1]) - before_phish
    print(f"  Loaded {new_legit} legitimate + {new_phish} spam emails")

    return texts, labels

def train():
    texts, labels = load_data()
    labels = np.array(labels)

    print(f"\nTotal samples: {len(texts)}")
    print(f"  Phishing: {(labels==1).sum()}")
    print(f"  Legitimate: {(labels==0).sum()}")

    # Stratified 60/20/20 split
    X_trainval, X_test, y_trainval, y_test = train_test_split(
        texts, labels, test_size=0.2, random_state=42, stratify=labels)
    X_train, X_val, y_train, y_val = train_test_split(
        X_trainval, y_trainval, test_size=0.25, random_state=42, stratify=y_trainval)

    print(f"\nSplit: Train={len(X_train)}, Val={len(X_val)}, Test={len(X_test)}")

    # TF-IDF vectorizer
    print("\nFitting TF-IDF vectorizer...")
    vectorizer = TfidfVectorizer(
        max_features=10000,
        ngram_range=(1, 2),
        min_df=2,
        sublinear_tf=True,
        strip_accents='unicode',
        analyzer='word',
        token_pattern=r'\w{2,}'
    )
    X_train_tf = vectorizer.fit_transform(X_train)
    X_val_tf = vectorizer.transform(X_val)
    X_test_tf = vectorizer.transform(X_test)

    # Random Forest
    print("Training Random Forest...")
    rf = RandomForestClassifier(n_estimators=100, max_depth=20,
                                 random_state=42, n_jobs=-1, class_weight='balanced')

    # SVM — wrap in CalibratedClassifierCV for soft voting (probability estimates)
    print("Training SVM with calibration...")
    base_svm = SVC(kernel='rbf', C=1.0, gamma='scale', random_state=42, class_weight='balanced')
    svm = CalibratedClassifierCV(base_svm, cv=3)

    # Soft Voting Ensemble
    print("Training hybrid ensemble (soft voting)...")
    ensemble = VotingClassifier(
        estimators=[('rf', rf), ('svm', svm)],
        voting='soft'
    )
    ensemble.fit(X_train_tf, y_train)

    # Validation metrics
    print("\n--- Validation Set ---")
    y_val_pred = ensemble.predict(X_val_tf)
    print(classification_report(y_val, y_val_pred, target_names=['Legitimate', 'Phishing']))

    # Test set evaluation
    print("--- Test Set ---")
    y_test_pred = ensemble.predict(X_test_tf)
    y_test_prob = ensemble.predict_proba(X_test_tf)[:, 1]

    acc = accuracy_score(y_test, y_test_pred)
    prec = precision_score(y_test, y_test_pred, zero_division=0)
    rec = recall_score(y_test, y_test_pred, zero_division=0)
    f1 = f1_score(y_test, y_test_pred, zero_division=0)
    cm = confusion_matrix(y_test, y_test_pred).tolist()

    print(f"Accuracy:  {acc:.4f}")
    print(f"Precision: {prec:.4f}")
    print(f"Recall:    {rec:.4f}")
    print(f"F1-score:  {f1:.4f}")
    print(f"Confusion Matrix:\n{np.array(cm)}")

    # Save model and vectorizer
    model_path = os.path.join(MODEL_DIR, 'ensemble.pkl')
    vec_path = os.path.join(MODEL_DIR, 'vectorizer.pkl')
    joblib.dump(ensemble, model_path, compress=3)
    joblib.dump(vectorizer, vec_path, compress=3)
    print(f"\nModel saved to {model_path}")
    print(f"Vectorizer saved to {vec_path}")

    # Save evaluation metrics
    metrics = {
        'accuracy': round(acc, 4),
        'precision': round(prec, 4),
        'recall': round(rec, 4),
        'f1_score': round(f1, 4),
        'confusion_matrix': cm,
        'train_size': len(X_train),
        'val_size': len(X_val),
        'test_size': len(X_test),
        'phishing_count': int((labels==1).sum()),
        'legitimate_count': int((labels==0).sum()),
    }
    with open(os.path.join(MODEL_DIR, 'metrics.json'), 'w') as f:
        json.dump(metrics, f, indent=2)
    print("Evaluation metrics saved to ml/model/metrics.json")
    print("\nTraining complete!")

if __name__ == '__main__':
    train()
