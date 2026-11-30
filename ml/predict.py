"""
Prediction script called by Node.js via child_process.
Reads email text from stdin, outputs JSON to stdout.
"""
import sys, os, json
import joblib

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODEL_DIR = os.path.join(BASE, 'ml', 'model')

_ensemble = None
_vectorizer = None

def load_models():
    global _ensemble, _vectorizer
    if _ensemble is None:
        _ensemble = joblib.load(os.path.join(MODEL_DIR, 'ensemble.pkl'))
        _vectorizer = joblib.load(os.path.join(MODEL_DIR, 'vectorizer.pkl'))

def predict(email_text):
    load_models()
    X = _vectorizer.transform([email_text])
    proba = _ensemble.predict_proba(X)[0]
    phishing_prob = float(proba[1])
    verdict = 'PHISHING' if phishing_prob >= 0.5 else 'SAFE'
    confidence = round(phishing_prob * 100 if verdict == 'PHISHING' else (1 - phishing_prob) * 100, 1)
    return {
        'verdict': verdict,
        'confidence': confidence,
        'mlScore': round(phishing_prob, 4),
        'legitimateScore': round(float(proba[0]), 4),
    }

if __name__ == '__main__':
    try:
        email_text = sys.stdin.read()
        if not email_text.strip():
            print(json.dumps({'error': 'No email text provided'}))
            sys.exit(1)
        result = predict(email_text)
        print(json.dumps(result))
    except Exception as e:
        print(json.dumps({'error': str(e)}))
        sys.exit(1)
