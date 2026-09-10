/**
 * Infotech Software SMS - Admin Dashboard Controller
 */

let currentTab = 'dashboard';
let allLeads = [];
let currentLeadFilter = 'all';
let currentTicketFilter = 'all';
let socket = null;

// Initialize on DOM ready
document.addEventListener('DOMContentLoaded', () => {
  initSocket();
  initNavigation();
  loadDashboardData();
  loadConfig();
  updateWebhookDisplay();
});

let pollingInterval = null;

function startPollingFallback() {
  if (pollingInterval) return;
  pollingInterval = setInterval(() => {
    if (document.visibilityState === 'visible') {
      if (currentTab === 'dashboard') {
        loadDashboardData();
      } else if (currentTab === 'leads') {
        loadLeads();
      } else if (currentTab === 'tickets') {
        loadTickets();
      }
    }
  }, 10000);
}

function stopPollingFallback() {
  if (pollingInterval) {
    clearInterval(pollingInterval);
    pollingInterval = null;
  }
}

function initSocket() {
  try {
    if (typeof io !== 'function') {
      console.log('Socket.io client not available; running in polling mode');
      startPollingFallback();
      return;
    }

    socket = io({
      reconnectionAttempts: 5,
      timeout: 5000,
      transports: ['websocket', 'polling']
    });

    socket.on('connect', () => {
      console.log('Connected to real-time server');
      stopPollingFallback();
    });

    socket.on('connect_error', () => {
      // In serverless environments like Vercel, socket may not connect; fall back to polling
      startPollingFallback();
    });

    socket.on('disconnect', () => {
      startPollingFallback();
    });

    socket.on('metrics_updated', (metrics) => {
      updateMetricsUI(metrics);
    });

    socket.on('new_lead', (lead) => {
      showToast(`🌟 New Lead Captured: ${lead.name} (${lead.serviceRequired})`, 'success');
      loadLeads();
      loadDashboardData();
    });

    socket.on('new_ticket', (ticket) => {
      showToast(`🎫 New Support Ticket Opened: #${ticket.ticketNumber}`, 'warning');
      loadTickets();
      loadDashboardData();
    });

    socket.on('human_handover_requested', (data) => {
      showToast(`👨‍💼 Human Agent Handover Requested by ${data.phone}`, 'urgent');
      updateHandoverBadge(1);
      loadDashboardData();
    });
  } catch (err) {
    console.error('Socket init error:', err);
    startPollingFallback();
  }
}

// Tab Navigation
function initNavigation() {
  const hash = window.location.hash.replace('#', '');

  if (hash) {
    switchTab(hash);
  } else {
    switchTab('dashboard');
  }

  window.addEventListener('hashchange', () => {
    const newHash = window.location.hash.replace('#', '');
    if (newHash) switchTab(newHash, false);
  });
}

function switchTab(tabId, updateHash = true) {
  currentTab = tabId;
  if (updateHash) window.location.hash = tabId;

  // Toggle active tab buttons in sidebar
  document.querySelectorAll('.nav-btn').forEach(btn => {
    if (btn.dataset.tab === tabId) {
      btn.classList.add('bg-slate-800', 'text-white');
      btn.classList.remove('text-slate-300');
    } else {
      btn.classList.remove('bg-slate-800', 'text-white');
      btn.classList.add('text-slate-300');
    }
  });

  // Show active tab content
  document.querySelectorAll('.tab-content').forEach(content => {
    content.classList.remove('active');
  });

  const target = document.getElementById(`tab-${tabId}`);
  if (target) target.classList.add('active');

  // Trigger data loads per tab
  if (tabId === 'dashboard') loadDashboardData();
  else if (tabId === 'leads') loadLeads();
  else if (tabId === 'tickets') loadTickets();
  else if (tabId === 'livechat') loadLiveChatTab();
  else if (tabId === 'services') loadServices();
  else if (tabId === 'pricing') loadPricing();
  else if (tabId === 'faqs') loadFaqs();
  else if (tabId === 'settings') loadConfig();
  else if (tabId === 'simulator') {
    if (typeof initSimulatorChat === 'function') initSimulatorChat();
  }
}

