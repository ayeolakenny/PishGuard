(function () {
  'use strict';

  const analyzed = new WeakSet(); // avoid re-analyzing the same email element

  function extractEmailText(emailBodyEl) {
    const subject = document.querySelector('.hP')?.innerText || '';
    const messageEl = emailBodyEl.closest('[data-message-id]') || emailBodyEl.closest('.adn');
    const senderEl = messageEl?.querySelector('.gD') || document.querySelector('.gD');
    const sender = senderEl?.getAttribute('email') || senderEl?.innerText || '';
    const body = emailBodyEl.innerText || '';
    return `From: ${sender}\nSubject: ${subject}\n\n${body}`.trim();
  }

  function createBanner(result) {
    const isPhishing = result.verdict === 'PHISHING';
    const el = document.createElement('div');
    el.className = 'phishguard-banner';
    el.style.cssText = `
      all: initial;
      display: flex !important;
      align-items: flex-start !important;
      gap: 10px !important;
      padding: 10px 14px !important;
      margin: 8px 16px 6px 16px !important;
      border-radius: 8px !important;
      font-family: Google Sans, Roboto, Arial, sans-serif !important;
      font-size: 13px !important;
      line-height: 1.5 !important;
      background: ${isPhishing ? '#fef2f2' : '#f0fdf4'} !important;
      border: 1.5px solid ${isPhishing ? '#fecaca' : '#bbf7d0'} !important;
      color: ${isPhishing ? '#b91c1c' : '#15803d'} !important;
      box-sizing: border-box !important;
      z-index: 9999 !important;
    `;
    el.innerHTML = `
      <span style="font-size:16px;line-height:1.5;flex-shrink:0">${isPhishing ? '⚠️' : '✅'}</span>
      <div style="flex:1;min-width:0">
        <strong style="font-size:13px;display:block">
          ${isPhishing ? 'Phishing Risk Detected' : 'Email Looks Safe'}
          <span style="font-weight:400;margin-left:6px;opacity:0.75">${result.confidence}% confidence</span>
        </strong>
        <span style="font-size:12px;color:#555;font-weight:400">${result.reason}</span>
      </div>
      <button style="all:initial;cursor:pointer;color:#94a3b8;font-size:18px;line-height:1;padding:0 2px;font-family:sans-serif"
        onclick="this.closest('.phishguard-banner').remove()">×</button>
    `;
    return el;
  }

  function createLoadingBanner() {
    const el = document.createElement('div');
    el.className = 'phishguard-banner phishguard-loading';
    el.style.cssText = `
      all: initial;
      display: flex !important;
      align-items: center !important;
      gap: 8px !important;
      padding: 8px 14px !important;
      margin: 8px 16px 6px 16px !important;
      border-radius: 8px !important;
      font-family: Google Sans, Roboto, Arial, sans-serif !important;
      font-size: 12px !important;
      background: #f8fafc !important;
      border: 1px solid #e2e8f0 !important;
      color: #64748b !important;
      box-sizing: border-box !important;
    `;
    el.innerHTML = `<span>🛡️</span><span>PhishGuard scanning email...</span>`;
    return el;
  }

  function analyzeEmailBody(emailBodyEl) {
    if (analyzed.has(emailBodyEl)) return;
    analyzed.add(emailBodyEl);

    const emailText = extractEmailText(emailBodyEl);
    if (emailText.length < 20) return;

    // Insert banner before the email body wrapper
    const insertTarget = emailBodyEl.closest('.ii.gt') || emailBodyEl.parentElement;
    if (!insertTarget) return;

    // Clear any existing PhishGuard banners
    insertTarget.querySelectorAll('.phishguard-banner').forEach(b => b.remove());

    const loading = createLoadingBanner();
    insertTarget.insertBefore(loading, insertTarget.firstChild);

    chrome.runtime.sendMessage({ type: 'ANALYZE_EMAIL', emailText }, (response) => {
      loading.remove();
      if (chrome.runtime.lastError || !response?.success) return;
      insertTarget.insertBefore(createBanner(response.data), insertTarget.firstChild);
    });
  }

  // Watch for email body elements appearing (Gmail is a SPA)
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.matches && node.matches('.a3s.aiL')) {
          analyzeEmailBody(node);
        }
        node.querySelectorAll && node.querySelectorAll('.a3s.aiL').forEach(analyzeEmailBody);
      }
    }
  });

  observer.observe(document.body, { subtree: true, childList: true });

  // Check for emails already in the DOM on load
  document.querySelectorAll('.a3s.aiL').forEach(analyzeEmailBody);
})();
