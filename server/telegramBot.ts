import {
  beginRejectOrder,
  consumePendingReject,
  getOrderById,
  getPricing,
  markOrderDelivered,
  markOrderRejected,
  setOrderAdminMessageId,
  StarsOrder,
  updatePricing,
} from './orders.ts';

function getBotToken(): string {
  return process.env.BOT_TOKEN?.trim() || '';
}

function getAdminId(): string {
  return process.env.ADMIN_ID?.trim() || '';
}

export function isAdminConfigured(): boolean {
  return Boolean(getAdminId());
}

function escapeHtml(input: string): string {
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function tgCall<T = unknown>(method: string, body: Record<string, unknown>): Promise<T | null> {
  const token = getBotToken();
  if (!token) return null;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = (await res.json()) as { ok?: boolean; result?: T; description?: string };
    if (!json.ok) {
      console.error(`[TelegramBot] ${method} failed:`, json.description);
      return null;
    }
    return json.result ?? null;
  } catch (err) {
    console.error(`[TelegramBot] ${method} error:`, err);
    return null;
  }
}

export async function sendOrderNotificationToAdmin(
  order: StarsOrder,
  recipientName?: string
): Promise<boolean> {
  const adminId = getAdminId();
  if (!adminId || !getBotToken()) {
    console.warn('[TelegramBot] ADMIN_ID or BOT_TOKEN missing; skipping admin alert.');
    return false;
  }

  const productLabel =
    order.product === 'stars'
      ? `Telegram Stars (${order.quantity.toLocaleString()} ⭐)`
      : `Telegram Premium (${order.quantity} months)`;

  const buyerHandle = order.buyerUsername ? `@${escapeHtml(order.buyerUsername)}` : '—';
  const cleanRecipientName = (recipientName || '').trim();
  const recipientLine = cleanRecipientName
    ? `${escapeHtml(cleanRecipientName)} (${escapeHtml(order.recipient)})`
    : escapeHtml(order.recipient);
  const timeStr = new Date(order.updatedAt).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  const txLine = order.txUrl
    ? `<a href="${escapeHtml(order.txUrl)}">${escapeHtml((order.txHash || 'View TX').slice(0, 22))}…</a>`
    : '—';

  const text = [
    `<b>🛒 New Paid Order</b>`,
    `━━━━━━━━━━━━━━━━`,
    `<b>Order ID:</b> <code>${escapeHtml(order.orderId)}</code>`,
    `<b>Time:</b> ${escapeHtml(timeStr)}`,
    `<b>Buyer:</b> ${escapeHtml(order.buyerName || 'Unknown')} (${buyerHandle})`,
    `<b>Buyer ID:</b> <code>${escapeHtml(order.buyerTgId)}</code>`,
    `<b>Recipient:</b> ${recipientLine}`,
    `<b>Product:</b> ${escapeHtml(productLabel)}`,
    `<b>Amount:</b> <code>${escapeHtml(order.amount)} ${escapeHtml(order.coin)}</code>`,
    `<b>Network:</b> ${escapeHtml(order.network.toUpperCase())}`,
    `<b>TX Link:</b> ${txLine}`,
  ].join('\n');

  const result = await tgCall<{ message_id?: number }>('sendMessage', {
    chat_id: adminId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    reply_markup: {
      inline_keyboard: [
        [
          { text: '✅ Delivered', callback_data: `ord:del:${order.orderId}` },
          { text: '❌ Reject', callback_data: `ord:rej:${order.orderId}` },
        ],
      ],
    },
  });

  if (result?.message_id) {
    await setOrderAdminMessageId(order.orderId, result.message_id);
    return true;
  }
  return false;
}

export async function notifyBuyer(
  buyerTgId: string,
  text: string
): Promise<void> {
  if (!buyerTgId || !/^\d+$/.test(buyerTgId)) return;
  await tgCall('sendMessage', {
    chat_id: buyerTgId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
  });
}

async function formatPricesMessage(): Promise<string> {
  const p = await getPricing();
  return [
    `<b>💰 Current Acquisition Prices</b>`,
    ``,
    `• Stars (per 1): <code>$${p.starPriceUsd}</code> (100 Stars = $${(p.starPriceUsd * 100).toFixed(2)})`,
    `• Premium 3 months: <code>$${p.premium3Usd}</code>`,
    `• Premium 6 months: <code>$${p.premium6Usd}</code>`,
    `• Premium 12 months: <code>$${p.premium12Usd}</code>`,
    `• GRAM / USD rate: <code>$${p.gramPriceUsd}</code>`,
    ``,
    `<b>Admin commands:</b>`,
    `<code>/setprice stars 0.018</code>`,
    `<code>/setprice stars100 1.80</code>`,
    `<code>/setprice premium3 12.99</code>`,
    `<code>/setprice premium6 17.99</code>`,
    `<code>/setprice premium12 29.99</code>`,
    `<code>/setrate gram 1.50</code>`,
  ].join('\n');
}