// ----------------------------------------------------
// DASHBOARD METRICS & RECENT ACTIVITY
// ----------------------------------------------------
async function loadDashboardData() {
  try {
    const res = await fetch('/api/admin/metrics');
    const data = await res.json();
    if (data.success) {
      updateMetricsUI(data.metrics);
    }

    // Load recent leads for table preview
    const leadsRes = await fetch('/api/admin/leads');
    const leadsData = await leadsRes.json();
    if (leadsData.success) {
      allLeads = leadsData.leads;
      renderDashboardRecentLeads(allLeads.slice(0, 5));
    }
  } catch (err) {
    console.error('Error loading dashboard data:', err);
  }
}

function updateMetricsUI(metrics) {
  if (!metrics) return;
  document.getElementById('metricTotalCustomers').innerText = metrics.totalCustomers || 0;
  document.getElementById('metricNewEnquiries').innerText = metrics.newEnquiries || 0;
  document.getElementById('metricTodayLeads').innerText = metrics.todayLeads || 0;
  document.getElementById('metricPendingTickets').innerText = metrics.pendingSupportRequests || 0;
  document.getElementById('metricHumanHandovers').innerText = metrics.humanHandovers || 0;

  document.getElementById('sidebarLeadsCount').innerText = metrics.totalLeads || 0;
  document.getElementById('sidebarTicketsCount').innerText = metrics.pendingSupportRequests || 0;
  document.getElementById('sidebarChatsCount').innerText = metrics.totalCustomers || 0;

  updateHandoverBadge(metrics.humanHandovers || 0);
}

function updateHandoverBadge(count) {
  const badge = document.getElementById('handoverAlertBadge');
  const countSpan = document.getElementById('handoverAlertCount');
  if (count > 0) {
    badge.classList.remove('hidden');
    countSpan.innerText = `${count} Takeover Request${count > 1 ? 's' : ''}`;
  } else {
    badge.classList.add('hidden');
  }
}

function renderDashboardRecentLeads(leads) {
  const tbody = document.getElementById('dashboardRecentLeadsTable');
  if (!tbody) return;

  if (leads.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="p-4 text-center text-slate-400">No leads recorded yet.</td></tr>`;
    return;
  }

  tbody.innerHTML = leads.map(l => `
    <tr class="hover:bg-slate-50 transition">
      <td class="py-3 px-3 font-semibold text-indigo-600 text-xs">${l.id}</td>
      <td class="py-3 px-3">
        <div class="font-medium text-slate-800 text-xs">${escapeHtml(l.name)}</div>
        <div class="text-[11px] text-slate-400">${escapeHtml(l.mobile)}</div>
      </td>
      <td class="py-3 px-3 text-xs text-slate-600">${escapeHtml(l.businessName || '—')}</td>
      <td class="py-3 px-3 text-xs font-medium text-slate-700">${escapeHtml(l.serviceRequired)}</td>
      <td class="py-3 px-3">
        <span class="px-2 py-0.5 text-[11px] font-semibold rounded-full ${getStatusBadgeClass(l.status)}">
          ${l.status}
        </span>
      </td>
      <td class="py-3 px-3 text-xs">
        <button onclick="editLead('${l.id}')" class="text-indigo-600 hover:text-indigo-800 font-medium">View / Edit</button>
      </td>
    </tr>
  `).join('');
}

// ----------------------------------------------------
// LEADS MANAGEMENT
// ----------------------------------------------------
async function loadLeads() {
  const query = document.getElementById('leadSearchInput')?.value || '';
  try {
    const res = await fetch(`/api/admin/leads?status=${currentLeadFilter}&q=${encodeURIComponent(query)}`);
    const data = await res.json();
    if (data.success) {
      allLeads = data.leads;
      renderLeadsTable(data.leads);
    }
  } catch (err) {
    console.error('Error loading leads:', err);
  }
}

function filterLeadsByStatus(status) {
  currentLeadFilter = status;
  document.querySelectorAll('.lead-filter-btn').forEach(b => {
    if (b.dataset.status === status) {
      b.className = 'lead-filter-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-600 border border-indigo-200';
    } else {
      b.className = 'lead-filter-btn px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100';
    }
  });
  loadLeads();
}

function renderLeadsTable(leads) {
  const tbody = document.getElementById('leadsTableBody');
  const empty = document.getElementById('leadsEmptyState');
  if (!tbody) return;

  if (leads.length === 0) {
    tbody.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }

  empty.classList.add('hidden');
  tbody.innerHTML = leads.map(l => `
    <tr class="hover:bg-slate-50 transition border-b border-slate-100">
      <td class="py-3 px-4 font-semibold text-indigo-600 text-xs">${l.id}</td>
      <td class="py-3 px-4">
        <div class="font-semibold text-slate-800 text-xs">${escapeHtml(l.name)}</div>
        <div class="text-[11px] text-slate-400">${escapeHtml(l.mobile)}</div>
      </td>
      <td class="py-3 px-4 text-xs text-slate-700">${escapeHtml(l.businessName || '—')}</td>
      <td class="py-3 px-4 text-xs">
        <a href="https://wa.me/${l.mobile.replace(/[^\d]/g, '')}" target="_blank" class="text-emerald-600 hover:text-emerald-800 flex items-center gap-1 font-medium">
          <i class="fa-brands fa-whatsapp"></i> ${escapeHtml(l.mobile)}
        </a>
      </td>
      <td class="py-3 px-4 text-xs font-medium text-slate-800">${escapeHtml(l.serviceRequired)}</td>
      <td class="py-3 px-4 text-xs text-slate-500 max-w-xs truncate" title="${escapeHtml(l.requirements || '')}">
        ${escapeHtml(l.requirements || '—')}
        ${l.budget ? `<span class="block text-[11px] text-indigo-600 font-medium">Budget: ${escapeHtml(l.budget)}</span>` : ''}
      </td>
      <td class="py-3 px-4 text-xs text-slate-400 whitespace-nowrap">${formatDate(l.createdAt)}</td>
      <td class="py-3 px-4">
        <select onchange="updateLeadStatusInline('${l.id}', this.value)" class="text-[11px] font-semibold rounded-full px-2.5 py-1 border border-transparent focus:ring-1 focus:ring-indigo-500 ${getStatusBadgeClass(l.status)}">
          <option value="New" ${l.status === 'New' ? 'selected' : ''}>New</option>
          <option value="Contacted" ${l.status === 'Contacted' ? 'selected' : ''}>Contacted</option>
          <option value="In Discussion" ${l.status === 'In Discussion' ? 'selected' : ''}>In Discussion</option>
          <option value="Converted" ${l.status === 'Converted' ? 'selected' : ''}>Converted</option>
          <option value="Lost" ${l.status === 'Lost' ? 'selected' : ''}>Lost</option>
        </select>
      </td>
      <td class="py-3 px-4 text-right space-x-2 text-xs">
        <button onclick="editLead('${l.id}')" class="text-indigo-600 hover:text-indigo-800 p-1"><i class="fa-solid fa-pen-to-square"></i></button>
        <button onclick="deleteLead('${l.id}')" class="text-rose-600 hover:text-rose-800 p-1"><i class="fa-solid fa-trash"></i></button>
      </td>
    </tr>
  `).join('');
}

async function updateLeadStatusInline(id, newStatus) {
  try {
    const res = await fetch(`/api/admin/leads/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus })
    });
    if (res.ok) {
      showToast(`Lead ${id} status updated to ${newStatus}`, 'success');
      loadDashboardData();
    }
  } catch (err) {
    console.error(err);
  }
}

