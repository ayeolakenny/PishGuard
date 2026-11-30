require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const { analyze } = require('./hybrid');

const app = express();
const PORT = process.env.PORT || 3000;

// Allow requests from Chrome extension and browser
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/health', (_, res) => res.json({ status: 'ok' }));

app.post('/analyze', async (req, res) => {
  const { emailText } = req.body || {};
  if (!emailText || emailText.trim().length < 10) {
    return res.status(400).json({ error: 'Please provide email text (at least 10 characters).' });
  }
  try {
    const result = await analyze(emailText);
    res.json(result);
  } catch (err) {
    console.error('[Server] Analysis error:', err.message);
    res.status(500).json({ error: err.message || 'Analysis failed.' });
  }
});

app.get('*', (_, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

function start() {
  const modelPath = path.join(__dirname, '..', 'ml', 'model', 'ensemble.pkl');
  const modelReady = fs.existsSync(modelPath);
  if (!modelReady) {
    console.warn('\n⚠️  Python model not found. Run: npm run train:python');
    console.warn('   Falling back to rule-based scoring only.\n');
  } else {
    console.log('✓  Python ML model (RF+SVM ensemble) loaded');
  }
  app.listen(PORT, () => {
    console.log(`\n🛡️  PhishGuard running at http://localhost:${PORT}\n`);
  });
}

start();
