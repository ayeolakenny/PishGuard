chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type !== 'ANALYZE_EMAIL') return;

  fetch('http://localhost:3000/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ emailText: message.emailText }),
  })
    .then(res => {
      if (!res.ok) throw new Error(`Server responded with ${res.status}`);
      return res.json();
    })
    .then(data => sendResponse({ success: true, data }))
    .catch(err => sendResponse({ success: false, error: err.message }));

  return true; // keep message channel open for async response
});