function openAddLeadModal() {
  document.getElementById('leadModalTitle').innerText = 'Add New Customer Lead';
  document.getElementById('modalLeadId').value = '';
  document.getElementById('modalLeadName').value = '';
  document.getElementById('modalLeadMobile').value = '';
  document.getElementById('modalLeadBusiness').value = '';
  document.getElementById('modalLeadService').value = 'Software Solutions';
  document.getElementById('modalLeadRequirements').value = '';
  document.getElementById('modalLeadStatus').value = 'New';
  document.getElementById('modalLeadBudget').value = '';
  document.getElementById('modalLeadNotes').value = '';
  openModal('leadModal');
}

function editLead(id) {
  const lead = allLeads.find(l => l.id === id);
  if (!lead) return;

  document.getElementById('leadModalTitle').innerText = `Edit Lead: ${lead.id}`;
  document.getElementById('modalLeadId').value = lead.id;
  document.getElementById('modalLeadName').value = lead.name || '';
  document.getElementById('modalLeadMobile').value = lead.mobile || '';
  document.getElementById('modalLeadBusiness').value = lead.businessName || '';
  document.getElementById('modalLeadService').value = lead.serviceRequired || '';
  document.getElementById('modalLeadRequirements').value = lead.requirements || '';
  document.getElementById('modalLeadStatus').value = lead.status || 'New';
  document.getElementById('modalLeadBudget').value = lead.budget || '';
  document.getElementById('modalLeadNotes').value = lead.notes || '';
  openModal('leadModal');
}

