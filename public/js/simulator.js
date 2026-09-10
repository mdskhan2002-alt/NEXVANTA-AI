/**
 * Interactive WhatsApp Phone Simulator
 */

const SIM_PHONE = '919876543210';
let simInitialized = false;

function initSimulatorChat() {
  if (simInitialized) return;
  simInitialized = true;
  loadSimMessages();
}

async function loadSimMessages() {
  const stream = document.getElementById('simMessagesStream');
  if (!stream) return;

  try {
    const res = await fetch(`/api/admin/conversations/${SIM_PHONE}/messages`);
    const data = await res.json();

    if (data.success && data.messages && data.messages.length > 0) {
      renderSimMessages(data.messages);
    } else {
      // First time - send greeting to show welcome menu
      sendSimulatedMessage('Hi', true);
    }
  } catch (err) {
    console.error('Error loading simulator messages:', err);
  }
}

function renderSimMessages(messages) {
  const stream = document.getElementById('simMessagesStream');
  if (!stream) return;

  stream.innerHTML = messages.map(m => {
    const isCustomer = m.direction === 'inbound';
    const bubbleClass = isCustomer ? 'wa-bubble-out ml-auto' : 'wa-bubble-in mr-auto';

    return `
      <div class="flex flex-col ${isCustomer ? 'items-end' : 'items-start'}">
        <div class="max-w-[85%] p-2.5 text-[11px] leading-relaxed ${bubbleClass}">
          <div class="whitespace-pre-wrap">${formatWhatsAppText(m.text)}</div>
          <div class="flex items-center justify-end gap-1 mt-1 text-[9px] text-slate-400">
            <span>${formatTimeOnly(m.timestamp)}</span>
            ${isCustomer ? '<i class="fa-solid fa-check-double text-blue-500 text-[8px]"></i>' : ''}
          </div>
        </div>
      </div>
    `;
  }).join('');

  scrollSimToBottom();
}

async function sendSimulatedMessage(customText = null, isInitial = false) {
  const input = document.getElementById('simInput');
  const text = customText || input?.value.trim();
  if (!text) return;

  if (input && !customText) input.value = '';

  const stream = document.getElementById('simMessagesStream');

  // Optimistically render customer message bubble
  if (stream && !isInitial) {
    const tempCustomerBubble = `
      <div class="flex flex-col items-end">
        <div class="max-w-[85%] p-2.5 text-[11px] leading-relaxed wa-bubble-out ml-auto">
          <div class="whitespace-pre-wrap">${formatWhatsAppText(text)}</div>
          <div class="flex items-center justify-end gap-1 mt-1 text-[9px] text-slate-400">
            <span>Just now</span>
            <i class="fa-solid fa-check text-slate-400 text-[8px]"></i>
          </div>
        </div>
      </div>
    `;
    stream.innerHTML += tempCustomerBubble;

    // Show typing indicator
    const typingIndicator = `
      <div id="simTypingIndicator" class="flex items-center gap-1.5 p-2 bg-white rounded-lg w-16 text-slate-400 text-[10px] mr-auto shadow-sm">
        <span class="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce"></span>
        <span class="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" style="animation-delay: 0.2s"></span>
        <span class="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" style="animation-delay: 0.4s"></span>
      </div>
    `;
    stream.innerHTML += typingIndicator;
    scrollSimToBottom();
  }

  try {
    const res = await fetch('/api/simulator/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: SIM_PHONE,
        text,
        customerName: 'Demo Customer'
      })
    });

    const data = await res.json();

    // Remove typing indicator
    const typing = document.getElementById('simTypingIndicator');
    if (typing) typing.remove();

    if (data.success) {
      // Reload full stream
      const msgRes = await fetch(`/api/admin/conversations/${SIM_PHONE}/messages`);
      const msgData = await msgRes.json();
      if (msgData.success) {
        renderSimMessages(msgData.messages);
      }
    }
  } catch (err) {
    console.error('Error sending simulated message:', err);
    const typing = document.getElementById('simTypingIndicator');
    if (typing) typing.remove();
  }
}

function sendQuickSim(prompt) {
  const input = document.getElementById('simInput');
  if (input) input.value = prompt;
  sendSimulatedMessage(prompt);
}

async function resetSimulator() {
  if (!confirm('Reset simulator chat history?')) return;

  try {
    await fetch('/api/simulator/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: SIM_PHONE })
    });

    const stream = document.getElementById('simMessagesStream');
    if (stream) stream.innerHTML = '';
    simInitialized = false;
    showToast('Simulator chat reset', 'info');
    initSimulatorChat();
  } catch (err) {
    console.error(err);
  }
}

function scrollSimToBottom() {
  const stream = document.getElementById('simMessagesStream');
  if (stream) stream.scrollTop = stream.scrollHeight;
}
