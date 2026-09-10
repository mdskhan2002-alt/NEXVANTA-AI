/**
 * Customer Conversations & Human Agent Live Takeover Console
 */

let activeChatPhone = null;
let allConversations = [];

function loadLiveChatTab() {
  loadConversationsList();
}

async function loadConversationsList() {
  try {
    const res = await fetch('/api/admin/conversations');
    const data = await res.json();
    if (data.success) {
      allConversations = data.conversations;
      renderConversationsList(allConversations);

      // Re-select active chat if previously selected
      if (activeChatPhone) {
        selectConversation(activeChatPhone);
      } else if (allConversations.length > 0) {
        // Select first conversation by default
        selectConversation(allConversations[0].phone);
      }
    }
  } catch (err) {
    console.error('Error loading conversations:', err);
  }
}

function filterConversations() {
  const query = document.getElementById('chatSearchInput')?.value.toLowerCase() || '';
  const filtered = allConversations.filter(c =>
    (c.name && c.name.toLowerCase().includes(query)) ||
    (c.phone && c.phone.includes(query)) ||
    (c.lastMessage && c.lastMessage.toLowerCase().includes(query))
  );
  renderConversationsList(filtered);
}

function renderConversationsList(conversations) {
  const container = document.getElementById('conversationsListContainer');
  if (!container) return;

  if (conversations.length === 0) {
    container.innerHTML = `<div class="p-6 text-center text-slate-400 text-xs">No active WhatsApp chats</div>`;
    return;
  }

  container.innerHTML = conversations.map(c => {
    const isActive = c.phone === activeChatPhone;
    const initial = (c.name || c.phone || 'C').charAt(0).toUpperCase();

    return `
      <div onclick="selectConversation('${c.phone}')" class="conv-item p-3.5 cursor-pointer hover:bg-slate-100 transition flex items-center justify-between gap-3 ${isActive ? 'active bg-white' : ''}">
        <div class="flex items-center gap-3 overflow-hidden">
          <div class="w-10 h-10 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center text-sm shrink-0">
            ${initial}
          </div>
          <div class="overflow-hidden">
            <div class="flex items-center gap-1.5">
              <h4 class="font-bold text-slate-800 text-xs truncate">${escapeHtml(c.name || c.phone)}</h4>
              ${c.humanAgentTakeover ? `
                <span class="px-1.5 py-0.2 rounded text-[9px] font-bold bg-purple-100 text-purple-700">HUMAN</span>
              ` : ''}
            </div>
            <p class="text-[11px] text-slate-500 truncate mt-0.5">${escapeHtml(c.lastMessage || 'Started chat')}</p>
          </div>
        </div>

        <div class="flex flex-col items-end shrink-0 text-[10px] text-slate-400">
          <span>${formatTimeOnly(c.lastMessageAt)}</span>
          ${c.unreadCount > 0 ? `
            <span class="mt-1 px-1.5 py-0.5 rounded-full bg-emerald-600 text-white font-bold text-[9px]">${c.unreadCount}</span>
          ` : ''}
        </div>
      </div>
    `;
  }).join('');
}

async function selectConversation(phone) {
  activeChatPhone = phone;

  // Highlight list item
  document.querySelectorAll('.conv-item').forEach(item => {
    item.classList.remove('active', 'bg-white');
  });

  const conv = allConversations.find(c => c.phone === phone);
  if (!conv) return;

  // Show active view
  document.getElementById('noChatSelected').classList.add('hidden');
  document.getElementById('activeChatContainer').classList.remove('hidden');

  // Populate Header
  document.getElementById('activeChatName').innerText = conv.name || conv.phone;
  document.getElementById('activeChatPhone').innerText = conv.phone;
  document.getElementById('activeChatAvatar').innerText = (conv.name || conv.phone).charAt(0).toUpperCase();
  document.getElementById('activeChatLangBadge').innerText = (conv.language || 'en').toUpperCase();

  // Set toggle state
  const toggle = document.getElementById('humanTakeoverToggle');
  const pill = document.getElementById('takeoverStatusPill');
  toggle.checked = Boolean(conv.humanAgentTakeover);
  updateTakeoverPill(conv.humanAgentTakeover);

  // Join room in socket
  if (socket) {
    socket.emit('join_conversation', phone);
  }

  // Load message stream
  loadMessagesForActiveChat(phone);
}

async function loadMessagesForActiveChat(phone) {
  try {
    const res = await fetch(`/api/admin/conversations/${phone}/messages`);
    const data = await res.json();
    if (data.success) {
      renderChatMessages(data.messages);
      scrollToBottom();
    }
  } catch (err) {
    console.error('Error loading messages:', err);
  }
}

