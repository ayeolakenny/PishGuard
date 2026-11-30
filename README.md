# Hybrid ML Email Phishing Detector

A real-time phishing detection system for Gmail built as a Chrome extension. It combines a Random Forest + SVM soft-voting ensemble (98.44% accuracy) with a rule-based feature extractor through a compound hybrid scoring algorithm.

## How It Works

```
Gmail (Chrome Extension)
        │
        ▼
Node.js API (port 3000)   ◄──► Python Flask ML (port 5001)
        │                              │
   Rule-based features          RF + SVM ensemble
        └──────────┬────────────────────┘
                   ▼
            Hybrid Score → Verdict
```

When you open an email in Gmail, the extension extracts the subject, sender, and body, sends it to the Node.js API, which runs both the ML model and rule-based checks in parallel, combines them with the hybrid scoring algorithm, and injects a verdict panel directly into the Gmail UI.

---

## Requirements

| Tool | Version |
|---|---|
| Node.js | 18+ |
| Python | 3.9+ |
| Google Chrome | 120+ |

**Python packages:**
```
scikit-learn, flask, pandas, numpy, joblib
```

Install them:
```bash
pip3 install scikit-learn flask pandas numpy joblib
```

**Node packages** (from project root):
```bash
npm install
```

---

## Running the App

You need **two terminal windows** running at the same time — the Python ML server and the Node.js API.

### Step 1 — Start the Python ML server

```bash
python3 ml/server.py
```

You should see:
```
Loading ML model (RF+SVM ensemble)...
✓  Model ready — Accuracy: 0.9844, F1: 0.9826
```

It runs at **http://localhost:5001**

### Step 2 — Start the Node.js API (new terminal)

```bash
npm start
```

It runs at **http://localhost:3000**

### Step 3 — Load the Chrome extension

1. Open Chrome and go to `chrome://extensions`
2. Turn on **Developer mode** (top-right toggle)
3. Click **Load unpacked**
4. Select the `extension/` folder inside this project
5. The extension icon will appear in your Chrome toolbar

### Step 4 — Test it

1. Go to [Gmail](https://mail.google.com)
2. Open any email
3. A coloured banner appears at the top of the email:
   - 🟢 **SAFE** — email looks legitimate
   - 🔴 **PHISHING** — phishing signals detected

---

## Retraining the Model

The trained model is already included in `ml/model/`. Only retrain if you have new data.

Place your datasets in the `data/` folder:
- `data/Nazario.csv` — phishing emails (column: `text`, label `1`)
- `data/SpamAssasin.csv` — legitimate/spam emails

Then run:
```bash
npm run train:python
```

Training takes a few minutes. It will overwrite `ml/model/ensemble.pkl`, `ml/model/vectorizer.pkl`, and `ml/model/metrics.json`.

---

## Project Structure

```
email-pish-ml/
├── extension/          # Chrome extension (Manifest V3)
│   ├── manifest.json
│   ├── content.js      # Injected into Gmail pages
│   ├── background.js
│   └── popup.html
├── ml/
│   ├── train.py        # Training pipeline
│   ├── server.py       # Flask ML microservice (port 5001)
│   └── model/
│       ├── ensemble.pkl    # Trained RF+SVM model
│       ├── vectorizer.pkl  # TF-IDF vectorizer
│       └── metrics.json    # Evaluation results
├── src/
│   ├── server.js       # Node.js Express API (port 3000)
│   ├── hybrid.js       # Hybrid scoring algorithm
│   └── features.js     # Rule-based feature extractor
├── data/               # Training datasets (CSV)
└── package.json
```

---

## API Endpoints

### `POST /analyse` — Analyse an email

**Request:**
```json
{
  "subject": "Urgent: Verify your account",
  "sender": "support@paypa1.com",
  "body": "Click here to confirm your password..."
}
```

**Response:**
```json
{
  "verdict": "PHISHING",
  "confidence": 87,
  "finalScore": 0.871,
  "mlScore": 0.934,
  "featureScore": 0.720,
  "reason": "Phishing signals detected: suspicious domain/TLD, credential request, urgency language.",
  "mlAvailable": true
}
```

### `GET /health` — Check API status

```bash
curl http://localhost:3000/health
```

### `GET /metrics` — View model performance

```bash
curl http://localhost:3000/metrics
```

---

## Model Performance

Evaluated on a held-out test set of 1,475 emails:

| Metric | Score |
|---|---|
| Accuracy | 98.44% |
| Precision | 97.89% |
| Recall | 98.63% |
| F1-Score | 98.26% |
| False Positive Rate | 1.71% |

---

## Troubleshooting

**Extension shows no banner**
- Make sure both servers are running (Steps 1 and 2)
- Check the Chrome extension is loaded and enabled at `chrome://extensions`
- Reload the Gmail tab after loading the extension

**`Failed to load model` error when starting Python server**
- Run `npm run train:python` to generate the model files first

**`Cannot find module` error when starting Node.js**
- Run `npm install` from the project root

**Port already in use**
- Kill the process on the port: `lsof -ti:3000 | xargs kill` or `lsof -ti:5001 | xargs kill`
