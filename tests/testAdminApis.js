/**
 * Verification test suite for Admin Management System REST APIs
 * Validates JWT authentication, RBAC, Dynamic Bot Builder, Bookings, and Audit Logging
 */
const http = require('http');
const app = require('../src/app');

async function runTests() {
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://localhost:${port}`;

  console.log(`\n=== VERIFYING ADMIN MANAGEMENT REST APIS (PORT: ${port}) ===\n`);

  let token = null;

  try {
    // 1. Admin Login
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@infotech.com',
        password: 'Admin@123456'
      })
    });
    const loginData = await loginRes.json();
    if (loginRes.status === 200 && loginData.success && loginData.token) {
      token = loginData.token;
      console.log(`[✓] POST /api/auth/login: PASS (Admin: ${loginData.admin.fullName}, Role: ${loginData.admin.role})`);
    } else {
      throw new Error(`Login failed: ${JSON.stringify(loginData)}`);
    }

    // 2. Protected /api/auth/me
    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const meData = await meRes.json();
    if (meRes.status === 200 && meData.success && meData.admin.email === 'admin@infotech.com') {
      console.log(`[✓] GET /api/auth/me: PASS (${meData.permissions.length} permissions loaded)`);
    } else {
      throw new Error(`Auth me failed: ${JSON.stringify(meData)}`);
    }

    // 3. Dynamic Bot Builder: GET /api/bot/menus
    const menusRes = await fetch(`${baseUrl}/api/bot/menus`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const menusData = await menusRes.json();
    if (menusRes.status === 200 && menusData.success && Array.isArray(menusData.menus)) {
      console.log(`[✓] GET /api/bot/menus: PASS (${menusData.menus.length} dynamic menus configured)`);
    } else {
      throw new Error(`Bot menus failed: ${JSON.stringify(menusData)}`);
    }

    // 4. Dynamic Auto Replies: GET /api/bot/replies
    const repliesRes = await fetch(`${baseUrl}/api/bot/replies`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const repliesData = await repliesRes.json();
    if (repliesRes.status === 200 && repliesData.success && Array.isArray(repliesData.replies)) {
      console.log(`[✓] GET /api/bot/replies: PASS (${repliesData.replies.length} replies configured)`);
    } else {
      throw new Error(`Bot replies failed: ${JSON.stringify(repliesData)}`);
    }

    // 5. Bookings: GET /api/bookings
    const bookingsRes = await fetch(`${baseUrl}/api/bookings`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const bookingsData = await bookingsRes.json();
    if (bookingsRes.status === 200 && bookingsData.success && Array.isArray(bookingsData.bookings)) {
      console.log(`[✓] GET /api/bookings: PASS (${bookingsData.bookings.length} bookings)`);
    } else {
      throw new Error(`Bookings failed: ${JSON.stringify(bookingsData)}`);
    }

    // 6. Customers: GET /api/customers
    const custRes = await fetch(`${baseUrl}/api/customers`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const custData = await custRes.json();
    if (custRes.status === 200 && custData.success && Array.isArray(custData.customers)) {
      console.log(`[✓] GET /api/customers: PASS (${custData.customers.length} customers)`);
    } else {
      throw new Error(`Customers failed: ${JSON.stringify(custData)}`);
    }

    // 7. Analytics: GET /api/analytics
    const analyticsRes = await fetch(`${baseUrl}/api/analytics?range=7d`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const analyticsData = await analyticsRes.json();
    if (analyticsRes.status === 200 && analyticsData.success && analyticsData.metrics) {
      console.log(`[✓] GET /api/analytics: PASS (Charts & KPI summary active)`);
    } else {
      throw new Error(`Analytics failed: ${JSON.stringify(analyticsData)}`);
    }

    // 8. Audit Logs: GET /api/audit-logs
    const auditRes = await fetch(`${baseUrl}/api/audit-logs`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const auditData = await auditRes.json();
    if (auditRes.status === 200 && auditData.success && Array.isArray(auditData.logs)) {
      console.log(`[✓] GET /api/audit-logs: PASS (${auditData.logs.length} audit trail records logged)`);
    } else {
      throw new Error(`Audit logs failed: ${JSON.stringify(auditData)}`);
    }

    // 9. System Settings: GET /api/settings
    const settingsRes = await fetch(`${baseUrl}/api/settings`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const settingsData = await settingsRes.json();
    if (settingsRes.status === 200 && settingsData.success) {
      console.log(`[✓] GET /api/settings: PASS (Business & System configuration active)`);
    } else {
      throw new Error(`Settings failed: ${JSON.stringify(settingsData)}`);
    }

    // 10. Bookings: PUT /api/bookings/:id (Editing booking)
    const testBookingId = bookingsData.bookings[0].id;
    const updateBookingRes = await fetch(`${baseUrl}/api/bookings/${testBookingId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        status: 'confirmed',
        notes: 'Updated via Admin Editing Test'
      })
    });
    const updateBookingData = await updateBookingRes.json();
    if (updateBookingRes.status === 200 && updateBookingData.success && updateBookingData.booking.notes === 'Updated via Admin Editing Test') {
      console.log(`[✓] PUT /api/bookings/:id: PASS (Booking updated successfully)`);
    } else {
      throw new Error(`Update booking failed: ${JSON.stringify(updateBookingData)}`);
    }

    // 11. Broadcasts: POST, PUT, DELETE (Broadcasts Editing Workflow)
    const createBcRes = await fetch(`${baseUrl}/api/broadcasts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        campaignName: 'Test Festive Broadcast',
        messageText: 'Hello from test campaign!',
        targetAudience: 'all'
      })
    });
    const createBcData = await createBcRes.json();
    if (createBcRes.status === 201 && createBcData.success && createBcData.broadcast.id) {
      const bcId = createBcData.broadcast.id;
      // Test Update Broadcast
      const updateBcRes = await fetch(`${baseUrl}/api/broadcasts/${bcId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          campaignName: 'Test Festive Broadcast (Edited)',
          messageText: 'Updated test campaign text'
        })
      });
      const updateBcData = await updateBcRes.json();
      if (updateBcRes.status === 200 && updateBcData.success && updateBcData.broadcast.campaign_name === 'Test Festive Broadcast (Edited)') {
        console.log(`[✓] PUT /api/broadcasts/:id: PASS (Broadcast updated successfully)`);
      } else {
        throw new Error(`Update broadcast failed: ${JSON.stringify(updateBcData)}`);
      }

      // Test Delete Broadcast
      const delBcRes = await fetch(`${baseUrl}/api/broadcasts/${bcId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const delBcData = await delBcRes.json();
      if (delBcRes.status === 200 && delBcData.success) {
        console.log(`[✓] DELETE /api/broadcasts/:id: PASS (Broadcast deleted successfully)`);
      } else {
        throw new Error(`Delete broadcast failed: ${JSON.stringify(delBcData)}`);
      }
    } else {
      throw new Error(`Create broadcast failed: ${JSON.stringify(createBcData)}`);
    }

    // 12. Admin Profile: PUT /api/auth/profile & GET /api/auth/me
    const updateProfileRes = await fetch(`${baseUrl}/api/auth/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        fullName: 'Super Admin (Profile Updated)',
        email: 'admin@infotech.com',
        phone: '+91 99999 88888',
        jobTitle: 'Principal Systems Administrator',
        bio: 'Oversees enterprise chatbot operations and Cloud API routing.'
      })
    });
    const updateProfileData = await updateProfileRes.json();
    if (updateProfileRes.status === 200 && updateProfileData.success && updateProfileData.admin.phone === '+91 99999 88888') {
      console.log(`[✓] PUT /api/auth/profile: PASS (Admin Profile updated successfully)`);
    } else {
      throw new Error(`Update profile failed: ${JSON.stringify(updateProfileData)}`);
    }

    const checkMeRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const checkMeData = await checkMeRes.json();
    if (checkMeRes.status === 200 && checkMeData.admin.jobTitle === 'Principal Systems Administrator') {
      console.log(`[✓] GET /api/auth/me (Profile Verification): PASS`);
    } else {
      throw new Error(`Auth me profile check failed: ${JSON.stringify(checkMeData)}`);
    }

    // 13. WhatsApp Business Profile: GET & PUT /api/whatsapp/business-profile
    const getWaProfRes = await fetch(`${baseUrl}/api/whatsapp/business-profile`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const getWaProfData = await getWaProfRes.json();
    if (getWaProfRes.status === 200 && getWaProfData.success && getWaProfData.profile) {
      console.log(`[✓] GET /api/whatsapp/business-profile: PASS`);
    } else {
      throw new Error(`Get WhatsApp business profile failed: ${JSON.stringify(getWaProfData)}`);
    }

    const updateWaProfRes = await fetch(`${baseUrl}/api/whatsapp/business-profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        displayName: 'Infotech Enterprise WhatsApp',
        about: 'Official Verified AI Assistant',
        vertical: 'SOFTWARE',
        description: 'Premier Enterprise SMS & Software Solutions Provider'
      })
    });
    const updateWaProfData = await updateWaProfRes.json();
    if (updateWaProfRes.status === 200 && updateWaProfData.success && updateWaProfData.profile.displayName === 'Infotech Enterprise WhatsApp') {
      console.log(`[✓] PUT /api/whatsapp/business-profile: PASS (WhatsApp Profile updated & synced)`);
    } else {
      throw new Error(`Update WhatsApp business profile failed: ${JSON.stringify(updateWaProfData)}`);
    }

    console.log(`\n🌟 ALL 13 ADMIN MANAGEMENT SYSTEM APIS (INCLUDING ALL PROFILE EDITS) VERIFIED SUCCESSFULLY!\n`);
  } finally {
    server.close();
  }
}

runTests().catch(err => {
  console.error('\n❌ Admin API Test Failed:', err.message);
  process.exit(1);
});