function renderChatMessages(messages) {
  const container = document.getElementById('chatMessagesArea');
  if (!container) return;

  container.innerHTML = messages.map(m => {
    const isCustomer = m.direction === 'inbound';
    const isAgent = m.senderType === 'agent';

    let bubbleClass = 'wa-bubble-out';
    let senderBadge = `<span class="text-[10px] font-bold text-emerald-700 block mb-0.5">🤖 Infotech Bot</span>`;

    if (isCustomer) {
      bubbleClass = 'wa-bubble-in';
      senderBadge = `<span class="text-[10px] font-bold text-slate-600 block mb-0.5">👤 Customer</span>`;
    } else if (isAgent) {
      bubbleClass = 'wa-bubble-agent';
      senderBadge = `<span class="text-[10px] font-bold text-sky-700 block mb-0.5">👨‍💼 Support Agent</span>`;
    }

    return `
      <div class="flex flex-col ${isCustomer ? 'items-start' : 'items-end'}">
        <div class="max-w-[78%] p-3 text-xs leading-relaxed ${bubbleClass}">
          ${senderBadge}
          <div class="whitespace-pre-wrap">${formatWhatsAppText(m.text)}</div>
          <div class="flex items-center justify-end gap-1 mt-1 text-[10px] text-slate-400">
            <span>${formatTimeOnly(m.timestamp)}</span>
            ${!isCustomer ? '<i class="fa-solid fa-check-double text-blue-500 text-[9px]"></i>' : ''}
          </div>
        </div>
      </div>
    `;
  }).join('');
}

async function toggleHumanTakeover(checked) {
  if (!activeChatPhone) return;

  try {
    const res = await fetch(`/api/admin/conversations/${activeChatPhone}/takeover`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ takeover: checked })
    });
    const data = await res.json();
    if (data.success) {
      updateTakeoverPill(checked);
      showToast(data.message, checked ? 'urgent' : 'info');
      loadConversationsList();
    }
  } catch (err) {
    console.error(err);
  }
}

function updateTakeoverPill(isTakeover) {
  const pill = document.getElementById('takeoverStatusPill');
  if (!pill) return;

  if (isTakeover) {
    pill.className = 'text-xs font-semibold px-2.5 py-1 rounded-full bg-purple-100 text-purple-700 border border-purple-200';
    pill.innerHTML = `<i class="fa-solid fa-user-tie mr-1"></i> Live Agent Active`;
  } else {
    pill.className = 'text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200';
    pill.innerHTML = `<i class="fa-solid fa-robot mr-1"></i> AI Bot Active`;
  }
}

async function sendAgentMessage() {
  if (!activeChatPhone) return;
  const input = document.getElementById('agentReplyInput');
  const text = input.value.trim();
  if (!text) return;

  input.value = '';

  try {
    const res = await fetch(`/api/admin/conversations/${activeChatPhone}/send-message`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text })
    });
    const data = await res.json();
    if (data.success) {
      loadMessagesForActiveChat(activeChatPhone);
    }
  } catch (err) {
    console.error(err);
  }
}

function scrollToBottom() {
  const container = document.getElementById('chatMessagesArea');
  if (container) container.scrollTop = container.scrollHeight;
}

function formatTimeOnly(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function formatWhatsAppText(text) {
  if (!text) return '';
  return escapeHtml(text)
    .replace(/\*(.*?)\*/g, '<strong>$1</strong>')
    .replace(/_(.*?)_/g, '<em>$1</em>')
    .replace(/~(.*?)~/g, '<del>$1</del>')
    .replace(/`(.*?)`/g, '<code class="bg-slate-100 px-1 rounded text-slate-800 font-mono">$1</code>');
}

// Socket listener & polling fallback for new messages while inside live chat tab
let liveChatPollingTimer = null;

function startLiveChatPolling() {
  if (liveChatPollingTimer) return;
  liveChatPollingTimer = setInterval(() => {
    if (typeof currentTab !== 'undefined' && currentTab === 'livechat' && document.visibilityState === 'visible') {
      loadConversationsList();
      if (activeChatPhone) {
        loadMessagesForActiveChat(activeChatPhone);
      }
    }
  }, 4000);
}

document.addEventListener('DOMContentLoaded', () => {
  if (typeof io !== 'undefined' && typeof socket !== 'undefined' && socket) {
    socket.on('new_message', (msg) => {
      if (msg.conversationPhone === activeChatPhone) {
        loadMessagesForActiveChat(activeChatPhone);
      }
      loadConversationsList();
    });

    socket.on('conversation_updated', () => {
      loadConversationsList();
    });

    socket.on('disconnect', () => {
      startLiveChatPolling();
    });

    socket.on('connect_error', () => {
      startLiveChatPolling();
    });
  } else {
    // If Socket.io is not active (e.g. Vercel serverless), enable polling
    startLiveChatPolling();
  }
});