async function handleLeadSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('modalLeadId').value;
  const payload = {
    name: document.getElementById('modalLeadName').value,
    mobile: document.getElementById('modalLeadMobile').value,
    businessName: document.getElementById('modalLeadBusiness').value,
    serviceRequired: document.getElementById('modalLeadService').value,
    requirements: document.getElementById('modalLeadRequirements').value,
    status: document.getElementById('modalLeadStatus').value,
    budget: document.getElementById('modalLeadBudget').value,
    notes: document.getElementById('modalLeadNotes').value
  };

  const url = id ? `/api/admin/leads/${id}` : '/api/admin/leads';
  const method = id ? 'PUT' : 'POST';

  try {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      closeModal('leadModal');
      showToast(id ? 'Lead updated successfully' : 'Lead created successfully', 'success');
      loadLeads();
      loadDashboardData();
    }
  } catch (err) {
    console.error(err);
  }
}

async function deleteLead(id) {
  if (!confirm(`Are you sure you want to delete Lead ${id}?`)) return;
  try {
    const res = await fetch(`/api/admin/leads/${id}`, { method: 'DELETE' });
    if (res.ok) {
      showToast('Lead deleted', 'info');
      loadLeads();
      loadDashboardData();
    }
  } catch (err) {
    console.error(err);
  }
}

function exportLeadsCsv() {
  window.location.href = '/api/admin/leads/export/csv';
}

// ----------------------------------------------------
// SUPPORT TICKETS
// ----------------------------------------------------
async function loadTickets() {
  try {
    const res = await fetch(`/api/admin/tickets?status=${currentTicketFilter}`);
    const data = await res.json();
    if (data.success) {
      renderTicketsTable(data.tickets);
    }
  } catch (err) {
    console.error('Error loading tickets:', err);
  }
}

function filterTicketsByStatus(status) {
  currentTicketFilter = status;
  document.querySelectorAll('.ticket-filter-btn').forEach(b => {
    if (b.dataset.status === status) {
      b.className = 'ticket-filter-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-600 border border-indigo-200';
    } else {
      b.className = 'ticket-filter-btn px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100';
    }
  });
  loadTickets();
}

function renderTicketsTable(tickets) {
  const tbody = document.getElementById('ticketsTableBody');
  const empty = document.getElementById('ticketsEmptyState');
  if (!tbody) return;

  if (tickets.length === 0) {
    tbody.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }

  empty.classList.add('hidden');
  tbody.innerHTML = tickets.map(t => `
    <tr class="hover:bg-slate-50 transition border-b border-slate-100">
      <td class="py-3 px-4 font-bold text-amber-600 text-xs">${t.ticketNumber}</td>
      <td class="py-3 px-4 font-medium text-slate-800 text-xs">${escapeHtml(t.customerName)}</td>
      <td class="py-3 px-4 text-xs font-mono text-slate-600">${escapeHtml(t.customerPhone)}</td>
      <td class="py-3 px-4 text-xs text-slate-700 font-medium">${escapeHtml(t.category)}</td>
      <td class="py-3 px-4 text-xs text-slate-600 max-w-sm">${escapeHtml(t.problemDescription)}</td>
      <td class="py-3 px-4 text-xs">
        <span class="px-2 py-0.5 rounded text-[11px] font-semibold ${t.priority === 'High' ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-700'}">
          ${t.priority}
        </span>
      </td>
      <td class="py-3 px-4">
        <select onchange="updateTicketStatus('${t.id}', this.value)" class="text-[11px] font-semibold rounded-full px-2.5 py-1 border border-transparent ${getTicketBadgeClass(t.status)}">
          <option value="Open" ${t.status === 'Open' ? 'selected' : ''}>Open</option>
          <option value="In Progress" ${t.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
          <option value="Resolved" ${t.status === 'Resolved' ? 'selected' : ''}>Resolved</option>
          <option value="Closed" ${t.status === 'Closed' ? 'selected' : ''}>Closed</option>
        </select>
      </td>
      <td class="py-3 px-4 text-xs text-slate-400 whitespace-nowrap">${formatDate(t.createdAt)}</td>
      <td class="py-3 px-4 text-right">
        <button onclick="deleteTicket('${t.id}')" class="text-rose-600 hover:text-rose-800 text-xs"><i class="fa-solid fa-trash"></i></button>
      </td>
    </tr>
  `).join('');
}

async function updateTicketStatus(id, newStatus) {
  try {
    const res = await fetch(`/api/admin/tickets/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus })
    });
    if (res.ok) {
      showToast(`Ticket #${id} updated to ${newStatus}`, 'success');
      loadDashboardData();
    }
  } catch (err) {
    console.error(err);
  }
}

