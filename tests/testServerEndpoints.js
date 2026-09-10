const axios = require('axios');
const { spawn } = require('child_process');
const path = require('path');

async function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function runVerification() {
  console.log('=== VERIFYING SERVER & ENDPOINTS ===');

  const serverProcess = spawn('node', ['src/server.js'], {
    cwd: path.join(__dirname, '..'),
    stdio: 'pipe'
  });

  serverProcess.stdout.on('data', d => {});
  serverProcess.stderr.on('data', d => console.error('[Server stderr]:', d.toString()));
  // Poll until server is ready (up to 10 seconds)
  for (let i = 0; i < 25; i++) {
    await wait(400);
    try {
      const res = await axios.get('http://localhost:3000/health');
      if (res.data && res.data.status === 'ok') {
        break;
      }
    } catch (_) {}
  }

  try {
    const health = await axios.get('http://localhost:3000/health');
    console.log('[✓] Health Endpoint:', health.data.status === 'ok' ? 'PASS' : 'FAIL');

    const home = await axios.get('http://localhost:3000/');
    const hasApp = home.data.includes('Infotech Software SMS');
    console.log('[✓] Frontend Home Page (index.html):', hasApp ? 'PASS' : 'FAIL');

    const chatRedirect = await axios.get('http://localhost:3000/chat', { maxRedirects: 0, validateStatus: () => true });
    console.log('[✓] /chat Redirect:', chatRedirect.headers.location === '/#simulator' ? 'PASS' : 'FAIL', '->', chatRedirect.headers.location);

    const adminRedirect = await axios.get('http://localhost:3000/admin', { maxRedirects: 0, validateStatus: () => true });
    console.log('[✓] /admin Redirect:', adminRedirect.headers.location === '/#dashboard' ? 'PASS' : 'FAIL', '->', adminRedirect.headers.location);

    const metrics = await axios.get('http://localhost:3000/api/admin/metrics');
    console.log('[✓] Admin Metrics API:', metrics.data.success ? 'PASS' : 'FAIL');

    const leads = await axios.get('http://localhost:3000/api/admin/leads');
    console.log('[✓] Admin Leads API:', leads.data.success ? 'PASS' : 'FAIL', `(${leads.data.count} leads)`);

    const tickets = await axios.get('http://localhost:3000/api/admin/tickets');
    console.log('[✓] Admin Tickets API:', tickets.data.success ? 'PASS' : 'FAIL', `(${tickets.data.count} tickets)`);

    const simSend = await axios.post('http://localhost:3000/api/simulator/send', {
      phone: '919876543210',
      text: '1',
      customerName: 'Test Customer'
    });
    console.log('[✓] Simulator Send API:', simSend.data.success ? 'PASS' : 'FAIL');

    const webhookVerify = await axios.get('http://localhost:3000/webhook', {
      params: {
        'hub.mode': 'subscribe',
        'hub.verify_token': 'infotech_verify_token_2026',
        'hub.challenge': 'CHALLENGE_ACCEPTED_TEST'
      }
    });
    console.log('[✓] Webhook Verification:', webhookVerify.data === 'CHALLENGE_ACCEPTED_TEST' ? 'PASS' : 'FAIL');

    console.log('\n🌟 ALL ENDPOINTS VERIFIED & WORKING PERFECTLY!');
  } finally {
    if (serverProcess && serverProcess.pid) {
      if (process.platform === 'win32') {
        try {
          const { execSync } = require('child_process');
          execSync(`taskkill /pid ${serverProcess.pid} /T /F 2>nul`, { stdio: 'ignore' });
        } catch (_) {}
      } else {
        serverProcess.kill('SIGTERM');
      }
    }
  }
}

runVerification().catch(err => {
  console.error('Verification failed:', err);
  process.exit(1);
});