interface TelegramUpdate {
  message?: {
    message_id: number;
    from?: { id: number; first_name?: string; username?: string };
    chat: { id: number; type: string };
    text?: string;
  };
  callback_query?: {
    id: string;
    from: { id: number; first_name?: string; username?: string };
    message?: { chat: { id: number }; message_id: number; text?: string };
    data?: string;
  };
}

export async function handleTelegramWebhookUpdate(update: TelegramUpdate): Promise<void> {
  const adminId = getAdminId();
  if (!adminId) return;

  // 1) Handle inline button callbacks (Delivered / Reject)
  if (update.callback_query) {
    const cb = update.callback_query;
    const callerId = String(cb.from?.id ?? '');
    const data = cb.data ?? '';

    if (callerId !== adminId) {
      await tgCall('answerCallbackQuery', {
        callback_query_id: cb.id,
        text: 'Only the admin can process orders.',
        show_alert: true,
      });
      return;
    }

    const match = data.match(/^ord:(del|rej):([A-Za-z0-9_-]+)$/);
    if (!match) {
      await tgCall('answerCallbackQuery', { callback_query_id: cb.id });
      return;
    }

    const [, action, orderId] = match;
    const current = await getOrderById(orderId);
    if (!current || current.status !== 'paid_pending_delivery') {
      await tgCall('answerCallbackQuery', {
        callback_query_id: cb.id,
        text: 'This order was already processed.',
        show_alert: true,
      });
      if (cb.message) {
        await tgCall('editMessageReplyMarkup', {
          chat_id: cb.message.chat.id,
          message_id: cb.message.message_id,
          reply_markup: { inline_keyboard: [] },
        });
      }
      return;
    }

    if (action === 'del') {
      const res = await markOrderDelivered(orderId, callerId);
      if (!res.ok || !res.order) {
        await tgCall('answerCallbackQuery', {
          callback_query_id: cb.id,
          text: res.error || 'Could not update order.',
          show_alert: true,
        });
        return;
      }

      await tgCall('answerCallbackQuery', {
        callback_query_id: cb.id,
        text: `Order ${orderId} marked Delivered!`,
      });

      if (cb.message) {
        await tgCall('editMessageReplyMarkup', {
          chat_id: cb.message.chat.id,
          message_id: cb.message.message_id,
          reply_markup: { inline_keyboard: [] },
        });
        await tgCall('sendMessage', {
          chat_id: adminId,
          text: `✅ <b>Order <code>${escapeHtml(orderId)}</code> marked as DELIVERED.</b> Buyer notified.`,
          parse_mode: 'HTML',
        });
      }

      const itemText =
        res.order.product === 'stars'
          ? `${res.order.quantity.toLocaleString()} Telegram Stars`
          : `Telegram Premium (${res.order.quantity} months)`;

      await notifyBuyer(
        res.order.buyerTgId,
        [
          `✅ <b>Order Delivered!</b>`,
          `Order ID: <code>${escapeHtml(res.order.orderId)}</code>`,
          `Product: ${escapeHtml(itemText)}`,
          `Recipient: ${escapeHtml(res.order.recipient)}`,
          `Thank you for using Acquisition!`,
        ].join('\n')
      );
      return;
    }

    // Reject action -> ask admin for reason
    const rejStart = await beginRejectOrder(orderId, callerId);
    if (!rejStart.ok) {
      await tgCall('answerCallbackQuery', {
        callback_query_id: cb.id,
        text: rejStart.error || 'Order already processed.',
        show_alert: true,
      });
      return;
    }

    await tgCall('answerCallbackQuery', {
      callback_query_id: cb.id,
      text: 'Send rejection reason in chat.',
    });
    if (cb.message) {
      await tgCall('editMessageReplyMarkup', {
        chat_id: cb.message.chat.id,
        message_id: cb.message.message_id,
        reply_markup: { inline_keyboard: [] },
      });
    }
    await tgCall('sendMessage', {
      chat_id: adminId,
      text: `❌ Please reply with the rejection reason for Order <code>${escapeHtml(orderId)}</code>:`,
      parse_mode: 'HTML',
      reply_markup: { force_reply: true },
    });
    return;
  }

  // 2) Handle admin text messages & price commands
  const msg = update.message;
  if (!msg?.text) return;
  const senderId = String(msg.from?.id ?? '');
  const text = msg.text.trim();

  if (senderId !== adminId) return;

  // Pending rejection reason flow
  if (!text.startsWith('/')) {
    const pendingOrderId = await consumePendingReject(senderId);
    if (pendingOrderId) {
      const res = await markOrderRejected(pendingOrderId, senderId, text);
      if (res.ok && res.order) {
        await tgCall('sendMessage', {
          chat_id: adminId,
          text: `❌ <b>Order <code>${escapeHtml(pendingOrderId)}</code> rejected.</b> Reason sent to buyer.`,
          parse_mode: 'HTML',
        });
        await notifyBuyer(
          res.order.buyerTgId,
          [
            `❌ <b>Order Rejected</b>`,
            `Order ID: <code>${escapeHtml(res.order.orderId)}</code>`,
            `Recipient: ${escapeHtml(res.order.recipient)}`,
            `Reason: ${escapeHtml(res.order.rejectReason || text)}`,
            `Please contact support if you need help.`,
          ].join('\n')
        );
      } else {
        await tgCall('sendMessage', {
          chat_id: adminId,
          text: `Could not reject ${pendingOrderId}: ${res.error || 'already processed.'}`,
        });
      }
    }
    return;
  }

  // /prices
  if (text.startsWith('/prices')) {
    await tgCall('sendMessage', {
      chat_id: msg.chat.id,
      text: await formatPricesMessage(),
      parse_mode: 'HTML',
    });
    return;
  }

  // /setprice <key> <usd>
  const setPriceMatch = text.match(/^\/setprice\s+(stars|stars100|premium3|premium6|premium12)\s+([0-9]+(?:\.[0-9]+)?)/i);
  if (setPriceMatch) {
    const key = setPriceMatch[1].toLowerCase();
    const val = Number(setPriceMatch[2]);
    if (!Number.isFinite(val) || val <= 0) {
      await tgCall('sendMessage', { chat_id: msg.chat.id, text: 'Please enter a valid positive USD number.' });
      return;
    }
    if (key === 'stars') await updatePricing({ starPriceUsd: Number(val.toFixed(6)) });
    else if (key === 'stars100') await updatePricing({ starPriceUsd: Number((val / 100).toFixed(6)) });
    else if (key === 'premium3') await updatePricing({ premium3Usd: Number(val.toFixed(2)) });
    else if (key === 'premium6') await updatePricing({ premium6Usd: Number(val.toFixed(2)) });
    else if (key === 'premium12') await updatePricing({ premium12Usd: Number(val.toFixed(2)) });

    await tgCall('sendMessage', {
      chat_id: msg.chat.id,
      text: `✅ Price updated!\n\n${await formatPricesMessage()}`,
      parse_mode: 'HTML',
    });
    return;
  }

  // /setrate gram <usd>
  const setRateMatch = text.match(/^\/setrate\s+gram\s+([0-9]+(?:\.[0-9]+)?)/i);
  if (setRateMatch) {
    const val = Number(setRateMatch[1]);
    if (!Number.isFinite(val) || val <= 0) {
      await tgCall('sendMessage', { chat_id: msg.chat.id, text: 'Please enter a valid positive USD rate.' });
      return;
    }
    await updatePricing({ gramPriceUsd: Number(val.toFixed(4)) });
    await tgCall('sendMessage', {
      chat_id: msg.chat.id,
      text: `✅ GRAM rate updated!\n\n${await formatPricesMessage()}`,
      parse_mode: 'HTML',
    });
    return;
  }

  if (text.startsWith('/setprice') || text.startsWith('/setrate') || text.startsWith('/help')) {
    await tgCall('sendMessage', {
      chat_id: msg.chat.id,
      text: await formatPricesMessage(),
      parse_mode: 'HTML',
    });
  }
}

export async function registerBotWebhook(webhookUrl: string, secretToken?: string): Promise<boolean> {
  const payload: Record<string, unknown> = {
    url: webhookUrl,
    allowed_updates: ['message', 'callback_query'],
  };
  if (secretToken) {
    payload.secret_token = secretToken;
  }
  const res = await tgCall('setWebhook', payload);
  return res !== null;
}