async function deleteTicket(id) {
  if (!confirm(`Delete ticket ${id}?`)) return;
  try {
    await fetch(`/api/admin/tickets/${id}`, { method: 'DELETE' });
    showToast('Ticket deleted', 'info');
    loadTickets();
    loadDashboardData();
  } catch (err) {
    console.error(err);
  }
}

// ----------------------------------------------------
// SERVICES MANAGEMENT
// ----------------------------------------------------
async function loadServices() {
  try {
    const res = await fetch('/api/admin/services');
    const data = await res.json();
    if (data.success) {
      renderServicesGrid(data.services);
    }
  } catch (err) {
    console.error('Error loading services:', err);
  }
}

function renderServicesGrid(services) {
  const grid = document.getElementById('servicesGrid');
  if (!grid) return;

  grid.innerHTML = services.map(s => `
    <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between">
      <div>
        <div class="flex items-center justify-between mb-2">
          <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${s.category === 'sms' ? 'bg-teal-100 text-teal-800' : 'bg-blue-100 text-blue-800'}">
            ${s.category === 'sms' ? 'SMS Service' : 'Software Solution'}
          </span>
          <div class="space-x-1">
            <button onclick="editService('${s.id}')" class="text-slate-400 hover:text-indigo-600 text-xs p-1"><i class="fa-solid fa-pen"></i></button>
            <button onclick="deleteService('${s.id}')" class="text-slate-400 hover:text-rose-600 text-xs p-1"><i class="fa-solid fa-trash"></i></button>
          </div>
        </div>
        <h4 class="font-bold text-slate-800 text-base mb-1">${escapeHtml(s.name)}</h4>
        <p class="text-xs text-slate-500 mb-3">${escapeHtml(s.shortDesc)}</p>
        
        <div class="space-y-1">
          ${(s.features || []).map(f => `
            <div class="flex items-center gap-1.5 text-xs text-slate-600">
              <i class="fa-solid fa-check text-emerald-500 text-[10px]"></i>
              <span>${escapeHtml(f)}</span>
            </div>
          `).join('')}
        </div>
      </div>
      <div class="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
        <span>ID: ${s.id}</span>
        <span class="text-emerald-600 font-semibold">Active in Bot</span>
      </div>
    </div>
  `).join('');
}

function openAddServiceModal() {
  document.getElementById('serviceModalTitle').innerText = 'Add New Service';
  document.getElementById('modalServiceId').value = '';
  document.getElementById('modalServiceName').value = '';
  document.getElementById('modalServiceCategory').value = 'software';
  document.getElementById('modalServiceShortDesc').value = '';
  document.getElementById('modalServiceFeatures').value = '';
  openModal('serviceModal');
}

async function editService(id) {
  const res = await fetch('/api/admin/services');
  const data = await res.json();
  const s = data.services.find(item => item.id === id);
  if (!s) return;

  document.getElementById('serviceModalTitle').innerText = 'Edit Service';
  document.getElementById('modalServiceId').value = s.id;
  document.getElementById('modalServiceName').value = s.name;
  document.getElementById('modalServiceCategory').value = s.category;
  document.getElementById('modalServiceShortDesc').value = s.shortDesc;
  document.getElementById('modalServiceFeatures').value = (s.features || []).join('\n');
  openModal('serviceModal');
}

async function handleServiceSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('modalServiceId').value;
  const features = document.getElementById('modalServiceFeatures').value
    .split('\n')
    .map(f => f.trim())
    .filter(Boolean);

  const payload = {
    name: document.getElementById('modalServiceName').value,
    category: document.getElementById('modalServiceCategory').value,
    shortDesc: document.getElementById('modalServiceShortDesc').value,
    features
  };

  const url = id ? `/api/admin/services/${id}` : '/api/admin/services';
  const method = id ? 'PUT' : 'POST';

  try {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      closeModal('serviceModal');
      showToast('Service saved successfully', 'success');
      loadServices();
    }
  } catch (err) {
    console.error(err);
  }
}

async function deleteService(id) {
  if (!confirm(`Delete service ${id}?`)) return;
  await fetch(`/api/admin/services/${id}`, { method: 'DELETE' });
  showToast('Service deleted', 'info');
  loadServices();
}

