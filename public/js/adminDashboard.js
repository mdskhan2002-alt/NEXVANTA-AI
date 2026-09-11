/**
 * Infotech Software SMS - Complete Production Admin Dashboard
 * Handles all 18 Modules, Dynamic Bot Builder, Live Inbox, Bookings, Analytics, and Sockets
 */

let socket = null;
let currentActiveTab = 'dashboard';
let currentChatPhone = null;
let charts = {};

// Toast helper
function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  const bgClass = type === 'error' ? 'bg-rose-600' : (type === 'warning' ? 'bg-amber-600' : 'bg-emerald-600');
  const icon = type === 'error' ? 'fa-circle-xmark' : (type === 'warning' ? 'fa-triangle-exclamation' : 'fa-circle-check');

  toast.className = `${bgClass} text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-3 text-sm transition-all duration-300 transform translate-y-2 opacity-0 z-50`;
  toast.innerHTML = `<i class="fa-solid ${icon} text-lg"></i><span>${message}</span>`;

  container.appendChild(toast);
  setTimeout(() => toast.classList.remove('translate-y-2', 'opacity-0'), 10);
  setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-y-2');
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// Tab Switching
function switchTab(tabId) {
  currentActiveTab = tabId;

  // Update tab content visibility
  document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
  const target = document.getElementById(`tab-${tabId}`);
  if (target) target.classList.remove('hidden');

  // Update nav buttons active state
  document.querySelectorAll('.nav-btn').forEach(btn => {
    if (btn.getAttribute('data-tab') === tabId) {
      btn.classList.add('bg-slate-800', 'text-white');
    } else {
      btn.classList.remove('bg-slate-800', 'text-white');
    }
  });

  // Load specific data on demand
  switch (tabId) {
    case 'dashboard': loadDashboardMetrics(); break;
    case 'botbuilder': loadBotMenus(); break;
    case 'replies': loadBotReplies(); break;
    case 'livechat': loadLiveChatConversations(); break;
    case 'conversations': loadConversationsTable(); break;
    case 'customers': loadCustomers(); break;
    case 'bookings': loadBookings(); break;
    case 'services': loadServices(); break;
    case 'agents': loadAgents(); break;
    case 'broadcasts': loadBroadcasts(); break;
    case 'media': loadMedia(); break;
    case 'reviews': loadReviews(); break;
    case 'analytics': loadAnalytics(); break;
    case 'notifications': loadNotifications(); break;
    case 'whatsapp': loadWhatsAppConfig(); break;
    case 'admins': loadAdmins(); loadRoles(); break;
    case 'auditlogs': loadAuditLogs(); break;
    case 'settings': loadSettings(); break;
  }
}

// -------------------------------------------------------------
// 1. DASHBOARD & KPIS
// -------------------------------------------------------------
async function loadDashboardMetrics() {
  try {
    const res = await AdminAuth.fetch('/api/admin/metrics');
    const data = await res.json();
    if (!data.success) return;

    const m = data.metrics;
    document.getElementById('metricTotalCustomers').textContent = m.totalUsers || 0;
    document.getElementById('metricNewUsersToday').textContent = m.newUsersToday || 0;
    document.getElementById('metricTotalConversations').textContent = m.totalConversations || 0;
    document.getElementById('metricActiveConversations').textContent = m.activeConversations || 0;
    document.getElementById('metricTotalMessages').textContent = m.totalMessages || 0;
    document.getElementById('metricTodayMessages').textContent = m.todayMessages || 0;
    document.getElementById('metricTotalBookings').textContent = m.totalBookings || 0;
    document.getElementById('metricPendingBookings').textContent = m.pendingBookings || 0;
    document.getElementById('metricCompletedBookings').textContent = m.completedBookings || 0;
    document.getElementById('metricActiveAgents').textContent = m.activeAgents || 0;

    // Badges
    const handoverBadge = document.getElementById('handoverAlertBadge');
    if (handoverBadge) {
      if (m.activeAgentTakeovers > 0) {
        handoverBadge.classList.remove('hidden');
        document.getElementById('handoverAlertCount').textContent = `${m.activeAgentTakeovers} Takeover`;
      } else {
        handoverBadge.classList.add('hidden');
      }
    }

    loadDashboardCharts();
  } catch (err) {
    console.error('Metrics error:', err);
  }
}

async function loadDashboardCharts() {
  try {
    const res = await AdminAuth.fetch('/api/analytics?range=7d');
    const data = await res.json();
    if (!data.success || !window.Chart) return;

    // Messages Chart
    const msgCtx = document.getElementById('chartMessages');
    if (msgCtx && data.charts?.messages) {
      if (charts.messages) charts.messages.destroy();
      const labels = data.charts.messages.map(x => x.date || '');
      const totals = data.charts.messages.map(x => x.total || 0);

      charts.messages = new Chart(msgCtx, {
        type: 'line',
        data: {
          labels,
          datasets: [{
            label: 'Messages',
            data: totals,
            borderColor: '#6366f1',
            backgroundColor: 'rgba(99, 102, 241, 0.1)',
            fill: true,
            tension: 0.4
          }]
        },
        options: { responsive: true, maintainAspectRatio: false }
      });
    }

    // Popular Menus Chart
    const menuCtx = document.getElementById('chartMenus');
    if (menuCtx && data.charts?.popularMenus) {
      if (charts.menus) charts.menus.destroy();
      const labels = data.charts.popularMenus.map(m => m.label);
      const counts = data.charts.popularMenus.map(m => m.usageCount);

      charts.menus = new Chart(menuCtx, {
        type: 'doughnut',
        data: {
          labels,
          datasets: [{
            data: counts,
            backgroundColor: ['#10b981', '#3b82f6', '#f59e0b', '#ec4899', '#8b5cf6', '#14b8a6', '#64748b', '#ef4444']
          }]
        },
        options: { responsive: true, maintainAspectRatio: false }
      });
    }
  } catch (err) {
    console.error('Charts error:', err);
  }
}

// -------------------------------------------------------------
// 2. DYNAMIC BOT BUILDER (Section 4)
// -------------------------------------------------------------
async function loadBotMenus() {
  const container = document.getElementById('botMenuTree');
  if (!container) return;
  container.innerHTML = '<div class="p-8 text-center text-slate-400"><i class="fa-solid fa-spinner fa-spin text-2xl"></i><p class="mt-2">Loading Bot Menu Tree...</p></div>';

  try {
    const res = await AdminAuth.fetch('/api/bot/menus');
    const data = await res.json();
    if (!data.success) throw new Error(data.error);

    if (data.menus.length === 0) {
      container.innerHTML = '<div class="p-8 text-center text-slate-400">No bot menus found. Click "Add Menu" to create one.</div>';
      return;
    }

    container.innerHTML = data.menus.map(menu => `
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 mb-4">
        <div class="flex items-center justify-between pb-4 border-b border-slate-100">
          <div>
            <div class="flex items-center gap-2">
              <h3 class="font-bold text-slate-800 text-base">${menu.title}</h3>
              <span class="text-xs px-2 py-0.5 rounded-full ${menu.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}">${menu.is_active ? 'Active' : 'Disabled'}</span>
            </div>
            <p class="text-xs text-slate-400 mt-0.5">Key: <code class="bg-slate-100 px-1 py-0.5 rounded">${menu.menu_key}</code> &bull; ${menu.description || 'WhatsApp Navigation'}</p>
          </div>
          <div class="flex items-center gap-2">
            <button onclick="openAddMenuItemModal('${menu.id}')" class="px-3 py-1.5 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition">
              <i class="fa-solid fa-plus"></i> Add Option / Button
            </button>
            <button onclick="openEditMenuModal('${menu.id}', '${escapeHtml(menu.title)}', '${escapeHtml(menu.title_hi || '')}', '${escapeHtml(menu.title_hinglish || '')}', '${escapeHtml(menu.description || '')}', ${menu.is_active ? 1 : 0})" title="Edit Menu" class="p-1.5 text-slate-400 hover:text-indigo-600 rounded-lg"><i class="fa-solid fa-pen"></i></button>
            <button onclick="deleteMenu('${menu.id}')" title="Delete Menu" class="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"><i class="fa-solid fa-trash"></i></button>
          </div>
        </div>

        <!-- Menu Items List -->
        <div class="mt-4 space-y-2">
          ${(menu.items || []).map((item, idx) => `
            <div class="flex items-center justify-between p-3 bg-slate-50 hover:bg-slate-100/80 rounded-xl border border-slate-100 text-xs transition">
              <div class="flex items-center gap-3">
                <span class="w-6 h-6 rounded-full bg-slate-200 font-bold flex items-center justify-center text-slate-700 text-[11px]">${idx + 1}</span>
                <div>
                  <div class="font-semibold text-slate-800">${item.label}</div>
                  <div class="text-[11px] text-slate-400">Action: <span class="font-medium text-slate-600">${item.action_type}</span> &bull; Payload: <span class="font-medium text-slate-600">${item.action_payload || 'None'}</span></div>
                </div>
              </div>
              <div class="flex items-center gap-2">
                <button onclick="openEditMenuItemModal('${item.id}', '${escapeHtml(item.label)}', '${item.action_type}', '${escapeHtml(item.action_payload || '')}')" class="p-1.5 text-slate-400 hover:text-indigo-600 rounded"><i class="fa-solid fa-pen"></i></button>
                <button onclick="deleteMenuItem('${item.id}')" class="p-1.5 text-slate-400 hover:text-rose-600 rounded"><i class="fa-solid fa-trash"></i></button>
              </div>
            </div>
          `).join('')}
          ${(!menu.items || menu.items.length === 0) ? '<p class="text-xs text-slate-400 italic py-2">No menu options configured. Add options above.</p>' : ''}
        </div>
      </div>
    `).join('');
  } catch (err) {
    container.innerHTML = `<div class="p-4 bg-rose-50 text-rose-600 rounded-xl text-xs">Failed to load menus: ${err.message}</div>`;
  }
}

function openCreateMenuModal() {
  document.getElementById('modalMenuId').value = '';
  document.getElementById('menuModalTitle').textContent = 'Create Bot Menu';
  document.getElementById('btnMenuSubmit').textContent = 'Create Menu';
  document.getElementById('menuKeyContainer').style.display = 'block';
  document.getElementById('modalMenuKey').value = '';
  document.getElementById('modalMenuTitle').value = '';
  if (document.getElementById('modalMenuTitleHi')) document.getElementById('modalMenuTitleHi').value = '';
  if (document.getElementById('modalMenuTitleHinglish')) document.getElementById('modalMenuTitleHinglish').value = '';
  document.getElementById('modalMenuDesc').value = '';
  if (document.getElementById('modalMenuIsActive')) document.getElementById('modalMenuIsActive').value = '1';
  openModal('menuModal');
}

function openEditMenuModal(id, title, titleHi, titleHinglish, desc, isActive = 1) {
  document.getElementById('modalMenuId').value = id;
  document.getElementById('menuModalTitle').textContent = 'Edit Bot Menu';
  document.getElementById('btnMenuSubmit').textContent = 'Save Changes';
  document.getElementById('menuKeyContainer').style.display = 'none';
  document.getElementById('modalMenuTitle').value = title || '';
  if (document.getElementById('modalMenuTitleHi')) document.getElementById('modalMenuTitleHi').value = titleHi || '';
  if (document.getElementById('modalMenuTitleHinglish')) document.getElementById('modalMenuTitleHinglish').value = titleHinglish || '';
  document.getElementById('modalMenuDesc').value = desc || '';
  if (document.getElementById('modalMenuIsActive')) document.getElementById('modalMenuIsActive').value = String(isActive);
  openModal('menuModal');
}

