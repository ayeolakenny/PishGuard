const http = require('http');
const { extractFeatures, calculateFeatureScore } = require('./features');

const ML_PORT = process.env.ML_PORT || 5001;
const ML_WEIGHT = 0.70;
const RULE_WEIGHT = 0.30;
const THRESHOLD = 0.50;

function callML(emailText) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ emailText });
    const req = http.request({
      hostname: '127.0.0.1',
      port: ML_PORT,
      path: '/predict',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
    }, res => {
      let data = '';
      res.on('data', d => { data += d; });
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch (e) { reject(new Error('Invalid JSON from ML server')); }
      });
    });
    req.on('error', reject);
    req.setTimeout(10000, () => {
      req.destroy(new Error('ML server timeout'));
    });
    req.write(body);
    req.end();
  });
}

function buildReason(features, verdict) {
  const found = [];
  if (features.suspiciousTldCount > 0) found.push('suspicious domain/TLD');
  if (features.ipUrlCount > 0) found.push('IP-based URL');
  if (features.mismatchCount > 0) found.push('link-text mismatch');
  if (features.shortUrlCount > 0) found.push('URL shortener');
  if (features.urgencyCount > 1) found.push('urgency language');
  if (features.credentialCount > 0) found.push('credential request');
  if (features.hasGenericGreeting) found.push('generic greeting');

  if (verdict === 'PHISHING') {
    return found.length > 0
      ? `Phishing signals detected: ${found.join(', ')}.`
      : 'ML model (RF+SVM ensemble) classified this as phishing.';
  }
  return found.length === 0
    ? 'No significant phishing signals detected.'
    : `Minor signals present (${found.join(', ')}) but overall score is low.`;
}

async function analyze(emailText) {
  const features = extractFeatures(emailText);
  const featureScore = calculateFeatureScore(features);

  let mlScore = 0.5;
  let mlAvailable = false;

  try {
    const result = await callML(emailText);
    if (!result.error) {
      mlScore = result.mlScore;
      mlAvailable = true;
    }
  } catch (_) {
    // Fall back to rule-only if Python ML server is not running
  }

  let finalScore;
  if (mlAvailable && mlScore >= 0.85 && featureScore > 0) {
    // Both ML and rules agree — high confidence combination
    finalScore = mlScore * ML_WEIGHT + featureScore * RULE_WEIGHT;
  } else if (mlAvailable && mlScore >= 0.95) {
    // Extremely high ML confidence even without rule signals
    finalScore = mlScore * 0.60;
  } else {
    // ML model is uncertain — trust rule-based signals only
    finalScore = featureScore;
  }

  const verdict = finalScore >= THRESHOLD ? 'PHISHING' : 'SAFE';

  return {
    verdict,
    confidence: Math.round(
      verdict === 'PHISHING' ? finalScore * 100 : (1 - finalScore) * 100
    ),
    finalScore: +finalScore.toFixed(3),
    mlScore: +mlScore.toFixed(3),
    featureScore: +featureScore.toFixed(3),
    features,
    reason: buildReason(features, verdict),
    mlAvailable,
  };
}

module.exports = { analyze };
