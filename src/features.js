const cheerio = require('cheerio');

const SUSPICIOUS_TLDS = [
  '.xyz', '.tk', '.click', '.ml', '.ga', '.cf', '.gq',
  '.top', '.work', '.party', '.review', '.loan', '.win', '.racing',
];

const URGENCY_PATTERNS = [
  /urgent/i, /immediately/i, /verify.{0,20}account/i, /account.{0,20}suspend/i,
  /expire.{0,20}(hour|day)/i, /limited time/i, /act now/i,
  /within \d+ hours?/i, /unusual activity/i, /unauthorized/i,
  /account.{0,20}lock/i, /confirm.{0,20}identity/i, /click here now/i,
];

const CREDENTIAL_PATTERNS = [
  /\bpassword\b/i, /social security/i, /\bssn\b/i, /credit card/i,
  /card number/i, /bank account/i, /\bcvv\b/i, /\bpin\b.{0,10}number/i,
];

const URL_SHORTENERS = ['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly', 'is.gd', 'tiny.cc'];

function extractUrls(text) {
  return text.match(/https?:\/\/[^\s<>"']+|www\.[^\s<>"']+/gi) || [];
}

function extractFeatures(text) {
  let plainText = text;
  let links = [];

  if (/<[a-z][\s\S]*>/i.test(text)) {
    try {
      const $ = cheerio.load(text);
      plainText = $.text();
      $('a[href]').each((_, el) => {
        links.push({ href: $(el).attr('href') || '', displayText: $(el).text() });
      });
    } catch (_) {}
  }

  const urls = extractUrls(text);

  const suspiciousTldCount = urls.filter(url => {
    try {
      const { hostname } = new URL(url.startsWith('http') ? url : 'http://' + url);
      return SUSPICIOUS_TLDS.some(tld => hostname.endsWith(tld));
    } catch (_) { return false; }
  }).length;

  const ipUrlCount = urls.filter(url => /https?:\/\/\d{1,3}(\.\d{1,3}){3}/.test(url)).length;
  const shortUrlCount = urls.filter(url => URL_SHORTENERS.some(s => url.includes(s))).length;

  const mismatchCount = links.filter(({ href, displayText }) => {
    const brands = /paypal|amazon|google|microsoft|apple|chase|bank of america/i;
    const safeDomains = /paypal\.com|amazon\.com|google\.com|microsoft\.com|apple\.com|chase\.com/i;
    return brands.test(displayText) && !safeDomains.test(href);
  }).length;

  const urgencyCount = URGENCY_PATTERNS.filter(p => p.test(plainText)).length;
  const credentialCount = CREDENTIAL_PATTERNS.filter(p => p.test(plainText)).length;
  const hasGenericGreeting = /dear (customer|user|client|member|account holder|valued customer)/i.test(plainText) ? 1 : 0;
  const exclamationCount = (plainText.match(/!/g) || []).length;
  const capsWordCount = (plainText.match(/\b[A-Z]{3,}\b/g) || []).length;

  return {
    urlCount: urls.length,
    suspiciousTldCount,
    ipUrlCount,
    shortUrlCount,
    mismatchCount,
    urgencyCount,
    credentialCount,
    hasGenericGreeting,
    exclamationCount,
    capsWordCount,
  };
}

function calculateFeatureScore(features) {
  const score = [
    features.suspiciousTldCount > 0 ? 0.30 : 0,
    features.ipUrlCount > 0 ? 0.25 : 0,
    features.mismatchCount > 0 ? 0.20 : 0,
    features.shortUrlCount > 0 ? 0.10 : 0,
    Math.min(features.urgencyCount / 4, 1) * 0.25,
    Math.min(features.credentialCount / 2, 1) * 0.20,
    features.hasGenericGreeting * 0.15,
    Math.min(features.exclamationCount / 5, 1) * 0.05,
    Math.min(features.capsWordCount / 5, 1) * 0.05,
  ].reduce((a, b) => a + b, 0);

  return Math.min(score, 1.0);
}

module.exports = { extractFeatures, calculateFeatureScore };
