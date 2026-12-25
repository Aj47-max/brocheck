// Telegram Bot API helper for BroCheck Admin Alerts (supports 1, 2, or multiple Chat IDs)

export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function parseChatIds(raw = '') {
  const parts = String(raw || '')
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return [...new Set(parts)];
}

export function shouldSendTelegramEvent(cfg, eventType) {
  if (!cfg || !cfg.enabled || !String(cfg.botToken || '').trim()) return false;
  if (parseChatIds(cfg.chatIds).length === 0) return false;
  if (eventType === 'payment') return cfg.notifyPayments !== false;
  if (eventType === 'signup') return cfg.notifySignups !== false;
  if (eventType === 'election') return cfg.notifyElections !== false;
  return true;
}

export async function sendTelegramAlert(cfg, htmlText, { eventType = '' } = {}) {
  if (eventType && !shouldSendTelegramEvent(cfg, eventType)) {
    return { sent: 0, total: 0, skipped: true };
  }
  const token = String(cfg?.botToken || '').trim();
  const chatIds = parseChatIds(cfg?.chatIds || '');
  if (!token || chatIds.length === 0) {
    return { sent: 0, total: 0, errors: ['Bot Token ya Chat ID missing hai.'] };
  }

  const results = await Promise.all(
    chatIds.map(async (chatId) => {
      try {
        const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: htmlText,
            parse_mode: 'HTML',
            disable_web_page_preview: true,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.ok === false) {
          return { chatId, ok: false, error: data.description || `HTTP ${res.status}` };
        }
        return { chatId, ok: true };
      } catch (err) {
        return { chatId, ok: false, error: err?.message || 'Network error' };
      }
    })
  );

  const sent = results.filter((r) => r.ok).length;
  const errors = results.filter((r) => !r.ok).map((r) => `${r.chatId}: ${r.error}`);
  return { sent, total: chatIds.length, errors };
}

export async function detectTelegramChats(botToken) {
  const token = String(botToken || '').trim();
  if (!token) throw new Error('Pehle BotFather se mila Bot Token daalein.');

  const res = await fetch(`https://api.telegram.org/bot${token}/getUpdates?limit=30`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    throw new Error(data.description || 'Telegram Bot Token invalid hai.');
  }

  const seen = new Map();
  for (const upd of data.result || []) {
    const chat =
      upd.message?.chat ||
      upd.edited_message?.chat ||
      upd.channel_post?.chat ||
      upd.my_chat_member?.chat;
    if (!chat || chat.id === undefined) continue;
    const id = String(chat.id);
    if (seen.has(id)) continue;
    const label =
      chat.title ||
      [chat.first_name, chat.last_name].filter(Boolean).join(' ') ||
      (chat.username ? `@${chat.username}` : id);
    seen.set(id, { id, label, type: chat.type || 'private' });
  }

  const chats = [...seen.values()];
  return {
    chats,
    chatIdsCsv: chats.map((c) => c.id).join(', '),
  };
}