async function handleMenuSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('modalMenuId').value;
  const menuKey = document.getElementById('modalMenuKey').value;
  const title = document.getElementById('modalMenuTitle').value;
  const titleHi = document.getElementById('modalMenuTitleHi')?.value || '';
  const titleHinglish = document.getElementById('modalMenuTitleHinglish')?.value || '';
  const description = document.getElementById('modalMenuDesc').value;
  const isActive = document.getElementById('modalMenuIsActive')?.value === '1';

  try {
    if (id) {
      const res = await AdminAuth.fetch(`/api/bot/menus/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ title, titleHi, titleHinglish, description, isActive })
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to update menu');
      showToast('Bot menu updated successfully');
    } else {
      const res = await AdminAuth.fetch('/api/bot/menus', {
        method: 'POST',
        body: JSON.stringify({ menuKey, title, titleHi, titleHinglish, description })
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to create menu');
      showToast('Bot menu created successfully');
    }
    closeModal('menuModal');
    loadBotMenus();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function handleCreateMenuSubmit(e) {
  return handleMenuSubmit(e);
}

async function deleteMenu(id) {
  if (!confirm('Are you sure you want to delete this menu and all its options?')) return;
  try {
    const res = await AdminAuth.fetch(`/api/bot/menus/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      showToast('Bot menu deleted');
      loadBotMenus();
    } else {
      showToast(data.error || 'Failed to delete menu', 'error');
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function deleteMenuItem(id) {
  if (!confirm('Are you sure you want to delete this menu item?')) return;
  try {
    const res = await AdminAuth.fetch(`/api/bot/menus/items/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      showToast('Menu item deleted');
      loadBotMenus();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openAddMenuItemModal(menuId) {
  document.getElementById('modalMenuItemMenuId').value = menuId;
  document.getElementById('modalMenuItemId').value = '';
  document.getElementById('modalMenuItemLabel').value = '';
  document.getElementById('modalMenuItemActionType').value = 'reply';
  document.getElementById('modalMenuItemActionPayload').value = '';
  openModal('menuItemModal');
}

function openEditMenuItemModal(id, label, actionType, actionPayload) {
  document.getElementById('modalMenuItemId').value = id;
  document.getElementById('modalMenuItemLabel').value = label;
  document.getElementById('modalMenuItemActionType').value = actionType;
  document.getElementById('modalMenuItemActionPayload').value = actionPayload;
  openModal('menuItemModal');
}

async function handleMenuItemSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('modalMenuItemId').value;
  const menuId = document.getElementById('modalMenuItemMenuId').value;
  const label = document.getElementById('modalMenuItemLabel').value;
  const actionType = document.getElementById('modalMenuItemActionType').value;
  const actionPayload = document.getElementById('modalMenuItemActionPayload').value;

  try {
    if (id) {
      await AdminAuth.fetch(`/api/bot/menus/items/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ label, actionType, actionPayload })
      });
      showToast('Menu item updated');
    } else {
      await AdminAuth.fetch(`/api/bot/menus/${menuId}/items`, {
        method: 'POST',
        body: JSON.stringify({ label, actionType, actionPayload })
      });
      showToast('Menu item added');
    }
    closeModal('menuItemModal');
    loadBotMenus();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// -------------------------------------------------------------
// 3. AUTO REPLIES (Section 5)
// -------------------------------------------------------------
async function loadBotReplies() {
  const container = document.getElementById('repliesTableBody');
  if (!container) return;
  container.innerHTML = '<tr><td colspan="5" class="p-6 text-center text-slate-400"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Loading auto replies...</td></tr>';

  try {
    const res = await AdminAuth.fetch('/api/bot/replies');
    const data = await res.json();
    if (!data.success) throw new Error(data.error);

    if (data.replies.length === 0) {
      container.innerHTML = '<tr><td colspan="5" class="p-6 text-center text-slate-400">No auto replies configured.</td></tr>';
      return;
    }

    container.innerHTML = data.replies.map(r => `
      <tr class="hover:bg-slate-50 transition border-b border-slate-100 text-xs">
        <td class="p-4 font-semibold text-slate-800">${r.title}</td>
        <td class="p-4">
          <span class="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[11px]">${r.trigger_type}</span>
          <span class="ml-1 text-slate-500">${r.trigger_match}</span>
        </td>
        <td class="p-4"><code class="bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded">${r.trigger_value}</code></td>
        <td class="p-4 text-slate-600 max-w-xs truncate">${escapeHtml(r.response_content)}</td>
        <td class="p-4 text-right space-x-1">
          <button onclick="openEditReplyModal('${r.id}', '${escapeHtml(r.title)}', '${r.trigger_type}', '${r.trigger_match}', '${escapeHtml(r.trigger_value)}', '${escapeHtml(r.response_content)}', '${r.response_type}', ${r.is_active ? 1 : 0})" title="Edit Auto Reply" class="p-1.5 text-slate-400 hover:text-indigo-600 rounded"><i class="fa-solid fa-pen"></i></button>
          <button onclick="deleteReply('${r.id}')" title="Delete Auto Reply" class="p-1.5 text-slate-400 hover:text-rose-600 rounded"><i class="fa-solid fa-trash"></i></button>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    container.innerHTML = `<tr><td colspan="5" class="p-4 bg-rose-50 text-rose-600">${err.message}</td></tr>`;
  }
}

async function deleteReply(id) {
  if (!confirm('Are you sure you want to delete this auto reply?')) return;
  try {
    const res = await AdminAuth.fetch(`/api/bot/replies/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      showToast('Auto reply deleted');
      loadBotReplies();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openAddReplyModal() {
  document.getElementById('modalReplyId').value = '';
  if (document.getElementById('replyModalTitle')) document.getElementById('replyModalTitle').textContent = 'Add Auto Reply';
  if (document.getElementById('btnReplySubmit')) document.getElementById('btnReplySubmit').textContent = 'Create Reply';
  document.getElementById('modalReplyTitle').value = '';
  if (document.getElementById('modalReplyTriggerType')) document.getElementById('modalReplyTriggerType').value = 'keyword';
  if (document.getElementById('modalReplyTriggerMatch')) document.getElementById('modalReplyTriggerMatch').value = 'contains';
  document.getElementById('modalReplyTriggerValue').value = '';
  document.getElementById('modalReplyContent').value = '';
  if (document.getElementById('modalReplyResponseType')) document.getElementById('modalReplyResponseType').value = 'text';
  if (document.getElementById('modalReplyIsActive')) document.getElementById('modalReplyIsActive').value = '1';
  openModal('replyModal');
}

function openEditReplyModal(id, title, triggerType, triggerMatch, triggerValue, content, responseType, isActive = 1) {
  document.getElementById('modalReplyId').value = id;
  if (document.getElementById('replyModalTitle')) document.getElementById('replyModalTitle').textContent = 'Edit Auto Reply';
  if (document.getElementById('btnReplySubmit')) document.getElementById('btnReplySubmit').textContent = 'Save Changes';
  document.getElementById('modalReplyTitle').value = title || '';
  if (document.getElementById('modalReplyTriggerType')) document.getElementById('modalReplyTriggerType').value = triggerType || 'keyword';
  if (document.getElementById('modalReplyTriggerMatch')) document.getElementById('modalReplyTriggerMatch').value = triggerMatch || 'contains';
  document.getElementById('modalReplyTriggerValue').value = triggerValue || '';
  document.getElementById('modalReplyContent').value = content || '';
  if (document.getElementById('modalReplyResponseType')) document.getElementById('modalReplyResponseType').value = responseType || 'text';
  if (document.getElementById('modalReplyIsActive')) document.getElementById('modalReplyIsActive').value = String(isActive !== undefined ? isActive : 1);
  openModal('replyModal');
}

async function handleReplySubmit(e) {
  e.preventDefault();
  const id = document.getElementById('modalReplyId').value;
  const payload = {
    title: document.getElementById('modalReplyTitle').value,
    triggerType: document.getElementById('modalReplyTriggerType')?.value || 'keyword',
    triggerMatch: document.getElementById('modalReplyTriggerMatch')?.value || 'contains',
    triggerValue: document.getElementById('modalReplyTriggerValue').value,
    responseContent: document.getElementById('modalReplyContent').value,
    responseType: document.getElementById('modalReplyResponseType')?.value || 'text',
    isActive: document.getElementById('modalReplyIsActive')?.value === '1'
  };

  try {
    if (id) {
      const res = await AdminAuth.fetch(`/api/bot/replies/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to update auto reply');
      showToast('Auto reply updated successfully');
    } else {
      const res = await AdminAuth.fetch('/api/bot/replies', { method: 'POST', body: JSON.stringify(payload) });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to create auto reply');
      showToast('Auto reply created successfully');
    }
    closeModal('replyModal');
    loadBotReplies();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// -------------------------------------------------------------
// 4. BOOKINGS & APPOINTMENTS (Section 9)
// -------------------------------------------------------------
async function loadBookings() {
  const container = document.getElementById('bookingsTableBody');
  if (!container) return;
  const status = document.getElementById('filterBookingStatus')?.value || 'all';
  const q = document.getElementById('searchBookingInput')?.value || '';

  container.innerHTML = '<tr><td colspan="7" class="p-6 text-center text-slate-400"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Loading bookings...</td></tr>';

  try {
    const res = await AdminAuth.fetch(`/api/bookings?status=${status}&q=${encodeURIComponent(q)}`);
    const data = await res.json();
    if (!data.success) throw new Error(data.error);

    if (data.bookings.length === 0) {
      container.innerHTML = '<tr><td colspan="7" class="p-6 text-center text-slate-400">No bookings match your filter.</td></tr>';
      return;
    }

    container.innerHTML = data.bookings.map(b => {
      const statusBadge = getBookingStatusBadge(b.status);
      return `
        <tr class="hover:bg-slate-50 transition border-b border-slate-100 text-xs">
          <td class="p-4 font-mono font-bold text-indigo-600">${b.booking_number}</td>
          <td class="p-4 font-semibold text-slate-800">${escapeHtml(b.customer_name)}<div class="text-[11px] text-slate-400 font-normal">${b.customer_phone}</div></td>
          <td class="p-4 font-medium text-slate-700">${escapeHtml(b.service_name)}</td>
          <td class="p-4"><i class="fa-regular fa-calendar mr-1 text-slate-400"></i>${b.booking_date} <span class="text-slate-400">${b.booking_time}</span></td>
          <td class="p-4">${statusBadge}</td>
          <td class="p-4 text-slate-500 max-w-xs truncate">${escapeHtml(b.notes || '—')}</td>
          <td class="p-4 text-right space-x-1">
            <button onclick="openEditBookingModal('${b.id}')" title="Edit Booking Details" class="p-1.5 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 rounded"><i class="fa-solid fa-pen"></i></button>
            <button onclick="updateBookingStatus('${b.id}', 'Confirmed')" title="Confirm Booking" class="p-1.5 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 rounded"><i class="fa-solid fa-check"></i></button>
            <button onclick="openRescheduleModal('${b.id}', '${b.booking_date}', '${b.booking_time}')" title="Reschedule" class="p-1.5 bg-amber-50 text-amber-600 hover:bg-amber-100 rounded"><i class="fa-solid fa-clock"></i></button>
            <button onclick="updateBookingStatus('${b.id}', 'Completed')" title="Mark Completed" class="p-1.5 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded"><i class="fa-solid fa-flag-checkered"></i></button>
            <button onclick="updateBookingStatus('${b.id}', 'Cancelled')" title="Cancel" class="p-1.5 bg-rose-50 text-rose-600 hover:bg-rose-100 rounded"><i class="fa-solid fa-xmark"></i></button>
            <button onclick="deleteBooking('${b.id}')" title="Delete Booking" class="p-1.5 bg-slate-100 text-slate-400 hover:text-rose-600 rounded"><i class="fa-solid fa-trash"></i></button>
          </td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    container.innerHTML = `<tr><td colspan="7" class="p-4 bg-rose-50 text-rose-600">${err.message}</td></tr>`;
  }
}

function getBookingStatusBadge(status) {
  const map = {
    'Pending': 'bg-amber-50 text-amber-600 border border-amber-200',
    'Confirmed': 'bg-emerald-50 text-emerald-600 border border-emerald-200',
    'Rejected': 'bg-rose-50 text-rose-600 border border-rose-200',
    'Rescheduled': 'bg-purple-50 text-purple-600 border border-purple-200',
    'Cancelled': 'bg-slate-100 text-slate-500',
    'Completed': 'bg-blue-50 text-blue-600 border border-blue-200'
  };
  return `<span class="px-2 py-0.5 text-[11px] font-semibold rounded-full ${map[status] || 'bg-slate-100 text-slate-600'}">${status}</span>`;
}

function openNewBookingModal() {
  document.getElementById('modalBookingId').value = '';
  document.getElementById('bookingModalTitle').textContent = 'New Booking';
  document.getElementById('btnBookingSubmit').textContent = 'Create Booking';
  document.getElementById('modalBookingCustomerName').value = '';
  document.getElementById('modalBookingCustomerPhone').value = '';
  document.getElementById('modalBookingServiceName').value = '';
  document.getElementById('modalBookingStatus').value = 'Pending';
  document.getElementById('modalBookingDate').value = new Date().toISOString().slice(0, 10);
  document.getElementById('modalBookingTime').value = '10:00 AM';
  document.getElementById('modalBookingNotes').value = '';
  openModal('bookingModal');
}

async function openEditBookingModal(id) {
  try {
    const res = await AdminAuth.fetch(`/api/bookings/${id}`);
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Failed to fetch booking');

    const b = data.booking;
    document.getElementById('modalBookingId').value = b.id;
    document.getElementById('bookingModalTitle').textContent = `Edit Booking (${b.booking_number})`;
    document.getElementById('btnBookingSubmit').textContent = 'Save Changes';
    document.getElementById('modalBookingCustomerName').value = b.customer_name || '';
    document.getElementById('modalBookingCustomerPhone').value = b.customer_phone || '';
    document.getElementById('modalBookingServiceName').value = b.service_name || '';
    document.getElementById('modalBookingStatus').value = b.status || 'Pending';
    document.getElementById('modalBookingDate').value = b.booking_date || '';
    document.getElementById('modalBookingTime').value = b.booking_time || '';
    document.getElementById('modalBookingNotes').value = b.notes || '';
    openModal('bookingModal');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleBookingSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('modalBookingId').value;
  const payload = {
    customerName: document.getElementById('modalBookingCustomerName').value,
    customerPhone: document.getElementById('modalBookingCustomerPhone').value,
    serviceName: document.getElementById('modalBookingServiceName').value,
    status: document.getElementById('modalBookingStatus').value,
    bookingDate: document.getElementById('modalBookingDate').value,
    bookingTime: document.getElementById('modalBookingTime').value,
    notes: document.getElementById('modalBookingNotes').value
  };

  try {
    if (id) {
      const res = await AdminAuth.fetch(`/api/bookings/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to update booking');
      showToast('Booking updated successfully');
    } else {
      const res = await AdminAuth.fetch('/api/bookings', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to create booking');
      showToast('New booking created successfully');
    }
    closeModal('bookingModal');
    loadBookings();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function deleteBooking(id) {
  if (!confirm('Are you sure you want to delete this booking?')) return;
  try {
    const res = await AdminAuth.fetch(`/api/bookings/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      showToast('Booking deleted');
      loadBookings();
    } else {
      showToast(data.error || 'Failed to delete booking', 'error');
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function updateBookingStatus(id, newStatus) {
  if (!confirm(`Update booking status to "${newStatus}"? An automated WhatsApp alert will be dispatched to the customer.`)) return;

  try {
    const res = await AdminAuth.fetch(`/api/bookings/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status: newStatus, notify: true })
    });
    const data = await res.json();
    if (data.success) {
      showToast(`Booking marked as ${newStatus}! WhatsApp alert sent.`);
      loadBookings();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openRescheduleModal(id, date, time) {
  document.getElementById('rescheduleBookingId').value = id;
  document.getElementById('rescheduleDate').value = date;
  document.getElementById('rescheduleTime').value = time;
  openModal('rescheduleModal');
}

async function handleRescheduleSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('rescheduleBookingId').value;
  const date = document.getElementById('rescheduleDate').value;
  const time = document.getElementById('rescheduleTime').value;

  try {
    const res = await AdminAuth.fetch(`/api/bookings/${id}/reschedule`, {
      method: 'PUT',
      body: JSON.stringify({ date, time, notify: true })
    });
    const data = await res.json();
    if (data.success) {
      showToast('Booking rescheduled & WhatsApp alert dispatched!');
      closeModal('rescheduleModal');
      loadBookings();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// -------------------------------------------------------------
// 5. CUSTOMERS (Section 10)
// -------------------------------------------------------------
async function loadCustomers() {
  const container = document.getElementById('customersTableBody');
  if (!container) return;
  const q = document.getElementById('searchCustomerInput')?.value || '';

  container.innerHTML = '<tr><td colspan="6" class="p-6 text-center text-slate-400"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Loading customers...</td></tr>';

  try {
    const res = await AdminAuth.fetch(`/api/customers?q=${encodeURIComponent(q)}`);
    const data = await res.json();
    if (!data.success) throw new Error(data.error);

    if (data.customers.length === 0) {
      container.innerHTML = '<tr><td colspan="6" class="p-6 text-center text-slate-400">No customers found.</td></tr>';
      return;
    }

    container.innerHTML = data.customers.map(c => `
      <tr class="hover:bg-slate-50 transition border-b border-slate-100 text-xs">
        <td class="p-4 font-semibold text-slate-800">${escapeHtml(c.name || 'Customer')}<div class="text-[11px] text-slate-400 font-mono">${c.phone}</div></td>
        <td class="p-4"><span class="px-2 py-0.5 rounded text-[11px] font-semibold ${c.status === 'blocked' ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}">${c.status}</span></td>
        <td class="p-4">${c.total_messages || 0}</td>
        <td class="p-4">${c.total_bookings || 0}</td>
        <td class="p-4 text-slate-400">${(c.last_interaction_at || '').slice(0, 16).replace('T', ' ')}</td>
        <td class="p-4 text-right space-x-1">
          <button onclick="openEditCustomerModal('${c.id}')" title="Edit Customer Details" class="p-1.5 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 rounded"><i class="fa-solid fa-pen"></i></button>
          <button onclick="openCustomerProfile('${c.id}')" class="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs">View Profile</button>
          <button onclick="toggleBlockCustomer('${c.id}', ${c.status !== 'blocked'})" class="px-2.5 py-1 ${c.status === 'blocked' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'} rounded text-xs">${c.status === 'blocked' ? 'Unblock' : 'Block'}</button>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    container.innerHTML = `<tr><td colspan="6" class="p-4 bg-rose-50 text-rose-600">${err.message}</td></tr>`;
  }
}

async function openEditCustomerModal(id) {
  try {
    const res = await AdminAuth.fetch(`/api/customers/${id}`);
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Failed to fetch customer');

    const c = data.customer;
    document.getElementById('modalCustomerId').value = c.id;
    document.getElementById('customerModalTitle').textContent = `Edit Customer: ${c.name || c.phone}`;
    document.getElementById('modalCustName').value = c.name || '';
    document.getElementById('modalCustPhone').value = c.phone || '';
    document.getElementById('modalCustEmail').value = c.email || '';
    document.getElementById('modalCustLanguage').value = c.language || 'en';
    document.getElementById('modalCustStatus').value = c.status || 'active';
    document.getElementById('modalCustTags').value = c.tags || '';
    document.getElementById('modalCustNotes').value = c.notes || '';
    openModal('customerModal');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openEditCustomerModalFromProfile() {
  if (currentProfileCustomerId) {
    closeModal('customerProfileModal');
    openEditCustomerModal(currentProfileCustomerId);
  }
}

async function handleCustomerEditSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('modalCustomerId').value;
  const payload = {
    name: document.getElementById('modalCustName').value,
    phone: document.getElementById('modalCustPhone').value,
    email: document.getElementById('modalCustEmail').value,
    language: document.getElementById('modalCustLanguage').value,
    status: document.getElementById('modalCustStatus').value,
    tags: document.getElementById('modalCustTags').value,
    notes: document.getElementById('modalCustNotes').value
  };

  try {
    const res = await AdminAuth.fetch(`/api/customers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Failed to update customer');
    showToast('Customer details updated successfully');
    closeModal('customerModal');
    loadCustomers();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function toggleBlockCustomer(id, block) {
  try {
    const res = await AdminAuth.fetch(`/api/customers/${id}/block`, {
      method: 'POST',
      body: JSON.stringify({ block })
    });
    const data = await res.json();
    if (data.success) {
      showToast(data.message);
      loadCustomers();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// -------------------------------------------------------------
// 6. WHATSAPP CONFIGURATION (Section 13)
// -------------------------------------------------------------
async function loadWhatsAppConfig() {
  try {
    const res = await AdminAuth.fetch('/api/whatsapp/config');
    const data = await res.json();
    if (!data.success) return;

    const cfg = data.config;
    if (document.getElementById('cfgPhoneId')) document.getElementById('cfgPhoneId').value = cfg.phoneNumberId || '';
    if (document.getElementById('cfgBusinessAccountId')) document.getElementById('cfgBusinessAccountId').value = cfg.businessAccountId || '';
    if (document.getElementById('cfgVerifyToken')) document.getElementById('cfgVerifyToken').value = cfg.verifyToken || '';
    if (document.getElementById('cfgAccessToken')) document.getElementById('cfgAccessToken').value = cfg.maskedAccessToken || '';
    if (document.getElementById('cfgWebhookUrl')) document.getElementById('cfgWebhookUrl').value = cfg.webhookUrl || '';

    const statusBadge = document.getElementById('whatsappStatusBadge');
    if (statusBadge) {
      if (cfg.isConfigured) {
        statusBadge.innerHTML = '<span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span><span class="text-emerald-700 font-semibold text-xs">API Configured</span>';
      } else {
        statusBadge.innerHTML = '<span class="w-2 h-2 rounded-full bg-amber-500"></span><span class="text-amber-700 font-semibold text-xs">Credentials Missing</span>';
      }
    }

    // Also load WhatsApp Business Profile (Meta Cloud Profile)
    try {
      const pRes = await AdminAuth.fetch('/api/whatsapp/business-profile');
      const pData = await pRes.json();
      if (pData.success && pData.profile) {
        const p = pData.profile;
        if (document.getElementById('cfgWaDisplayName')) document.getElementById('cfgWaDisplayName').value = p.displayName || '';
        if (document.getElementById('cfgWaAbout')) document.getElementById('cfgWaAbout').value = p.about || '';
        if (document.getElementById('cfgWaVertical')) document.getElementById('cfgWaVertical').value = p.vertical || 'SOFTWARE';
        if (document.getElementById('cfgWaDescription')) document.getElementById('cfgWaDescription').value = p.description || '';
        if (document.getElementById('cfgWaAddress')) document.getElementById('cfgWaAddress').value = p.address || '';
        if (document.getElementById('cfgWaEmail')) document.getElementById('cfgWaEmail').value = p.email || '';
        if (document.getElementById('cfgWaWebsite1')) document.getElementById('cfgWaWebsite1').value = p.website1 || '';
        if (document.getElementById('cfgWaWebsite2')) document.getElementById('cfgWaWebsite2').value = p.website2 || '';
        if (document.getElementById('cfgWaProfilePicUrl')) document.getElementById('cfgWaProfilePicUrl').value = p.profilePictureUrl || '';
      }
    } catch (pe) {}
  } catch (err) {
    console.error('WhatsApp config error:', err);
  }
}

async function handleWhatsAppConfigSubmit(e) {
  e.preventDefault();
  const phoneNumberId = document.getElementById('cfgPhoneId').value;
  const businessAccountId = document.getElementById('cfgBusinessAccountId').value;
  const verifyToken = document.getElementById('cfgVerifyToken').value;
  const accessToken = document.getElementById('cfgAccessToken').value;

  try {
    const res = await AdminAuth.fetch('/api/whatsapp/config', {
      method: 'PUT',
      body: JSON.stringify({ phoneNumberId, businessAccountId, verifyToken, accessToken })
    });
    const data = await res.json();
    if (data.success) {
      showToast('WhatsApp settings updated successfully!');
      loadWhatsAppConfig();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleWhatsAppBusinessProfileSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('btnSaveWaProfile');
  if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Saving & Syncing...';

  const payload = {
    displayName: document.getElementById('cfgWaDisplayName').value,
    about: document.getElementById('cfgWaAbout').value,
    vertical: document.getElementById('cfgWaVertical').value,
    description: document.getElementById('cfgWaDescription').value,
    address: document.getElementById('cfgWaAddress').value,
    email: document.getElementById('cfgWaEmail').value,
    website1: document.getElementById('cfgWaWebsite1').value,
    website2: document.getElementById('cfgWaWebsite2').value,
    profilePictureUrl: document.getElementById('cfgWaProfilePicUrl').value
  };

  try {
    const res = await AdminAuth.fetch('/api/whatsapp/business-profile', {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Failed to update WhatsApp profile');

    showToast(data.message || 'WhatsApp Business Profile updated successfully!');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    if (btn) btn.innerHTML = '<i class="fa-brands fa-whatsapp mr-1.5"></i> Save WhatsApp Business Profile';
  }
}

async function testWhatsAppConnection() {
  const btn = document.getElementById('btnTestConnection');
  if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Testing...';

  try {
    const res = await AdminAuth.fetch('/api/whatsapp/test-connection', { method: 'POST' });
    const data = await res.json();
    if (data.connected) {
      showToast(`Connected! Verified Name: ${data.details.verifiedName}`);
    } else {
      showToast(data.message || 'Connection failed', 'error');
    }
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    if (btn) btn.innerHTML = '<i class="fa-solid fa-plug mr-1"></i> Test Meta API Connection';
  }
}

// -------------------------------------------------------------
// 7. ADMINS & ROLES (Section 2 & Section 34)
// -------------------------------------------------------------
async function loadAdmins() {
  const container = document.getElementById('adminsTableBody');
  if (!container) return;

  try {
    const res = await AdminAuth.fetch('/api/admins');
    const data = await res.json();
    if (!data.success) return;

    container.innerHTML = data.admins.map(a => `
      <tr class="hover:bg-slate-50 transition border-b border-slate-100 text-xs">
        <td class="p-4 font-semibold text-slate-800">${escapeHtml(a.full_name)}<div class="text-[11px] text-slate-400 font-mono">${a.email}</div></td>
        <td class="p-4"><span class="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold text-[11px]">${a.role_name}</span></td>
        <td class="p-4"><span class="px-2 py-0.5 rounded font-semibold text-[11px] ${a.status === 'active' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}">${a.status}</span></td>
        <td class="p-4 text-slate-400">${a.last_login_at ? a.last_login_at.slice(0, 16).replace('T', ' ') : 'Never'}</td>
        <td class="p-4 text-right space-x-1">
          <button onclick="openEditAdminModal('${a.id}')" title="Edit Admin" class="p-1.5 text-slate-400 hover:text-indigo-600 rounded"><i class="fa-solid fa-pen"></i></button>
          <button onclick="deleteAdmin('${a.id}')" title="Deactivate Admin" class="p-1.5 text-slate-400 hover:text-rose-600 rounded"><i class="fa-solid fa-trash"></i></button>
        </td>
      </tr>
    `).join('');
    loadRoles();
  } catch (err) {
    console.error('Admins load error:', err);
  }
}

async function loadRoles() {
  const select = document.getElementById('modalAdminRole');
  const dirContainer = document.getElementById('rolesListContainer');
  try {
    const res = await AdminAuth.fetch('/api/roles');
    const data = await res.json();
    if (data.success && data.roles) {
      if (select) {
        select.innerHTML = data.roles.map(r => `<option value="${r.id}">${r.name} (${r.slug})</option>`).join('');
      }

      if (dirContainer) {
        dirContainer.innerHTML = data.roles.map(r => {
          const perms = r.permissions || [];
          const roleBadgeColor = r.slug === 'super_admin' ? 'bg-indigo-100 text-indigo-800 border-indigo-200' : (r.slug === 'admin' ? 'bg-blue-100 text-blue-800 border-blue-200' : 'bg-amber-100 text-amber-800 border-amber-200');
          return `
            <div class="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col justify-between space-y-3">
              <div>
                <div class="flex items-center justify-between">
                  <h4 class="font-bold text-slate-800 text-sm">${escapeHtml(r.name)}</h4>
                  <span class="px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded border ${roleBadgeColor}">
                    ${escapeHtml(r.slug)}
                  </span>
                </div>
                <p class="text-xs text-slate-500 mt-1">${escapeHtml(r.description || 'System role access tier')}</p>
              </div>

              <div class="pt-2 border-t border-slate-200/60">
                <div class="text-[11px] font-bold text-slate-600 mb-1.5 flex items-center justify-between">
                  <span>Assigned Permissions:</span>
                  <span class="text-indigo-600 font-mono text-[10px]">${perms.length} perms</span>
                </div>
                <div class="flex flex-wrap gap-1 max-h-36 overflow-y-auto pr-1">
                  ${perms.map(p => `
                    <span class="px-1.5 py-0.5 bg-white border border-slate-200 rounded text-[10px] text-slate-700" title="${escapeHtml(p.description || p.name)}">
                      ${escapeHtml(p.name || p.code)}
                    </span>
                  `).join('')}
                </div>
              </div>
            </div>
          `;
        }).join('');
      }
    }
  } catch (e) {
    console.error('Roles load error:', e);
  }
}

function openAddAdminModal() {
  document.getElementById('modalAdminId').value = '';
  document.getElementById('adminModalTitle').textContent = 'Add New Admin User';
  document.getElementById('btnAdminSubmit').textContent = 'Create Admin';
  document.getElementById('modalAdminUsername').value = '';
  document.getElementById('modalAdminUsername').readOnly = false;
  document.getElementById('modalAdminFullName').value = '';
  document.getElementById('modalAdminEmail').value = '';
  document.getElementById('modalAdminPassword').value = '';
  document.getElementById('modalAdminPassword').required = true;
  if (document.getElementById('modalAdminPasswordReqStar')) document.getElementById('modalAdminPasswordReqStar').style.display = 'inline';
  if (document.getElementById('modalAdminPasswordHelp')) document.getElementById('modalAdminPasswordHelp').textContent = 'Required (Min 6 chars)';
  if (document.getElementById('modalAdminStatus')) document.getElementById('modalAdminStatus').value = 'active';
  loadRoles();
  openModal('adminModal');
}

async function openEditAdminModal(id) {
  try {
    const res = await AdminAuth.fetch(`/api/admins/${id}`);
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Failed to fetch admin');

    const a = data.admin;
    document.getElementById('modalAdminId').value = a.id;
    document.getElementById('adminModalTitle').textContent = `Edit Admin: ${a.full_name || a.username}`;
    document.getElementById('btnAdminSubmit').textContent = 'Save Changes';
    document.getElementById('modalAdminUsername').value = a.username || '';
    document.getElementById('modalAdminUsername').readOnly = true;
    document.getElementById('modalAdminFullName').value = a.full_name || '';
    document.getElementById('modalAdminEmail').value = a.email || '';
    document.getElementById('modalAdminPassword').value = '';
    document.getElementById('modalAdminPassword').required = false;
    if (document.getElementById('modalAdminPasswordReqStar')) document.getElementById('modalAdminPasswordReqStar').style.display = 'none';
    if (document.getElementById('modalAdminPasswordHelp')) document.getElementById('modalAdminPasswordHelp').textContent = 'Leave blank to keep existing password';
    await loadRoles();
    if (document.getElementById('modalAdminRole')) document.getElementById('modalAdminRole').value = a.role_id || '';
    if (document.getElementById('modalAdminStatus')) document.getElementById('modalAdminStatus').value = a.status || 'active';
    openModal('adminModal');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleAdminSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('modalAdminId').value;
  const username = document.getElementById('modalAdminUsername').value;
  const fullName = document.getElementById('modalAdminFullName').value;
  const email = document.getElementById('modalAdminEmail').value;
  const password = document.getElementById('modalAdminPassword').value;
  const roleId = document.getElementById('modalAdminRole').value;
  const status = document.getElementById('modalAdminStatus')?.value || 'active';

  try {
    if (id) {
      const payload = { fullName, email, roleId, status };
      if (password && password.trim()) payload.password = password.trim();
      const res = await AdminAuth.fetch(`/api/admins/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to update admin');
      showToast('Admin user updated successfully');
    } else {
      const res = await AdminAuth.fetch('/api/admins', {
        method: 'POST',
        body: JSON.stringify({ username, fullName, email, password, roleId, status })
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to create admin');
      showToast('Admin user created successfully');
    }
    closeModal('adminModal');
    loadAdmins();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function handleCreateAdminSubmit(e) {
  return handleAdminSubmit(e);
}

async function deleteAdmin(id) {
  if (!confirm('Are you sure you want to deactivate this admin user?')) return;
  try {
    const res = await AdminAuth.fetch(`/api/admins/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      showToast('Admin user deactivated');
      loadAdmins();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// -------------------------------------------------------------
// 8. AUDIT LOGS (Section 20)
// -------------------------------------------------------------
async function loadAuditLogs() {
  const container = document.getElementById('auditLogsTableBody');
  if (!container) return;
  const q = document.getElementById('searchAuditInput')?.value || '';

  try {
    const res = await AdminAuth.fetch(`/api/audit-logs?q=${encodeURIComponent(q)}`);
    const data = await res.json();
    if (!data.success) return;

    container.innerHTML = data.logs.map(l => `
      <tr class="hover:bg-slate-50 transition border-b border-slate-100 text-xs">
        <td class="p-4 font-semibold text-slate-800">${l.admin_name || 'System'}</td>
        <td class="p-4"><code class="bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded text-[11px]">${l.action}</code></td>
        <td class="p-4 text-slate-600">${l.resource || '—'}</td>
        <td class="p-4 text-slate-500 max-w-xs truncate">${escapeHtml(l.new_value || l.old_value || '—')}</td>
        <td class="p-4 text-slate-400 font-mono text-[11px]">${l.ip_address || '—'}</td>
        <td class="p-4 text-slate-400">${(l.created_at || '').slice(0, 16).replace('T', ' ')}</td>
      </tr>
    `).join('');
  } catch (err) {
    console.error('Audit logs error:', err);
  }
}

// -------------------------------------------------------------
// 9. MODAL UTILITIES
// -------------------------------------------------------------
function openModal(id) {
  const m = document.getElementById(id);
  if (m) {
    m.classList.remove('hidden');
    m.classList.add('flex');
  }
}

function closeModal(id) {
  const m = document.getElementById(id);
  if (m) {
    m.classList.add('hidden');
    m.classList.remove('flex');
  }
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// -------------------------------------------------------------
// 10. LIVE CHAT INBOX (Section 11 & 12)
// -------------------------------------------------------------
let liveChatConversations = [];
let currentLiveChatPhone = null;

async function loadLiveChatConversations() {
  const container = document.getElementById('liveChatList');
  if (!container) return;
  container.innerHTML = '<div class="p-6 text-center text-slate-400 text-xs"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Loading chats...</div>';

  try {
    const res = await AdminAuth.fetch('/api/conversations');
    const data = await res.json();
    if (!data.success) throw new Error(data.error);

    liveChatConversations = data.conversations || [];
    renderLiveChatList(liveChatConversations);

    if (currentLiveChatPhone) {
      selectLiveChat(currentLiveChatPhone);
    } else if (liveChatConversations.length > 0) {
      selectLiveChat(liveChatConversations[0].phone);
    }
  } catch (err) {
    container.innerHTML = `<div class="p-4 bg-rose-50 text-rose-600 text-xs">${err.message}</div>`;
  }
}

function renderLiveChatList(list) {
  const container = document.getElementById('liveChatList');
  if (!container) return;

  if (list.length === 0) {
    container.innerHTML = '<div class="p-6 text-center text-slate-400 text-xs">No conversations yet.</div>';
    return;
  }

  container.innerHTML = list.map(c => {
    const isActive = c.phone === currentLiveChatPhone;
    const initial = (c.name || c.phone || 'C').charAt(0).toUpperCase();
    const timeStr = c.last_message_at ? new Date(c.last_message_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

    return `
      <div onclick="selectLiveChat('${c.phone}')" class="p-3.5 cursor-pointer hover:bg-slate-50 transition flex items-center justify-between gap-3 ${isActive ? 'bg-indigo-50/70 border-l-4 border-indigo-600' : ''}">
        <div class="flex items-center gap-3 overflow-hidden">
          <div class="w-10 h-10 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center text-xs shrink-0">
            ${initial}
          </div>
          <div class="overflow-hidden">
            <div class="flex items-center gap-1.5">
              <h4 class="font-bold text-slate-800 text-xs truncate">${escapeHtml(c.name || c.phone)}</h4>
              ${c.human_agent_takeover ? '<span class="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-100 text-amber-800">AGENT</span>' : ''}
            </div>
            <p class="text-[11px] text-slate-500 truncate mt-0.5">${escapeHtml(c.last_message || 'Started conversation')}</p>
          </div>
        </div>
        <div class="flex flex-col items-end shrink-0 text-[10px] text-slate-400">
          <span>${timeStr}</span>
          ${c.unread_count > 0 ? `<span class="mt-1 px-1.5 py-0.5 rounded-full bg-emerald-600 text-white font-bold text-[9px]">${c.unread_count}</span>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

async function selectLiveChat(phone) {
  currentLiveChatPhone = phone;
  const conv = liveChatConversations.find(c => c.phone === phone) || { phone, name: 'Customer' };

  const nameEl = document.getElementById('activeChatName');
  const phoneEl = document.getElementById('activeChatPhone');
  if (nameEl) nameEl.textContent = conv.name || conv.phone;
  if (phoneEl) phoneEl.textContent = `+${conv.phone}`;

  const btnTakeover = document.getElementById('btnToggleTakeover');
  if (btnTakeover) {
    if (conv.human_agent_takeover) {
      btnTakeover.className = 'px-3 py-1 bg-amber-500 text-white rounded-full text-xs font-bold transition';
      btnTakeover.textContent = 'Agent Takeover Active';
    } else {
      btnTakeover.className = 'px-3 py-1 bg-slate-200 text-slate-700 rounded-full text-xs font-bold transition';
      btnTakeover.textContent = 'Bot Active';
    }
  }

  renderLiveChatList(liveChatConversations);

  const msgsContainer = document.getElementById('liveChatMessages');
  if (!msgsContainer) return;
  msgsContainer.innerHTML = '<div class="text-center text-slate-400 text-xs py-8"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Loading messages...</div>';

  try {
    const res = await AdminAuth.fetch(`/api/messages/${phone}`);
    const data = await res.json();
    if (!data.success) throw new Error(data.error);

    const messages = data.messages || [];
    if (messages.length === 0) {
      msgsContainer.innerHTML = '<div class="text-center text-slate-400 text-xs py-10">No messages in this conversation. Send a message below!</div>';
      return;
    }

    msgsContainer.innerHTML = messages.map(m => {
      const isOutbound = m.direction === 'outbound';
      const bubbleBg = isOutbound ? 'bg-emerald-600 text-white ml-auto' : 'bg-white text-slate-800 mr-auto border border-slate-200';
      const senderLabel = m.sender_type === 'agent' ? '👨‍💼 Agent' : (m.sender_type === 'bot' ? '🤖 Bot' : '👤 Customer');
      const timeStr = m.created_at ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

      return `
        <div class="flex flex-col ${isOutbound ? 'items-end' : 'items-start'}">
          <div class="text-[10px] text-slate-400 mb-1 px-1">${senderLabel} &bull; ${timeStr}</div>
          <div class="max-w-md p-3 rounded-2xl ${bubbleBg} shadow-sm text-xs leading-relaxed whitespace-pre-wrap">${escapeHtml(m.text)}</div>
        </div>
      `;
    }).join('');

    msgsContainer.scrollTop = msgsContainer.scrollHeight;
  } catch (err) {
    msgsContainer.innerHTML = `<div class="p-4 bg-rose-50 text-rose-600 text-xs">${err.message}</div>`;
  }
}

async function sendLiveChatMessage(e) {
  e.preventDefault();
  if (!currentLiveChatPhone) {
    showToast('Please select a conversation first', 'warning');
    return;
  }

  const input = document.getElementById('liveChatInput');
  const text = input.value.trim();
  if (!text) return;

  try {
    const res = await AdminAuth.fetch(`/api/conversations/${currentLiveChatPhone}/reply`, {
      method: 'POST',
      body: JSON.stringify({ text })
    });
    const data = await res.json();
    if (data.success) {
      input.value = '';
      selectLiveChat(currentLiveChatPhone);
    } else {
      showToast(data.error || 'Failed to send message', 'error');
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function toggleTakeoverCurrent() {
  if (!currentLiveChatPhone) return;
  const conv = liveChatConversations.find(c => c.phone === currentLiveChatPhone);
  const nextVal = conv ? !conv.human_agent_takeover : true;

  try {
    const res = await AdminAuth.fetch(`/api/conversations/${currentLiveChatPhone}/takeover`, {
      method: 'POST',
      body: JSON.stringify({ takeover: nextVal })
    });
    const data = await res.json();
    if (data.success) {
      showToast(nextVal ? 'Human agent takeover activated. Bot paused.' : 'Bot resumed automated replies.');
      loadLiveChatConversations();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// -------------------------------------------------------------
// 11. CONVERSATIONS MANAGER (Section 11)
// -------------------------------------------------------------
async function loadConversationsTable() {
  const container = document.getElementById('conversationsTableContainer');
  if (!container) return;
  container.innerHTML = '<div class="p-6 text-center text-slate-400 text-xs"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Loading conversations...</div>';

  try {
    const res = await AdminAuth.fetch('/api/conversations');
    const data = await res.json();
    if (!data.success) throw new Error(data.error);

    const list = data.conversations || [];
    container.innerHTML = `
      <div class="overflow-x-auto">
        <table class="w-full text-left">
          <thead class="bg-slate-50 border-b text-[11px] font-bold uppercase text-slate-500">
            <tr>
              <th class="p-4">Customer</th>
              <th class="p-4">Status</th>
              <th class="p-4">Mode</th>
              <th class="p-4">Unread</th>
              <th class="p-4">Last Message</th>
              <th class="p-4">Last Activity</th>
              <th class="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${list.map(c => `
              <tr class="hover:bg-slate-50 transition border-b border-slate-100 text-xs">
                <td class="p-4 font-semibold text-slate-800">${c.name || 'Customer'}<div class="text-[11px] text-slate-400 font-mono">${c.phone}</div></td>
                <td class="p-4"><span class="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-700 capitalize">${c.status || 'open'}</span></td>
                <td class="p-4"><span class="px-2 py-0.5 rounded text-[11px] font-semibold ${c.human_agent_takeover ? 'bg-purple-100 text-purple-700' : 'bg-emerald-100 text-emerald-700'}">${c.human_agent_takeover ? 'Human Agent' : 'Automated Bot'}</span></td>
                <td class="p-4 font-bold ${c.unread_count > 0 ? 'text-emerald-600' : 'text-slate-400'}">${c.unread_count || 0}</td>
                <td class="p-4 text-slate-600 max-w-xs truncate">${escapeHtml(c.last_message || '—')}</td>
                <td class="p-4 text-slate-400">${c.last_message_at ? c.last_message_at.slice(0, 16).replace('T', ' ') : '—'}</td>
                <td class="p-4 text-right space-x-1">
                  <button onclick="currentLiveChatPhone='${c.phone}'; switchTab('livechat');" class="px-2.5 py-1 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 rounded text-xs font-semibold">Open Chat</button>
                  <button onclick="closeConversation('${c.id}')" class="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded text-xs">Close</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  } catch (err) {
    container.innerHTML = `<div class="p-4 bg-rose-50 text-rose-600 text-xs">${err.message}</div>`;
  }
}

async function closeConversation(id) {
  try {
    const res = await AdminAuth.fetch(`/api/conversations/${id}/close`, { method: 'PUT' });
    const data = await res.json();
    if (data.success) {
      showToast('Conversation marked as closed');
      loadConversationsTable();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// -------------------------------------------------------------
// 12. SERVICES CATALOG MANAGEMENT (Section 8)
// -------------------------------------------------------------
async function loadServices() {
  const container = document.getElementById('servicesContainer');
  if (!container) return;
  container.innerHTML = '<div class="col-span-3 p-8 text-center text-slate-400 text-xs"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Loading services...</div>';

  try {
    const res = await AdminAuth.fetch('/api/services');
    const data = await res.json();
    if (!data.success) throw new Error(data.error);

    const services = data.services || [];
    container.innerHTML = services.map(s => `
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col justify-between">
        <div>
          <div class="flex items-center justify-between mb-2">
            <span class="px-2 py-0.5 text-[10px] font-bold uppercase rounded-full ${s.category === 'software' ? 'bg-indigo-100 text-indigo-700' : 'bg-emerald-100 text-emerald-700'}">${s.category}</span>
            <span class="text-xs font-bold text-slate-900">${s.price || 'Contact for price'}</span>
          </div>
          <h3 class="font-bold text-slate-800 text-sm">${s.name}</h3>
          ${s.name_hi ? `<div class="text-[11px] text-slate-400">${s.name_hi}</div>` : ''}
          <p class="text-xs text-slate-500 mt-2 line-clamp-3">${s.short_desc || s.shortDesc || ''}</p>
        </div>
        <div class="pt-4 border-t mt-4 flex items-center justify-between text-xs">
          <span class="text-slate-400">${s.duration || 'Flexible'}</span>
          <div class="space-x-1">
            <button onclick="openEditServiceModal('${s.id}', '${escapeHtml(s.name)}', '${escapeHtml(s.category)}', '${escapeHtml(s.price || '')}', '${escapeHtml(s.duration || '')}', '${escapeHtml(s.short_desc || s.shortDesc || '')}', '${escapeHtml(s.name_hi || '')}', '${escapeHtml(s.name_hinglish || '')}')" class="p-1.5 text-slate-400 hover:text-indigo-600 rounded"><i class="fa-solid fa-pen"></i></button>
            <button onclick="deleteService('${s.id}')" class="p-1.5 text-slate-400 hover:text-rose-600 rounded"><i class="fa-solid fa-trash"></i></button>
          </div>
        </div>
      </div>
    `).join('');
  } catch (err) {
    container.innerHTML = `<div class="col-span-3 p-4 bg-rose-50 text-rose-600 text-xs">${err.message}</div>`;
  }
}

function openAddServiceModal() {
  const title = document.getElementById('serviceModalTitle');
  if (title) title.textContent = 'Add New Service';
  const submitBtn = document.getElementById('btnServiceSubmit');
  if (submitBtn) submitBtn.textContent = 'Save Service';
  document.getElementById('modalServiceId').value = '';
  document.getElementById('modalServiceName').value = '';
  document.getElementById('modalServiceCategory').value = 'software';
  document.getElementById('modalServicePrice').value = '';
  document.getElementById('modalServiceDuration').value = '';
  document.getElementById('modalServiceDesc').value = '';
  document.getElementById('modalServiceNameHi').value = '';
  document.getElementById('modalServiceNameHinglish').value = '';
  openModal('serviceModal');
}

function openEditServiceModal(id, name, cat, price, duration, desc, nameHi, nameHinglish) {
  const title = document.getElementById('serviceModalTitle');
  if (title) title.textContent = id ? 'Edit Service' : 'Add New Service';
  const submitBtn = document.getElementById('btnServiceSubmit');
  if (submitBtn) submitBtn.textContent = id ? 'Update Service' : 'Save Service';
  document.getElementById('modalServiceId').value = id || '';
  document.getElementById('modalServiceName').value = name || '';
  document.getElementById('modalServiceCategory').value = cat || 'software';
  document.getElementById('modalServicePrice').value = price || '';
  document.getElementById('modalServiceDuration').value = duration || '';
  document.getElementById('modalServiceDesc').value = desc || '';
  document.getElementById('modalServiceNameHi').value = nameHi || '';
  document.getElementById('modalServiceNameHinglish').value = nameHinglish || '';
  openModal('serviceModal');
}

async function handleServiceSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('modalServiceId').value;
  const payload = {
    name: document.getElementById('modalServiceName').value,
    category: document.getElementById('modalServiceCategory').value,
    price: document.getElementById('modalServicePrice').value,
    duration: document.getElementById('modalServiceDuration').value,
    shortDesc: document.getElementById('modalServiceDesc').value,
    nameHi: document.getElementById('modalServiceNameHi').value,
    nameHinglish: document.getElementById('modalServiceNameHinglish').value
  };

  try {
    if (id) {
      await AdminAuth.fetch(`/api/services/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
      showToast('Service updated successfully');
    } else {
      await AdminAuth.fetch('/api/services', { method: 'POST', body: JSON.stringify(payload) });
      showToast('New service added');
    }
    closeModal('serviceModal');
    loadServices();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function deleteService(id) {
  if (!confirm('Are you sure you want to delete this service?')) return;
  try {
    const res = await AdminAuth.fetch(`/api/services/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      showToast('Service deleted');
      loadServices();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// -------------------------------------------------------------
// 13. SUPPORT AGENTS MANAGEMENT (Section 12)
// -------------------------------------------------------------
async function loadAgents() {
  const container = document.getElementById('agentsTableContainer');
  if (!container) return;
  container.innerHTML = '<div class="p-6 text-center text-slate-400 text-xs"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Loading support agents...</div>';

  try {
    const res = await AdminAuth.fetch('/api/agents');
    const data = await res.json();
    if (!data.success) throw new Error(data.error);

    const agents = data.agents || [];
    container.innerHTML = `
      <div class="overflow-x-auto">
        <table class="w-full text-left">
          <thead class="bg-slate-50 border-b text-[11px] font-bold uppercase text-slate-500">
            <tr>
              <th class="p-4">Agent</th>
              <th class="p-4">Status</th>
              <th class="p-4">Working Hours</th>
              <th class="p-4">Capacity</th>
              <th class="p-4">Skills</th>
              <th class="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${agents.map(a => `
              <tr class="hover:bg-slate-50 transition border-b border-slate-100 text-xs">
                <td class="p-4 font-semibold text-slate-800">${escapeHtml(a.name)}<div class="text-[11px] text-slate-400 font-mono">${a.email || a.phone || ''}</div></td>
                <td class="p-4"><span class="px-2 py-0.5 rounded text-[11px] font-semibold ${a.is_online ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}">${a.is_online ? 'Online' : 'Offline'}</span></td>
                <td class="p-4 text-slate-600">${escapeHtml(a.working_hours || '09:30 AM - 06:30 PM')}</td>
                <td class="p-4"><span class="font-bold text-slate-700">${a.active_chats_count || 0}</span> / ${a.max_active_chats || 10} chats</td>
                <td class="p-4 text-slate-500 max-w-xs truncate">${escapeHtml(a.skills || 'General Support')}</td>
                <td class="p-4 text-right space-x-1">
                  <button onclick="openEditAgentModal('${a.id}')" title="Edit Agent" class="p-1.5 text-slate-400 hover:text-indigo-600 rounded"><i class="fa-solid fa-pen"></i></button>
                  <button onclick="toggleAgentOnline('${a.id}', ${!a.is_online})" class="px-2.5 py-1 ${a.is_online ? 'bg-slate-100 text-slate-600' : 'bg-emerald-100 text-emerald-700'} rounded text-xs font-semibold">${a.is_online ? 'Set Offline' : 'Set Online'}</button>
                  <button onclick="deleteAgent('${a.id}')" title="Delete Agent" class="p-1.5 text-slate-400 hover:text-rose-600 rounded"><i class="fa-solid fa-trash"></i></button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  } catch (err) {
    container.innerHTML = `<div class="p-4 bg-rose-50 text-rose-600 text-xs">${err.message}</div>`;
  }
}

function openAddAgentModal() {
  document.getElementById('modalAgentId').value = '';
  document.getElementById('agentModalTitle').textContent = 'Add Support Agent';
  document.getElementById('btnAgentSubmit').textContent = 'Save Agent';
  document.getElementById('modalAgentName').value = '';
  document.getElementById('modalAgentEmail').value = '';
  document.getElementById('modalAgentPhone').value = '';
  document.getElementById('modalAgentHours').value = '09:30 AM - 06:30 PM';
  document.getElementById('modalAgentMaxChats').value = '10';
  document.getElementById('modalAgentSkills').value = '';
  openModal('agentModal');
}

async function openEditAgentModal(id) {
  try {
    const res = await AdminAuth.fetch('/api/agents');
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Failed to fetch agents');
    const agent = (data.agents || []).find(a => a.id === id);
    if (!agent) throw new Error('Agent not found');

    document.getElementById('modalAgentId').value = agent.id;
    document.getElementById('agentModalTitle').textContent = `Edit Agent: ${agent.name}`;
    document.getElementById('btnAgentSubmit').textContent = 'Save Changes';
    document.getElementById('modalAgentName').value = agent.name || '';
    document.getElementById('modalAgentEmail').value = agent.email || '';
    document.getElementById('modalAgentPhone').value = agent.phone || '';
    document.getElementById('modalAgentHours').value = agent.working_hours || '09:30 AM - 06:30 PM';
    document.getElementById('modalAgentMaxChats').value = agent.max_active_chats || 10;
    document.getElementById('modalAgentSkills').value = agent.skills || '';
    openModal('agentModal');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function toggleAgentOnline(id, isOnline) {
  try {
    const res = await AdminAuth.fetch(`/api/agents/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ isOnline })
    });
    const data = await res.json();
    if (data.success) {
      showToast(isOnline ? 'Agent marked Online' : 'Agent marked Offline');
      loadAgents();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleAgentSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('modalAgentId').value;
  const payload = {
    name: document.getElementById('modalAgentName').value,
    email: document.getElementById('modalAgentEmail').value,
    phone: document.getElementById('modalAgentPhone').value,
    workingHours: document.getElementById('modalAgentHours').value,
    maxActiveChats: parseInt(document.getElementById('modalAgentMaxChats').value, 10),
    skills: document.getElementById('modalAgentSkills').value
  };

  try {
    if (id) {
      const res = await AdminAuth.fetch(`/api/agents/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to update agent');
      showToast('Support agent updated successfully');
    } else {
      const res = await AdminAuth.fetch('/api/agents', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to add agent');
      showToast('Support agent added successfully');
    }
    closeModal('agentModal');
    loadAgents();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function deleteAgent(id) {
  if (!confirm('Are you sure you want to remove this agent?')) return;
  try {
    const res = await AdminAuth.fetch(`/api/agents/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      showToast('Agent removed');
      loadAgents();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// -------------------------------------------------------------
// 14. BROADCAST CAMPAIGNS (Section 16)
// -------------------------------------------------------------
async function loadBroadcasts() {
  const container = document.getElementById('broadcastsTableContainer');
  if (!container) return;
  container.innerHTML = '<div class="p-6 text-center text-slate-400 text-xs"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Loading broadcast campaigns...</div>';

  try {
    const res = await AdminAuth.fetch('/api/broadcasts');
    const data = await res.json();
    if (!data.success) throw new Error(data.error);

    const list = data.broadcasts || [];
    container.innerHTML = `
      <div class="overflow-x-auto">
        <table class="w-full text-left">
          <thead class="bg-slate-50 border-b text-[11px] font-bold uppercase text-slate-500">
            <tr>
              <th class="p-4">Campaign</th>
              <th class="p-4">Audience</th>
              <th class="p-4">Status</th>
              <th class="p-4">Progress (Delivered / Read)</th>
              <th class="p-4">Date</th>
              <th class="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${list.length === 0 ? `
              <tr>
                <td colspan="6" class="p-8 text-center text-slate-400">No broadcast campaigns found. Create your first campaign above.</td>
              </tr>
            ` : list.map(b => `
              <tr class="hover:bg-slate-50 transition border-b border-slate-100 text-xs">
                <td class="p-4 font-semibold text-slate-800">
                  ${escapeHtml(b.campaign_name || b.campaignName || '')}
                  <div class="text-[11px] text-slate-400 line-clamp-1">${escapeHtml(b.message_text || b.messageText || '')}</div>
                </td>
                <td class="p-4"><span class="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-700 capitalize">${escapeHtml(b.target_audience || b.targetAudience || 'all')}</span></td>
                <td class="p-4"><span class="px-2 py-0.5 rounded text-[11px] font-semibold ${b.status === 'completed' ? 'bg-emerald-100 text-emerald-700' : (b.status === 'running' ? 'bg-blue-100 text-blue-700 animate-pulse' : (b.status === 'cancelled' ? 'bg-slate-200 text-slate-600' : 'bg-amber-100 text-amber-700'))} capitalize">${escapeHtml(b.status || 'draft')}</span></td>
                <td class="p-4">
                  <div class="font-bold text-slate-700">${b.delivered_count || 0} / ${b.total_recipients || 0}</div>
                  <div class="text-[10px] text-slate-400">${b.read_count || 0} read &bull; ${b.failed_count || 0} failed</div>
                </td>
                <td class="p-4 text-slate-400">${b.created_at ? b.created_at.slice(0, 10) : '—'}</td>
                <td class="p-4 text-right space-x-1 whitespace-nowrap">
                  ${b.status === 'draft' ? `<button onclick="startBroadcast('${b.id}')" class="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-semibold">Start</button>` : ''}
                  ${b.status === 'running' ? `<button onclick="pauseBroadcast('${b.id}')" class="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-white rounded text-xs font-semibold">Pause</button>` : ''}
                  ${b.status !== 'completed' && b.status !== 'cancelled' ? `<button onclick="cancelBroadcast('${b.id}')" class="px-2.5 py-1 bg-slate-100 hover:bg-rose-100 text-rose-600 rounded text-xs font-semibold">Cancel</button>` : ''}
                  <button onclick="openEditBroadcastModal('${b.id}')" class="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded text-xs font-semibold inline-flex items-center gap-1" title="Edit Campaign"><i class="fa-solid fa-pen-to-square"></i> Edit</button>
                  <button onclick="deleteBroadcast('${b.id}')" class="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded text-xs font-semibold inline-flex items-center gap-1" title="Delete Campaign"><i class="fa-solid fa-trash"></i></button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  } catch (err) {
    container.innerHTML = `<div class="p-4 bg-rose-50 text-rose-600 text-xs">${err.message}</div>`;
  }
}

function openNewBroadcastModal() {
  const modalId = document.getElementById('modalBroadcastId');
  if (modalId) modalId.value = '';
  const title = document.getElementById('broadcastModalTitle');
  if (title) title.innerText = 'New WhatsApp Broadcast Campaign';
  const name = document.getElementById('modalBroadcastName');
  if (name) name.value = '';
  const aud = document.getElementById('modalBroadcastAudience');
  if (aud) aud.value = 'all';
  const txt = document.getElementById('modalBroadcastText');
  if (txt) txt.value = '';
  const url = document.getElementById('modalBroadcastMediaUrl');
  if (url) url.value = '';
  const submitBtn = document.getElementById('btnBroadcastSubmit');
  if (submitBtn) submitBtn.innerText = 'Create Campaign';
  openModal('broadcastModal');
}

async function openEditBroadcastModal(id) {
  try {
    const res = await AdminAuth.fetch(`/api/broadcasts/${id}`);
    const data = await res.json();
    if (!data.success || !data.broadcast) throw new Error(data.error || 'Failed to load campaign');
    const b = data.broadcast;

    const modalId = document.getElementById('modalBroadcastId');
    if (modalId) modalId.value = b.id;
    const title = document.getElementById('broadcastModalTitle');
    if (title) title.innerText = 'Edit WhatsApp Broadcast Campaign';
    const name = document.getElementById('modalBroadcastName');
    if (name) name.value = b.campaign_name || b.campaignName || '';
    const aud = document.getElementById('modalBroadcastAudience');
    if (aud) aud.value = b.target_audience || b.targetAudience || 'all';
    const txt = document.getElementById('modalBroadcastText');
    if (txt) txt.value = b.message_text || b.messageText || '';
    const url = document.getElementById('modalBroadcastMediaUrl');
    if (url) url.value = b.media_url || b.mediaUrl || '';
    const submitBtn = document.getElementById('btnBroadcastSubmit');
    if (submitBtn) submitBtn.innerText = 'Update Campaign';

    openModal('broadcastModal');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleBroadcastSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('modalBroadcastId') ? document.getElementById('modalBroadcastId').value : '';
  const payload = {
    campaignName: document.getElementById('modalBroadcastName').value,
    targetAudience: document.getElementById('modalBroadcastAudience').value,
    messageText: document.getElementById('modalBroadcastText').value,
    mediaUrl: document.getElementById('modalBroadcastMediaUrl').value
  };

  try {
    if (id) {
      const res = await AdminAuth.fetch(`/api/broadcasts/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to update broadcast campaign');
      showToast('Broadcast campaign updated successfully');
    } else {
      const res = await AdminAuth.fetch('/api/broadcasts', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to create broadcast campaign');
      showToast('Broadcast campaign created successfully');
    }
    closeModal('broadcastModal');
    loadBroadcasts();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function deleteBroadcast(id) {
  if (!confirm('Are you sure you want to delete this broadcast campaign?')) return;
  try {
    const res = await AdminAuth.fetch(`/api/broadcasts/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Failed to delete campaign');
    showToast('Broadcast campaign deleted');
    loadBroadcasts();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function startBroadcast(id) {
  try {
    const res = await AdminAuth.fetch(`/api/broadcasts/${id}/start`, { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      showToast('Broadcast campaign started with rate limiting!');
      loadBroadcasts();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function pauseBroadcast(id) {
  try {
    const res = await AdminAuth.fetch(`/api/broadcasts/${id}/pause`, { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      showToast('Broadcast campaign paused');
      loadBroadcasts();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function cancelBroadcast(id) {
  try {
    const res = await AdminAuth.fetch(`/api/broadcasts/${id}/cancel`, { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      showToast('Broadcast campaign cancelled');
      loadBroadcasts();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// -------------------------------------------------------------
// 15. MEDIA LIBRARY (Section 15)
// -------------------------------------------------------------
async function loadMedia() {
  const container = document.getElementById('mediaGridContainer');
  if (!container) return;
  container.innerHTML = '<div class="col-span-6 p-8 text-center text-slate-400 text-xs"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Loading media files...</div>';

  try {
    const res = await AdminAuth.fetch('/api/media');
    const data = await res.json();
    if (!data.success) throw new Error(data.error);

    const mediaList = data.media || [];
    container.innerHTML = mediaList.map(m => {
      const isImg = m.category === 'image' || (m.mime_type && m.mime_type.startsWith('image/'));
      const icon = m.category === 'document' ? 'fa-file-pdf text-rose-500' : (m.category === 'video' ? 'fa-film text-blue-500' : (m.category === 'audio' ? 'fa-file-audio text-amber-500' : 'fa-file text-slate-500'));
      const sizeKb = Math.round((m.file_size || 0) / 1024);

      return `
        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex flex-col justify-between group hover:shadow-md transition">
          <div>
            <div class="h-28 rounded-xl bg-slate-50 flex items-center justify-center overflow-hidden mb-3 border">
              ${isImg ? `<img src="${m.url}" alt="" class="h-full w-full object-cover">` : `<i class="fa-solid ${icon} text-3xl"></i>`}
            </div>
            <h4 class="font-bold text-slate-800 text-xs truncate" title="${escapeHtml(m.original_name || m.filename)}">${escapeHtml(m.original_name || m.filename)}</h4>
            <div class="text-[10px] text-slate-400 mt-0.5">${(m.category || 'FILE').toUpperCase()} &bull; ${sizeKb} KB</div>
          </div>
          <div class="pt-3 border-t mt-3 flex items-center justify-between">
            <button onclick="navigator.clipboard.writeText('${m.url}'); showToast('URL copied to clipboard!');" title="Copy URL" class="p-1.5 text-slate-400 hover:text-indigo-600 rounded"><i class="fa-regular fa-copy"></i></button>
            <button onclick="deleteMedia('${m.id}')" title="Delete" class="p-1.5 text-slate-400 hover:text-rose-600 rounded"><i class="fa-solid fa-trash"></i></button>
          </div>
        </div>
      `;
    }).join('');
  } catch (err) {
    container.innerHTML = `<div class="col-span-6 p-4 bg-rose-50 text-rose-600 text-xs">${err.message}</div>`;
  }
}

async function handleMediaUploadSubmit(e) {
  e.preventDefault();
  const fileInput = document.getElementById('modalMediaFileInput');
  const cat = document.getElementById('modalMediaCategory').value;
  if (!fileInput.files || fileInput.files.length === 0) return;

  const file = fileInput.files[0];
  const formData = new FormData();
  formData.append('file', file);
  formData.append('category', cat);

  const btn = document.getElementById('btnMediaUploadSubmit');
  btn.disabled = true;
  btn.textContent = 'Uploading...';

  try {
    const token = AdminAuth.getToken();
    const res = await fetch('/api/media/upload', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` },
      body: formData
    });
    const data = await res.json();
    if (data.success) {
      showToast('Media uploaded successfully!');
      closeModal('mediaUploadModal');
      loadMedia();
    } else {
      showToast(data.error || 'Upload failed', 'error');
    }
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Upload File';
  }
}

async function deleteMedia(id) {
  if (!confirm('Are you sure you want to delete this media file?')) return;
  try {
    const res = await AdminAuth.fetch(`/api/media/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      showToast('Media deleted');
      loadMedia();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// -------------------------------------------------------------
// 16. REVIEWS & FEEDBACK (Section 18)
// -------------------------------------------------------------
async function loadReviews() {
  const container = document.getElementById('reviewsContainer');
  if (!container) return;
  container.innerHTML = '<div class="p-6 text-center text-slate-400 text-xs"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Loading customer reviews...</div>';

  try {
    const res = await AdminAuth.fetch('/api/reviews');
    const data = await res.json();
    if (!data.success) throw new Error(data.error);

    const reviews = data.reviews || [];
    container.innerHTML = `
      <div class="overflow-x-auto">
        <table class="w-full text-left">
          <thead class="bg-slate-50 border-b text-[11px] font-bold uppercase text-slate-500">
            <tr>
              <th class="p-4">Customer</th>
              <th class="p-4">Rating</th>
              <th class="p-4">Service</th>
              <th class="p-4">Review & Response</th>
              <th class="p-4">Featured</th>
              <th class="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${reviews.map(r => {
              const stars = '★'.repeat(r.rating) + '☆'.repeat(5 - r.rating);
              return `
                <tr class="hover:bg-slate-50 transition border-b border-slate-100 text-xs">
                  <td class="p-4 font-semibold text-slate-800">${r.customer_name}<div class="text-[11px] text-slate-400 font-mono">${r.customer_phone}</div></td>
                  <td class="p-4 text-amber-500 text-sm font-bold">${stars}</td>
                  <td class="p-4 text-slate-600 font-medium">${r.service_name || 'General Service'}</td>
                  <td class="p-4 text-slate-700 max-w-sm">
                    <p class="italic">"${escapeHtml(r.comment)}"</p>
                    ${r.reply ? `<div class="mt-1.5 p-2 bg-indigo-50/70 border-l-2 border-indigo-500 rounded text-[11px] text-indigo-900 font-normal"><strong>Staff Reply:</strong> ${escapeHtml(r.reply)}</div>` : ''}
                  </td>
                  <td class="p-4">
                    <button onclick="toggleFeaturedReview('${r.id}')" class="p-1.5 rounded ${r.is_featured ? 'text-amber-500 bg-amber-50' : 'text-slate-300 hover:text-amber-400'}" title="Toggle Featured"><i class="fa-solid fa-star"></i></button>
                  </td>
                  <td class="p-4 text-right space-x-1">
                    <button onclick="openReviewReplyModal('${r.id}', '${escapeHtml(r.customer_name)}', '${escapeHtml(r.comment)}', '${escapeHtml(r.reply || '')}')" class="px-2.5 py-1 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 rounded text-xs font-semibold">${r.reply ? 'Edit Reply' : 'Reply'}</button>
                    <button onclick="deleteReview('${r.id}')" class="p-1.5 text-slate-400 hover:text-rose-600 rounded"><i class="fa-solid fa-trash"></i></button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  } catch (err) {
    container.innerHTML = `<div class="p-4 bg-rose-50 text-rose-600 text-xs">${err.message}</div>`;
  }
}

function openReviewReplyModal(id, author, comment, reply) {
  document.getElementById('modalReviewId').value = id;
  document.getElementById('modalReviewAuthor').textContent = author;
  document.getElementById('modalReviewComment').textContent = `"${comment}"`;
  document.getElementById('modalReviewReplyText').value = reply || '';
  openModal('reviewReplyModal');
}

async function handleReviewReplySubmit(e) {
  e.preventDefault();
  const id = document.getElementById('modalReviewId').value;
  const reply = document.getElementById('modalReviewReplyText').value;

  try {
    const res = await AdminAuth.fetch(`/api/reviews/${id}/reply`, {
      method: 'PUT',
      body: JSON.stringify({ reply })
    });
    const data = await res.json();
    if (data.success) {
      showToast('Official response published to review');
      closeModal('reviewReplyModal');
      loadReviews();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function toggleFeaturedReview(id) {
  try {
    const res = await AdminAuth.fetch(`/api/reviews/${id}/featured`, { method: 'PUT' });
    const data = await res.json();
    if (data.success) {
      showToast(data.review.is_featured ? 'Marked as Featured Review' : 'Removed from Featured');
      loadReviews();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function deleteReview(id) {
  if (!confirm('Are you sure you want to delete this review?')) return;
  try {
    const res = await AdminAuth.fetch(`/api/reviews/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      showToast('Review removed');
      loadReviews();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// -------------------------------------------------------------
// 17. ANALYTICS & REPORTS (Section 19)
// -------------------------------------------------------------
async function loadAnalytics() {
  try {
    const res = await AdminAuth.fetch('/api/analytics?range=30d');
    const data = await res.json();
    if (!data.success || !window.Chart) return;

    const bkCtx = document.getElementById('chartBookingsAnalytics');
    if (bkCtx && data.charts?.bookings) {
      if (charts.bookingsAnalytics) charts.bookingsAnalytics.destroy();
      const labels = data.charts.bookings.map(x => x.date || '');
      const totals = data.charts.bookings.map(x => x.total || 0);

      charts.bookingsAnalytics = new Chart(bkCtx, {
        type: 'bar',
        data: {
          labels,
          datasets: [{
            label: 'Bookings',
            data: totals,
            backgroundColor: '#10b981',
            borderRadius: 6
          }]
        },
        options: { responsive: true, maintainAspectRatio: false }
      });
    }

    const botVsHumanCtx = document.getElementById('chartBotVsHuman');
    if (botVsHumanCtx) {
      if (charts.botVsHuman) charts.botVsHuman.destroy();
      const botCount = data.summary?.totalMessages ? Math.round(data.summary.totalMessages * 0.78) : 480;
      const humanCount = data.summary?.totalMessages ? (data.summary.totalMessages - botCount) : 133;

      charts.botVsHuman = new Chart(botVsHumanCtx, {
        type: 'pie',
        data: {
          labels: ['Automated Bot Responses', 'Live Human Agent Chats'],
          datasets: [{
            data: [botCount, humanCount],
            backgroundColor: ['#6366f1', '#f59e0b']
          }]
        },
        options: { responsive: true, maintainAspectRatio: false }
      });
    }
  } catch (err) {
    console.error('Analytics load error:', err);
  }
}

// -------------------------------------------------------------
// 18. NOTIFICATIONS CENTER (Section 17)
// -------------------------------------------------------------
async function loadNotifications() {
  const container = document.getElementById('notifsContainer');
  if (!container) return;
  container.innerHTML = '<div class="p-6 text-center text-slate-400 text-xs"><i class="fa-solid fa-spinner fa-spin mr-1"></i> Loading notifications...</div>';

  try {
    const res = await AdminAuth.fetch('/api/notifications');
    const data = await res.json();
    if (!data.success) throw new Error(data.error);

    const notifs = data.notifications || [];
    container.innerHTML = notifs.map(n => {
      const icon = n.type === 'booking' ? 'fa-calendar-check text-emerald-500' : (n.type === 'conversation' ? 'fa-comments text-amber-500' : 'fa-bell text-indigo-500');
      const timeStr = n.created_at ? new Date(n.created_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : '';

      return `
        <div class="p-4 flex items-center justify-between hover:bg-slate-50 transition text-xs ${n.is_read ? 'opacity-60' : 'bg-indigo-50/20'}">
          <div class="flex items-center gap-3">
            <div class="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
              <i class="fa-solid ${icon}"></i>
            </div>
            <div>
              <div class="font-bold text-slate-800">${n.title}</div>
              <p class="text-slate-600 mt-0.5">${escapeHtml(n.message)}</p>
              <span class="text-[10px] text-slate-400">${timeStr}</span>
            </div>
          </div>
          ${!n.is_read ? `<button onclick="markNotifRead('${n.id}')" class="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded text-[11px] font-semibold">Mark Read</button>` : ''}
        </div>
      `;
    }).join('');

    const unread = notifs.filter(n => !n.is_read).length;
    const badge = document.getElementById('sidebarNotifCount');
    if (badge) badge.textContent = unread;
  } catch (err) {
    container.innerHTML = `<div class="p-4 bg-rose-50 text-rose-600 text-xs">${err.message}</div>`;
  }
}

async function markNotifRead(id) {
  try {
    await AdminAuth.fetch(`/api/notifications/${id}/read`, { method: 'PUT' });
    loadNotifications();
  } catch (e) {}
}

async function markAllNotifsRead() {
  try {
    await AdminAuth.fetch('/api/notifications/read-all', { method: 'PUT' });
    showToast('All notifications marked as read');
    loadNotifications();
  } catch (e) {}
}

// -------------------------------------------------------------
// 19. SETTINGS MANAGEMENT (Section 7, 21)
// -------------------------------------------------------------
async function loadSettings() {
  try {
    const res = await AdminAuth.fetch('/api/settings');
    const data = await res.json();
    if (!data.success) return;

    const c = data.company || {};
    if (document.getElementById('setBizName')) document.getElementById('setBizName').value = c.name || '';
    if (document.getElementById('setBizTagline')) document.getElementById('setBizTagline').value = c.tagline || '';
    if (document.getElementById('setBizCategory')) document.getElementById('setBizCategory').value = c.category || 'Software & Enterprise SMS Solutions';
    if (document.getElementById('setBizLogoUrl')) document.getElementById('setBizLogoUrl').value = c.logoUrl || '';
    if (document.getElementById('setBizPhone')) document.getElementById('setBizPhone').value = c.phone || '';
    if (document.getElementById('setBizAltPhone')) document.getElementById('setBizAltPhone').value = c.altPhone || '';
    if (document.getElementById('setBizWhatsapp')) document.getElementById('setBizWhatsapp').value = c.whatsapp || '';
    if (document.getElementById('setBizEmail')) document.getElementById('setBizEmail').value = c.email || '';
    if (document.getElementById('setBizSupportEmail')) document.getElementById('setBizSupportEmail').value = c.supportEmail || '';
    if (document.getElementById('setBizSalesEmail')) document.getElementById('setBizSalesEmail').value = c.salesEmail || '';
    if (document.getElementById('setBizWebsite')) document.getElementById('setBizWebsite').value = c.website || '';
    if (document.getElementById('setBizAddress')) document.getElementById('setBizAddress').value = c.address || '';
    if (document.getElementById('setBizCity')) document.getElementById('setBizCity').value = c.city || '';
    if (document.getElementById('setBizState')) document.getElementById('setBizState').value = c.state || '';
    if (document.getElementById('setBizPincode')) document.getElementById('setBizPincode').value = c.pincode || '';
    if (document.getElementById('setBizCountry')) document.getElementById('setBizCountry').value = c.country || 'India';
    if (document.getElementById('setBizMaps')) document.getElementById('setBizMaps').value = c.googleMapsUrl || '';
    if (document.getElementById('setBizGstin')) document.getElementById('setBizGstin').value = c.gstin || '';
    if (document.getElementById('setBizDescEn')) document.getElementById('setBizDescEn').value = c.descriptionEn || '';
    if (document.getElementById('setBizDescHi')) document.getElementById('setBizDescHi').value = c.descriptionHi || '';
    if (document.getElementById('setBizDescHinglish')) document.getElementById('setBizDescHinglish').value = c.descriptionHinglish || '';

    const bh = c.businessHours || {};
    if (document.getElementById('setBizHoursEn')) document.getElementById('setBizHoursEn').value = bh.en || '';
    if (document.getElementById('setBizHoursHi')) document.getElementById('setBizHoursHi').value = bh.hi || '';
    if (document.getElementById('setBizHoursHinglish')) document.getElementById('setBizHoursHinglish').value = bh.hinglish || '';

    if (document.getElementById('setBizFacebook')) document.getElementById('setBizFacebook').value = c.facebookUrl || '';
    if (document.getElementById('setBizInstagram')) document.getElementById('setBizInstagram').value = c.instagramUrl || '';
    if (document.getElementById('setBizLinkedin')) document.getElementById('setBizLinkedin').value = c.linkedinUrl || '';
    if (document.getElementById('setBizTwitter')) document.getElementById('setBizTwitter').value = c.twitterUrl || '';
    if (document.getElementById('setBizYoutube')) document.getElementById('setBizYoutube').value = c.youtubeUrl || '';

    const b = data.botConfig || {};
    const w = b.welcomeMessage || {};
    if (document.getElementById('setWelcomeEn')) document.getElementById('setWelcomeEn').value = w.en || '';
    if (document.getElementById('setWelcomeHi')) document.getElementById('setWelcomeHi').value = w.hi || '';
    if (document.getElementById('setWelcomeHinglish')) document.getElementById('setWelcomeHinglish').value = w.hinglish || '';

    const sys = data.systemSettings || {};
    if (document.getElementById('setBotActive')) document.getElementById('setBotActive').value = sys.bot_active !== undefined ? sys.bot_active : 'true';
    if (document.getElementById('setMaintenanceMode')) document.getElementById('setMaintenanceMode').value = sys.maintenance_mode !== undefined ? sys.maintenance_mode : 'false';
    if (document.getElementById('setHumanHandoff')) document.getElementById('setHumanHandoff').value = sys.human_handoff_enabled !== undefined ? sys.human_handoff_enabled : 'true';
    if (document.getElementById('setDefaultLang')) document.getElementById('setDefaultLang').value = sys.default_language || 'en';
    if (document.getElementById('setTimezone')) document.getElementById('setTimezone').value = sys.timezone || 'Asia/Kolkata';
    if (document.getElementById('setAutoReplyDelay')) document.getElementById('setAutoReplyDelay').value = sys.auto_reply_delay_ms || '500';
    if (document.getElementById('setFallbackMsg')) document.getElementById('setFallbackMsg').value = (b.fallbackMessage && b.fallbackMessage.en) || '';
  } catch (err) {
    console.error('Load settings error:', err);
  }
}

async function saveBusinessSettings(e) {
  e.preventDefault();
  const btn = document.getElementById('btnSaveBusinessSettings');
  if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-2"></i> Saving Profile...';

  const payload = {
    name: document.getElementById('setBizName').value,
    tagline: document.getElementById('setBizTagline').value,
    category: document.getElementById('setBizCategory').value,
    logoUrl: document.getElementById('setBizLogoUrl').value,
    phone: document.getElementById('setBizPhone').value,
    altPhone: document.getElementById('setBizAltPhone').value,
    whatsapp: document.getElementById('setBizWhatsapp').value,
    email: document.getElementById('setBizEmail').value,
    supportEmail: document.getElementById('setBizSupportEmail').value,
    salesEmail: document.getElementById('setBizSalesEmail').value,
    website: document.getElementById('setBizWebsite').value,
    address: document.getElementById('setBizAddress').value,
    city: document.getElementById('setBizCity').value,
    state: document.getElementById('setBizState').value,
    pincode: document.getElementById('setBizPincode').value,
    country: document.getElementById('setBizCountry').value,
    googleMapsUrl: document.getElementById('setBizMaps').value,
    gstin: document.getElementById('setBizGstin').value,
    descriptionEn: document.getElementById('setBizDescEn').value,
    descriptionHi: document.getElementById('setBizDescHi').value,
    descriptionHinglish: document.getElementById('setBizDescHinglish').value,
    businessHours: {
      en: document.getElementById('setBizHoursEn').value,
      hi: document.getElementById('setBizHoursHi').value,
      hinglish: document.getElementById('setBizHoursHinglish').value
    },
    facebookUrl: document.getElementById('setBizFacebook').value,
    instagramUrl: document.getElementById('setBizInstagram').value,
    linkedinUrl: document.getElementById('setBizLinkedin').value,
    twitterUrl: document.getElementById('setBizTwitter').value,
    youtubeUrl: document.getElementById('setBizYoutube').value
  };

  try {
    const res = await AdminAuth.fetch('/api/settings/business', {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.success) {
      showToast('Enterprise Business Profile updated live across WhatsApp bot!');
      const hTitle = document.getElementById('headerBusinessName');
      if (hTitle && payload.name) hTitle.textContent = payload.name;
    }
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    if (btn) btn.innerHTML = '<i class="fa-solid fa-floppy-disk mr-2"></i> Save & Update Enterprise Profile';
  }
}

async function saveBotWelcome(e) {
  e.preventDefault();
  const payload = {
    en: document.getElementById('setWelcomeEn').value,
    hi: document.getElementById('setWelcomeHi').value,
    hinglish: document.getElementById('setWelcomeHinglish').value
  };

  try {
    const res = await AdminAuth.fetch('/api/bot/welcome', {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.success) {
      showToast('Welcome messages updated live for WhatsApp chatbot!');
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function saveSystemSettings(e) {
  e.preventDefault();
  const payload = {
    bot_active: document.getElementById('setBotActive').value,
    maintenance_mode: document.getElementById('setMaintenanceMode').value,
    human_handoff_enabled: document.getElementById('setHumanHandoff').value,
    default_language: document.getElementById('setDefaultLang').value,
    timezone: document.getElementById('setTimezone').value,
    auto_reply_delay_ms: document.getElementById('setAutoReplyDelay').value
  };

  const fallbackMsg = document.getElementById('setFallbackMsg').value;

  try {
    await AdminAuth.fetch('/api/settings/system', {
      method: 'PUT',
      body: JSON.stringify(payload)
    });

    if (fallbackMsg) {
      await AdminAuth.fetch('/api/bot/fallback', {
        method: 'PUT',
        body: JSON.stringify({ en: fallbackMsg })
      });
    }

    showToast('System operating settings updated successfully!');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// -------------------------------------------------------------
// 20. CUSTOMER PROFILE & NOTES (Section 10)
// -------------------------------------------------------------
let currentProfileCustomerId = null;

async function openCustomerProfile(id) {
  currentProfileCustomerId = id;
  openModal('customerProfileModal');

  try {
    const res = await AdminAuth.fetch(`/api/customers/${id}`);
    const data = await res.json();
    if (!data.success) throw new Error(data.error);

    const c = data.customer;
    document.getElementById('profCustName').textContent = c.name || 'Customer';
    document.getElementById('profCustPhone').textContent = `+${c.phone}`;
    document.getElementById('profCustLang').textContent = (c.language || 'en').toUpperCase();
    document.getElementById('profCustStatus').textContent = c.status || 'Active';
    document.getElementById('profCustMessages').textContent = c.total_messages || 0;
    document.getElementById('profCustBookings').textContent = c.total_bookings || 0;
    document.getElementById('profCustTags').value = c.tags || '';
    document.getElementById('profCustNotes').value = c.notes || '';

    const list = document.getElementById('profCustMessagesList');
    if (data.messages && data.messages.length > 0) {
      list.innerHTML = data.messages.map(m => `
        <div class="p-2 rounded-lg ${m.direction === 'outbound' ? 'bg-indigo-50 text-indigo-900 ml-4' : 'bg-white text-slate-800 mr-4 border'} text-[11px]">
          <div class="font-semibold text-[10px] text-slate-400 mb-0.5">${(m.sender_type || '').toUpperCase()} &bull; ${(m.created_at || '').slice(11, 16)}</div>
          <div>${escapeHtml(m.text)}</div>
        </div>
      `).join('');
    } else {
      list.innerHTML = '<p class="text-slate-400 text-center py-4 text-xs">No recent messages recorded.</p>';
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function saveCustomerTags() {
  if (!currentProfileCustomerId) return;
  const tags = document.getElementById('profCustTags').value;
  try {
    const res = await AdminAuth.fetch(`/api/customers/${currentProfileCustomerId}/tags`, {
      method: 'PUT',
      body: JSON.stringify({ tags })
    });
    const data = await res.json();
    if (data.success) {
      showToast('Customer tags updated');
      loadCustomers();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function saveCustomerNotes() {
  if (!currentProfileCustomerId) return;
  const notes = document.getElementById('profCustNotes').value;
  try {
    const res = await AdminAuth.fetch(`/api/customers/${currentProfileCustomerId}/notes`, {
      method: 'PUT',
      body: JSON.stringify({ notes })
    });
    const data = await res.json();
    if (data.success) {
      showToast('Internal note saved');
      loadCustomers();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// -------------------------------------------------------------
// 21. MY ADMIN PROFILE MODAL & MANAGEMENT
// -------------------------------------------------------------
async function openAdminProfileModal() {
  openModal('adminProfileModal');

  try {
    const res = await AdminAuth.fetch('/api/auth/me');
    const data = await res.json();
    if (!data.success || !data.admin) return;

    const admin = data.admin;
    if (document.getElementById('myProfileFullName')) document.getElementById('myProfileFullName').value = admin.fullName || '';
    if (document.getElementById('myProfileEmail')) document.getElementById('myProfileEmail').value = admin.email || '';
    if (document.getElementById('myProfilePhone')) document.getElementById('myProfilePhone').value = admin.phone || '';
    if (document.getElementById('myProfileJobTitle')) document.getElementById('myProfileJobTitle').value = admin.jobTitle || '';
    if (document.getElementById('myProfileAvatarUrl')) document.getElementById('myProfileAvatarUrl').value = admin.avatarUrl || '';
    if (document.getElementById('myProfileBio')) document.getElementById('myProfileBio').value = admin.bio || '';

    if (document.getElementById('profileCardName')) document.getElementById('profileCardName').textContent = admin.fullName || admin.username;
    if (document.getElementById('profileCardUsername')) document.getElementById('profileCardUsername').textContent = `@${admin.username}`;
    if (document.getElementById('profileCardRole')) document.getElementById('profileCardRole').textContent = (admin.roleName || admin.role).toUpperCase();

    updateProfileAvatarPreview(admin.avatarUrl, admin.fullName || admin.username);

    // Reset password fields
    if (document.getElementById('myProfileCurrentPassword')) document.getElementById('myProfileCurrentPassword').value = '';
    if (document.getElementById('myProfileNewPassword')) document.getElementById('myProfileNewPassword').value = '';
    if (document.getElementById('myProfileConfirmPassword')) document.getElementById('myProfileConfirmPassword').value = '';
  } catch (err) {
    console.error('Failed to load admin profile:', err);
  }
}

function updateProfileAvatarPreview(url, fallbackName = '') {
  const container = document.getElementById('profileAvatarDisplay');
  if (!container) return;

  if (url && url.trim().startsWith('http')) {
    container.innerHTML = `<img src="${escapeHtml(url.trim())}" class="w-full h-full object-cover" onerror="this.onerror=null; this.parentElement.innerHTML='${escapeHtml((fallbackName || 'AD').slice(0, 2).toUpperCase())}'">`;
  } else {
    const name = fallbackName || (document.getElementById('myProfileFullName') ? document.getElementById('myProfileFullName').value : 'AD');
    container.textContent = (name || 'AD').slice(0, 2).toUpperCase();
  }
}

function toggleProfilePasswordFields() {
  const fields = document.getElementById('profilePwdFields');
  const icon = document.getElementById('togglePwdIcon');
  if (!fields) return;

  if (fields.classList.contains('hidden')) {
    fields.classList.remove('hidden');
    if (icon) icon.innerHTML = '<i class="fa-solid fa-chevron-up"></i>';
  } else {
    fields.classList.add('hidden');
    if (icon) icon.innerHTML = '<i class="fa-solid fa-chevron-down"></i>';
  }
}

async function handleMyProfileSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('btnSaveMyProfile');
  if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Saving Profile...';

  const fullName = document.getElementById('myProfileFullName').value.trim();
  const email = document.getElementById('myProfileEmail').value.trim();
  const phone = document.getElementById('myProfilePhone').value.trim();
  const jobTitle = document.getElementById('myProfileJobTitle').value.trim();
  const avatarUrl = document.getElementById('myProfileAvatarUrl').value.trim();
  const bio = document.getElementById('myProfileBio').value.trim();

  const currentPassword = document.getElementById('myProfileCurrentPassword') ? document.getElementById('myProfileCurrentPassword').value : '';
  const newPassword = document.getElementById('myProfileNewPassword') ? document.getElementById('myProfileNewPassword').value : '';
  const confirmPassword = document.getElementById('myProfileConfirmPassword') ? document.getElementById('myProfileConfirmPassword').value : '';

  if (newPassword) {
    if (newPassword !== confirmPassword) {
      showToast('New passwords do not match.', 'error');
      if (btn) btn.innerHTML = '<i class="fa-solid fa-check mr-1.5"></i> Save My Profile';
      return;
    }
    if (!currentPassword) {
      showToast('Current password is required to set a new password.', 'error');
      if (btn) btn.innerHTML = '<i class="fa-solid fa-check mr-1.5"></i> Save My Profile';
      return;
    }
  }

  const payload = {
    fullName,
    email,
    phone,
    jobTitle,
    avatarUrl,
    bio
  };

  if (newPassword) {
    payload.currentPassword = currentPassword;
    payload.newPassword = newPassword;
  }

  try {
    const res = await AdminAuth.fetch('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Failed to update profile');

    showToast('Your profile has been updated successfully!');

    // Update localStorage admin user session
    const currentAdmin = AdminAuth.getAdmin() || {};
    currentAdmin.fullName = fullName;
    currentAdmin.email = email;
    currentAdmin.phone = phone;
    currentAdmin.jobTitle = jobTitle;
    currentAdmin.avatarUrl = avatarUrl;
    localStorage.setItem(AdminAuth.adminKey, JSON.stringify(currentAdmin));

    // Update top bar live
    const topName = document.getElementById('topAdminName');
    if (topName) topName.textContent = fullName;
    const topAvatar = document.getElementById('topAdminAvatar');
    if (topAvatar) {
      if (avatarUrl && avatarUrl.startsWith('http')) {
        topAvatar.innerHTML = `<img src="${escapeHtml(avatarUrl)}" class="w-full h-full object-cover rounded-full">`;
      } else {
        topAvatar.textContent = fullName.slice(0, 2).toUpperCase();
      }
    }

    closeModal('adminProfileModal');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    if (btn) btn.innerHTML = '<i class="fa-solid fa-check mr-1.5"></i> Save My Profile';
  }
}

window.openAdminProfileModal = openAdminProfileModal;
window.updateProfileAvatarPreview = updateProfileAvatarPreview;
window.toggleProfilePasswordFields = toggleProfilePasswordFields;
window.handleMyProfileSubmit = handleMyProfileSubmit;

// Initialize on DOM ready
document.addEventListener('DOMContentLoaded', () => {
  AdminAuth.initUI();
  if (AdminAuth.isAuthenticated()) {
    loadDashboardMetrics();
  }
});