// ----------------------------------------------------
// PRICING MANAGEMENT
// ----------------------------------------------------
async function loadPricing() {
  try {
    const res = await fetch('/api/admin/pricing');
    const data = await res.json();
    if (data.success) {
      renderPricingGrid(data.pricing);
    }
  } catch (err) {
    console.error('Error loading pricing:', err);
  }
}

function renderPricingGrid(pricing) {
  const grid = document.getElementById('pricingGrid');
  if (!grid) return;

  grid.innerHTML = pricing.map(p => `
    <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between">
      <div>
        <div class="flex items-center justify-between mb-2">
          <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${p.category === 'sms' ? 'bg-teal-100 text-teal-800' : 'bg-indigo-100 text-indigo-800'}">
            ${p.category === 'sms' ? 'SMS Plan' : 'Software License'}
          </span>
          <div class="space-x-1">
            <button onclick="editPricing('${p.id}')" class="text-slate-400 hover:text-indigo-600 text-xs p-1"><i class="fa-solid fa-pen"></i></button>
            <button onclick="deletePricing('${p.id}')" class="text-slate-400 hover:text-rose-600 text-xs p-1"><i class="fa-solid fa-trash"></i></button>
          </div>
        </div>
        <h4 class="font-bold text-slate-800 text-base mb-1">${escapeHtml(p.planName)}</h4>
        <div class="text-xl font-extrabold text-indigo-600 mb-1">${escapeHtml(p.pricePerUnit)}</div>
        <p class="text-xs text-slate-500 mb-3">Validity: ${escapeHtml(p.validity || 'Standard')}</p>

        <div class="space-y-1">
          ${(p.features || []).map(f => `
            <div class="flex items-center gap-1.5 text-xs text-slate-600">
              <i class="fa-solid fa-circle-check text-emerald-500 text-[11px]"></i>
              <span>${escapeHtml(f)}</span>
            </div>
          `).join('')}
        </div>
      </div>
      <div class="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-400 flex justify-between">
        <span>ID: ${p.id}</span>
        <span class="text-emerald-600 font-semibold">Strict AI Grounded</span>
      </div>
    </div>
  `).join('');
}

function openAddPricingModal() {
  document.getElementById('pricingModalTitle').innerText = 'Add Pricing Plan';
  document.getElementById('modalPricingId').value = '';
  document.getElementById('modalPricingPlanName').value = '';
  document.getElementById('modalPricingCategory').value = 'sms';
  document.getElementById('modalPricingPerUnit').value = '';
  document.getElementById('modalPricingValidity').value = '1 Year';
  document.getElementById('modalPricingFeatures').value = '';
  openModal('pricingModal');
}

async function editPricing(id) {
  const res = await fetch('/api/admin/pricing');
  const data = await res.json();
  const p = data.pricing.find(item => item.id === id);
  if (!p) return;

  document.getElementById('pricingModalTitle').innerText = 'Edit Pricing Plan';
  document.getElementById('modalPricingId').value = p.id;
  document.getElementById('modalPricingPlanName').value = p.planName;
  document.getElementById('modalPricingCategory').value = p.category;
  document.getElementById('modalPricingPerUnit').value = p.pricePerUnit;
  document.getElementById('modalPricingValidity').value = p.validity || '';
  document.getElementById('modalPricingFeatures').value = (p.features || []).join('\n');
  openModal('pricingModal');
}

async function handlePricingSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('modalPricingId').value;
  const features = document.getElementById('modalPricingFeatures').value
    .split('\n')
    .map(f => f.trim())
    .filter(Boolean);

  const payload = {
    planName: document.getElementById('modalPricingPlanName').value,
    category: document.getElementById('modalPricingCategory').value,
    pricePerUnit: document.getElementById('modalPricingPerUnit').value,
    validity: document.getElementById('modalPricingValidity').value,
    features
  };

  const url = id ? `/api/admin/pricing/${id}` : '/api/admin/pricing';
  const method = id ? 'PUT' : 'POST';

  try {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      closeModal('pricingModal');
      showToast('Pricing plan saved successfully', 'success');
      loadPricing();
    }
  } catch (err) {
    console.error(err);
  }
}

async function deletePricing(id) {
  if (!confirm(`Delete pricing plan ${id}?`)) return;
  await fetch(`/api/admin/pricing/${id}`, { method: 'DELETE' });
  showToast('Pricing plan deleted', 'info');
  loadPricing();
}

// ----------------------------------------------------
// FAQ MANAGEMENT
// ----------------------------------------------------
async function loadFaqs() {
  try {
    const res = await fetch('/api/admin/faqs');
    const data = await res.json();
    if (data.success) {
      renderFaqsList(data.faqs);
    }
  } catch (err) {
    console.error('Error loading FAQs:', err);
  }
}

