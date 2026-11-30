"""
Python ML microservice — loads model once, serves predictions at http://localhost:5001/predict
Run: python3 ml/server.py
"""
import os, sys, json, logging
os.environ['FLASK_ENV'] = 'production'

from flask import Flask, request, jsonify
import joblib

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODEL_DIR = os.path.join(BASE, 'ml', 'model')

app = Flask(__name__)
log = logging.getLogger('werkzeug')
log.setLevel(logging.ERROR)

# Load model at startup (once — stays in memory)
print("Loading ML model (RF+SVM ensemble)...", flush=True)
try:
    _ensemble = joblib.load(os.path.join(MODEL_DIR, 'ensemble.pkl'))
    _vectorizer = joblib.load(os.path.join(MODEL_DIR, 'vectorizer.pkl'))
    with open(os.path.join(MODEL_DIR, 'metrics.json')) as f:
        _metrics = json.load(f)
    print(f"✓  Model ready — Accuracy: {_metrics['accuracy']}, F1: {_metrics['f1_score']}", flush=True)
except Exception as e:
    print(f"✗  Failed to load model: {e}", flush=True)
    _ensemble = None
    _vectorizer = None
    _metrics = {}

@app.route('/health', methods=['GET'])
def health():
    return jsonify({'status': 'ok', 'modelLoaded': _ensemble is not None})

@app.route('/predict', methods=['POST'])
def predict():
    if _ensemble is None:
        return jsonify({'error': 'Model not loaded. Run: npm run train:python'}), 503

    data = request.get_json(silent=True) or {}
    email_text = data.get('emailText', '').strip()
    if not email_text:
        return jsonify({'error': 'emailText is required'}), 400

    X = _vectorizer.transform([email_text])
    proba = _ensemble.predict_proba(X)[0]
    phishing_prob = float(proba[1])
    verdict = 'PHISHING' if phishing_prob >= 0.5 else 'SAFE'
    confidence = round(phishing_prob * 100 if verdict == 'PHISHING' else (1 - phishing_prob) * 100, 1)

    return jsonify({
        'verdict': verdict,
        'confidence': confidence,
        'mlScore': round(phishing_prob, 4),
        'legitimateScore': round(float(proba[0]), 4),
    })

@app.route('/metrics', methods=['GET'])
def metrics():
    return jsonify(_metrics)

if __name__ == '__main__':
    port = int(os.environ.get('ML_PORT', 5001))
    print(f"🤖  ML server running at http://localhost:{port}", flush=True)
    app.run(host='127.0.0.1', port=port, debug=False)
