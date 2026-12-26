import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// Receives Telegram updates pushed by Telegram (no polling).
// Handles /start and /stop for order-notification subscribers.

const GATEWAY_URL = 'https://connector-gateway.lovable.dev/telegram';

async function deriveWebhookSecret(telegramApiKey: string): Promise<string> {
  const data = new TextEncoder().encode(`telegram-webhook:${telegramApiKey}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function safeEqual(a: string | null, b: string): boolean {
  if (!a || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
  const TELEGRAM_API_KEY = Deno.env.get('TELEGRAM_API_KEY');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!LOVABLE_API_KEY || !TELEGRAM_API_KEY || !supabaseUrl || !supabaseKey) {
    console.error('telegram-webhook: missing configuration');
    return json({ error: 'not configured' }, 500);
  }

  const expected = await deriveWebhookSecret(TELEGRAM_API_KEY);
  if (!safeEqual(req.headers.get('X-Telegram-Bot-Api-Secret-Token'), expected)) {
    return new Response('Unauthorized', { status: 401 });
  }

  let update: any;
  try {
    update = await req.json();
  } catch {
    return json({ error: 'invalid body' }, 400);
  }

  const msg = update?.message;
  const chatId = msg?.chat?.id;
  const text = typeof msg?.text === 'string' ? msg.text.trim().split('@')[0] : '';
  if (typeof chatId !== 'number' || (text !== '/start' && text !== '/stop')) {
    return json({ ok: true, ignored: true });
  }

  const supabase = createClient(supabaseUrl, supabaseKey);

  const send = async (replyText: string) => {
    const res = await fetch(`${GATEWAY_URL}/sendMessage`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${LOVABLE_API_KEY}`,
        'X-Connection-Api-Key': TELEGRAM_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ chat_id: chatId, text: replyText }),
    });
    if (!res.ok) console.error(`telegram sendMessage failed [${res.status}]: ${await res.text()}`);
  };

  if (text === '/start') {
    const { error } = await supabase.from('telegram_subscribers').upsert(
      {
        chat_id: chatId,
        username: msg.from?.username || null,
        first_name: msg.from?.first_name || null,
        is_active: true,
      },
      { onConflict: 'chat_id' },
    );
    if (error) {
      console.error('telegram subscribe failed:', error.message);
      return json({ error: error.message }, 500);
    }
    await send('✅ Вы подписаны на уведомления о заказах!\n\nОтправьте /stop чтобы отписаться.');
  } else {
    const { error } = await supabase
      .from('telegram_subscribers')
      .update({ is_active: false })
      .eq('chat_id', chatId);
    if (error) {
      console.error('telegram unsubscribe failed:', error.message);
      return json({ error: error.message }, 500);
    }
    await send('🔕 Вы отписаны от уведомлений.\n\nОтправьте /start чтобы подписаться снова.');
  }

  return json({ ok: true });
});