function renderFaqsList(faqs) {
  const container = document.getElementById('faqsList');
  if (!container) return;

  container.innerHTML = faqs.map(f => `
    <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm space-y-2">
      <div class="flex items-start justify-between gap-4">
        <div>
          <span class="px-2 py-0.5 rounded text-[10px] font-bold uppercase ${f.category === 'sms' ? 'bg-teal-100 text-teal-800' : 'bg-blue-100 text-blue-800'}">
            ${f.category === 'sms' ? 'SMS FAQ' : 'Software FAQ'}
          </span>
          <h4 class="font-bold text-slate-800 text-sm mt-1">Q: ${escapeHtml(f.question)}</h4>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <button onclick="editFaq('${f.id}')" class="text-slate-400 hover:text-indigo-600 text-xs p-1"><i class="fa-solid fa-pen"></i></button>
          <button onclick="deleteFaq('${f.id}')" class="text-slate-400 hover:text-rose-600 text-xs p-1"><i class="fa-solid fa-trash"></i></button>
        </div>
      </div>
      <p class="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-100">
        <strong>Ans (EN):</strong> ${escapeHtml(f.answer)}
      </p>
      ${f.questionHi || f.answerHi ? `
        <p class="text-xs text-slate-500 leading-relaxed bg-slate-50/60 p-2.5 rounded-xl">
          <strong>Hindi / Hinglish:</strong> ${escapeHtml(f.answerHi || f.answerHinglish || '')}
        </p>
      ` : ''}
    </div>
  `).join('');
}

function openAddFaqModal() {
  document.getElementById('faqModalTitle').innerText = 'Add FAQ Item';
  document.getElementById('modalFaqId').value = '';
  document.getElementById('modalFaqQ').value = '';
  document.getElementById('modalFaqA').value = '';
  document.getElementById('modalFaqQHi').value = '';
  document.getElementById('modalFaqAHi').value = '';
  openModal('faqModal');
}

async function editFaq(id) {
  const res = await fetch('/api/admin/faqs');
  const data = await res.json();
  const f = data.faqs.find(item => item.id === id);
  if (!f) return;

  document.getElementById('faqModalTitle').innerText = 'Edit FAQ Item';
  document.getElementById('modalFaqId').value = f.id;
  document.getElementById('modalFaqQ').value = f.question || '';
  document.getElementById('modalFaqA').value = f.answer || '';
  document.getElementById('modalFaqQHi').value = f.questionHi || f.questionHinglish || '';
  document.getElementById('modalFaqAHi').value = f.answerHi || f.answerHinglish || '';
  openModal('faqModal');
}

async function handleFaqSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('modalFaqId').value;
  const payload = {
    question: document.getElementById('modalFaqQ').value,
    answer: document.getElementById('modalFaqA').value,
    questionHi: document.getElementById('modalFaqQHi').value,
    questionHinglish: document.getElementById('modalFaqQHi').value,
    answerHi: document.getElementById('modalFaqAHi').value,
    answerHinglish: document.getElementById('modalFaqAHi').value
  };

  const url = id ? `/api/admin/faqs/${id}` : '/api/admin/faqs';
  const method = id ? 'PUT' : 'POST';

  try {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      closeModal('faqModal');
      showToast('FAQ saved successfully', 'success');
      loadFaqs();
    }
  } catch (err) {
    console.error(err);
  }
}

async function deleteFaq(id) {
  if (!confirm(`Delete FAQ ${id}?`)) return;
  await fetch(`/api/admin/faqs/${id}`, { method: 'DELETE' });
  showToast('FAQ deleted', 'info');
  loadFaqs();
}

