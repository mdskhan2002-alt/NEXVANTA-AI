/**
 * Comprehensive System Health & File Verification Script
 * Validates database, all REST APIs, Bot flows, Webhooks, and Static Assets
 */
const http = require('http');
const path = require('path');
const fs = require('fs');
const app = require('../src/app');
const db = require('../src/database/db');

async function checkAll() {
  console.log('===============================================================');
  console.log('  STARTING DEEP VERIFICATION: ALL FILES & MODULES CHECK');
  console.log('===============================================================\n');

  let passedChecks = 0;
  let totalChecks = 0;

  function assert(condition, message) {
    totalChecks++;
    if (condition) {
      passedChecks++;
      console.log(`  [✓] ${message}`);
    } else {
      console.error(`  [✗] FAILED: ${message}`);
      throw new Error(`Assertion failed: ${message}`);
    }
  }

  // ---- 1. STATIC FILE EXISTENCE ----
  console.log('1. Verifying Core Files Existence...');
  const filesToCheck = [
    'public/index.html',
    'public/admin.html',
    'public/css/styles.css',
    'public/js/app.js',
    'public/js/adminAuth.js',
    'public/js/adminDashboard.js',
    'public/js/simulator.js',
    'public/js/liveChat.js',
    'src/server.js',
    'src/app.js',
    'src/database/db.js',
    'src/database/schema.sql',
    'src/middleware/auth.js',
    'src/routes/webhook.js',
    'src/routes/authRoutes.js',
    'src/routes/botRoutes.js',
    'src/routes/bookingRoutes.js',
    'src/routes/customerRoutes.js',
    'src/routes/conversationRoutes.js',
    'src/routes/serviceRoutes.js',
    'src/routes/agentRoutes.js',
    'src/routes/broadcastRoutes.js',
    'src/routes/mediaRoutes.js',
    'src/routes/reviewRoutes.js',
    'src/routes/analyticsRoutes.js',
    'src/routes/notificationRoutes.js',
    'src/routes/settingsRoutes.js',
    'src/routes/auditLogRoutes.js',
    'src/routes/whatsappRoutes.js',
    'src/services/aiEngine.js',
    'src/services/botFlowHandler.js',
    'src/services/bookingNotificationService.js',
    'src/services/broadcastWorker.js',
    'python_backend/main.py',
    'python_backend/admin_api.py',
    'python_backend/bot_flow.py',
    'python_backend/database.py',
    'python_backend/whatsapp_api.py',
    'python_server.py',
    '.env.example',
    'README.md'
  ];

  for (const f of filesToCheck) {
    const fullPath = path.resolve(__dirname, '..', f);
    assert(fs.existsSync(fullPath), `File exists: ${f}`);
  }

  // ---- 2. DATABASE INTEGRITY ----
  console.log('\n2. Verifying Relational SQLite Database Tables & Seeds...');
  const requiredTables = [
    'admins', 'roles', 'permissions', 'role_permissions', 'admin_roles',
    'bot_settings', 'bot_menus', 'bot_menu_items', 'bot_replies', 'conversation_flows',
    'customers', 'agents', 'conversations', 'messages', 'services',
    'bookings', 'media', 'broadcasts', 'notifications', 'reviews',
    'audit_logs', 'system_settings', 'message_dedup'
  ];

  for (const tbl of requiredTables) {
    const countRow = db.sqlite.prepare(`SELECT COUNT(*) as count FROM ${tbl}`).get();
    assert(countRow && typeof countRow.count === 'number', `Table '${tbl}' is active with ${countRow.count} records`);
  }

  // Check admin user seeded
  const adminUser = db.getAdminByEmail('admin@infotech.com');
  assert(adminUser && adminUser.status === 'active', 'Super Admin (admin@infotech.com) is seeded and active');

  // Check dynamic bot menus
  const menus = db.getBotMenus();
  assert(menus.length > 0, `Bot menus configured: ${menus.length} menu(s) found`);

  // ---- 3. SERVER & API VERIFICATION ----
  console.log('\n3. Verifying Live HTTP Endpoints & Responses...');
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://localhost:${port}`;

  try {
    // Webhook GET Verification
    const hookRes = await fetch(`${baseUrl}/webhook?hub.mode=subscribe&hub.verify_token=infotech_verify_token_2026&hub.challenge=CHALLENGE_ACCEPTED`);
    const hookText = await hookRes.text();
    assert(hookRes.status === 200 && hookText === 'CHALLENGE_ACCEPTED', 'GET /webhook verification challenge');

    // Webhook Invalid Token
    const invalidHook = await fetch(`${baseUrl}/webhook?hub.mode=subscribe&hub.verify_token=INVALID_TOKEN&hub.challenge=CHALLENGE`);
    assert(invalidHook.status === 403, 'GET /webhook returns 403 for invalid token');

    // Static Index
    const indexRes = await fetch(`${baseUrl}/`);
    assert(indexRes.status === 200, 'GET / serves landing page');

    // Static Admin HTML
    const adminHtmlRes = await fetch(`${baseUrl}/admin.html`);
    assert(adminHtmlRes.status === 200, 'GET /admin.html serves admin portal');

    // Redirects
    const adminRedir = await fetch(`${baseUrl}/admin`, { redirect: 'manual' });
    assert(adminRedir.status === 302 || adminRedir.status === 307, 'GET /admin redirects to /#dashboard');

    const chatRedir = await fetch(`${baseUrl}/chat`, { redirect: 'manual' });
    assert(chatRedir.status === 302 || chatRedir.status === 307, 'GET /chat redirects to /#simulator');

    // Static Assets
    const cssRes = await fetch(`${baseUrl}/css/styles.css`);
    assert(cssRes.status === 200, 'GET /css/styles.css is accessible');

    const adminAuthRes = await fetch(`${baseUrl}/js/adminAuth.js`);
    assert(adminAuthRes.status === 200, 'GET /js/adminAuth.js is accessible');

    const adminDashRes = await fetch(`${baseUrl}/js/adminDashboard.js`);
    assert(adminDashRes.status === 200, 'GET /js/adminDashboard.js is accessible');

    // Simulator Send (Greeting)
    const simRes1 = await fetch(`${baseUrl}/api/simulator/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '919876543210', text: 'Hello', customerName: 'Test Customer' })
    });
    const simData1 = await simRes1.json();
    assert(simRes1.status === 200 && simData1.success && simData1.botReply, 'POST /api/simulator/send (Greeting flow)');

    // Simulator Send (Option 1 Services)
    const simRes2 = await fetch(`${baseUrl}/api/simulator/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '919876543210', text: '1' })
    });
    const simData2 = await simRes2.json();
    assert(simRes2.status === 200 && simData2.success, 'POST /api/simulator/send (Services menu option)');

    // Simulator Reset
    const simReset = await fetch(`${baseUrl}/api/simulator/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '919876543210' })
    });
    const resetData = await simReset.json();
    assert(simReset.status === 200 && resetData.success, 'POST /api/simulator/reset flow state');

    // Admin Login
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@infotech.com', password: 'Admin@123456' })
    });
    const loginData = await loginRes.json();
    assert(loginRes.status === 200 && loginData.success && loginData.token, 'POST /api/auth/login returns valid JWT');
    const token = loginData.token;

    // Protected /api/auth/me
    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const meData = await meRes.json();
    assert(meRes.status === 200 && meData.success && meData.admin.email === 'admin@infotech.com', 'GET /api/auth/me authenticates JWT');

    // Bot Menus CRUD
    const getMenusRes = await fetch(`${baseUrl}/api/bot/menus`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const getMenusData = await getMenusRes.json();
    assert(getMenusRes.status === 200 && getMenusData.success, 'GET /api/bot/menus');

    // Create temporary test menu
    const createMenuRes = await fetch(`${baseUrl}/api/bot/menus`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ menuKey: `test_${Date.now()}`, title: 'Temporary Test Menu', description: 'Testing bot builder' })
    });
    const createdMenuData = await createMenuRes.json();
    assert(createMenuRes.status === 201 && createdMenuData.success, 'POST /api/bot/menus (Create Menu)');
    const testMenuId = createdMenuData.menu.id;

    // Delete temporary test menu
    const delMenuRes = await fetch(`${baseUrl}/api/bot/menus/${testMenuId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });
    const delMenuData = await delMenuRes.json();
    assert(delMenuRes.status === 200 && delMenuData.success, 'DELETE /api/bot/menus/:id (Cleanup Test Menu)');

    // Bookings API
    const bkRes = await fetch(`${baseUrl}/api/bookings`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const bkData = await bkRes.json();
    assert(bkRes.status === 200 && bkData.success, `GET /api/bookings returns ${bkData.bookings.length} bookings`);

    // Customers API
    const custRes = await fetch(`${baseUrl}/api/customers`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const custData = await custRes.json();
    assert(custRes.status === 200 && custData.success, `GET /api/customers returns ${custData.customers.length} customers`);

    // Analytics API
    const analRes = await fetch(`${baseUrl}/api/analytics?range=7d`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const analData = await analRes.json();
    assert(analRes.status === 200 && analData.success && analData.metrics, 'GET /api/analytics returns valid metrics & charts');

    // Audit Logs API
    const auditRes = await fetch(`${baseUrl}/api/audit-logs`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const auditData = await auditRes.json();
    assert(auditRes.status === 200 && auditData.success, `GET /api/audit-logs returns ${auditData.logs.length} audit trail records`);

    // Settings API
    const setRes = await fetch(`${baseUrl}/api/settings`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const setData = await setRes.json();
    assert(setRes.status === 200 && setData.success, 'GET /api/settings returns configuration');

  } finally {
    server.close();
  }

  console.log('\n===============================================================');
  console.log(`  RESULT: ${passedChecks} OF ${totalChecks} CHECKS PASSED SUCCESSFULLY (100%)`);
  console.log('  ALL FILES, DATABASE TABLES, AND API ENDPOINTS ARE FULLY OPERATIONAL!');
  console.log('===============================================================\n');
}

checkAll().catch(err => {
  console.error('\n❌ Verification Failed:', err);
  process.exit(1);
});
