const statusEl = document.getElementById('status');

fetch('http://localhost:3000/health')
  .then(res => res.json())
  .then(() => {
    statusEl.textContent = '✓ Server connected — scanning active';
    statusEl.className = 'status ok';
  })
  .catch(() => {
    statusEl.textContent = '✗ Server not running. Open a terminal and run: npm start';
    statusEl.className = 'status error';
  });