// ----------------------------------------------------
// SETTINGS & PROFILE
// ----------------------------------------------------
async function loadConfig() {
  try {
    const res = await fetch('/api/admin/config');
    const data = await res.json();
    if (data.success) {
      const c = data.company || {};
      const b = data.botConfig || {};

      document.getElementById('headerBusinessName').innerText = c.name || 'Infotech Software SMS';
      document.getElementById('cfgCompanyName').value = c.name || '';
      document.getElementById('cfgTagline').value = c.tagline || '';
      document.getElementById('cfgPhone').value = c.phone || '';
      document.getElementById('cfgAltPhone').value = c.altPhone || '';
      document.getElementById('cfgEmail').value = c.email || '';
      document.getElementById('cfgWebsite').value = c.website || '';
      document.getElementById('cfgAddress').value = c.address || '';
      document.getElementById('cfgMapsUrl').value = c.googleMapsUrl || '';

      document.getElementById('cfgMetaPhoneId').value = b.metaPhoneNumberId || '';
      document.getElementById('cfgMetaAccessToken').value = b.metaAccessToken || '';
      document.getElementById('cfgMetaVerifyToken').value = b.metaVerifyToken || 'infotech_verify_token_2026';
      document.getElementById('cfgGeminiKey').value = b.geminiApiKey || '';
      document.getElementById('cfgOpenaiKey').value = b.openaiApiKey || '';
    }
  } catch (err) {
    console.error('Error loading config:', err);
  }
}

async function saveCompanyProfile() {
  const payload = {
    name: document.getElementById('cfgCompanyName').value,
    tagline: document.getElementById('cfgTagline').value,
    phone: document.getElementById('cfgPhone').value,
    altPhone: document.getElementById('cfgAltPhone').value,
    email: document.getElementById('cfgEmail').value,
    website: document.getElementById('cfgWebsite').value,
    address: document.getElementById('cfgAddress').value,
    googleMapsUrl: document.getElementById('cfgMapsUrl').value
  };

  try {
    const res = await fetch('/api/admin/config/company', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      showToast('Company profile updated successfully', 'success');
      loadConfig();
    }
  } catch (err) {
    console.error(err);
  }
}

async function saveBotSettings() {
  const payload = {
    metaPhoneNumberId: document.getElementById('cfgMetaPhoneId').value,
    metaAccessToken: document.getElementById('cfgMetaAccessToken').value,
    metaVerifyToken: document.getElementById('cfgMetaVerifyToken').value,
    geminiApiKey: document.getElementById('cfgGeminiKey').value,
    openaiApiKey: document.getElementById('cfgOpenaiKey').value
  };

  try {
    const res = await fetch('/api/admin/config/bot', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      showToast('Chatbot & API credentials saved', 'success');
    }
  } catch (err) {
    console.error(err);
  }
}

async function sendTestWhatsAppMessage() {
  const to = document.getElementById('testSendTo').value;
  const message = document.getElementById('testSendMsg').value;

  if (!to || !message) {
    alert('Please enter recipient phone number and test message.');
    return;
  }

  try {
    const res = await fetch('/api/admin/whatsapp/test-send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to, message })
    });
    const data = await res.json();
    if (data.success) {
      showToast(`Test message sent to ${to}!`, 'success');
    } else {
      alert(`Test message failed: ${JSON.stringify(data.result)}`);
    }
  } catch (err) {
    console.error(err);
  }
}

function updateWebhookDisplay() {
  const origin = window.location.origin;
  const helper = document.getElementById('webhookHelperUrl');
  const display = document.getElementById('webhookUrlDisplay');
  if (helper) helper.innerText = `${origin}/webhook`;
  if (display) display.innerText = `${origin}/webhook`;
}

// ----------------------------------------------------
// UI UTILITIES
// ----------------------------------------------------
function openModal(id) {
  const modal = document.getElementById(id);
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const colors = {
    success: 'bg-emerald-600 text-white',
    warning: 'bg-amber-600 text-white',
    urgent: 'bg-purple-600 text-white animate-bounce',
    info: 'bg-slate-800 text-white'
  };

  const toast = document.createElement('div');
  toast.className = `p-3 rounded-xl shadow-lg text-xs font-medium flex items-center gap-2 transition transform duration-200 ${colors[type] || colors.info}`;
  toast.innerHTML = `<span>${escapeHtml(message)}</span>`;

  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 200);
  }, 4000);
}

function getStatusBadgeClass(status) {
  switch (status) {
    case 'New': return 'badge-status-new';
    case 'Contacted': return 'badge-status-contacted';
    case 'In Discussion': return 'badge-status-discussion';
    case 'Converted': return 'badge-status-converted';
    case 'Lost': return 'badge-status-lost';
    default: return 'bg-slate-100 text-slate-700';
  }
}

function getTicketBadgeClass(status) {
  switch (status) {
    case 'Open': return 'badge-ticket-open';
    case 'In Progress': return 'badge-ticket-progress';
    case 'Resolved': return 'badge-ticket-resolved';
    default: return 'bg-slate-100 text-slate-700';
  }
}

function formatDate(iso) {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    return d.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return iso;
  }
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
