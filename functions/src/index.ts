import * as admin from 'firebase-admin';
import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();
const TELEGRAM_BOT_TOKEN = defineSecret('TELEGRAM_BOT_TOKEN');
const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');
const GOOGLE_MAPS_API_KEY = defineSecret('GOOGLE_MAPS_API_KEY');

interface TelegramUpdate {
  update_id: number;
  message?: {
    message_id: number;
    chat: { id: number; first_name?: string; username?: string };
    text?: string;
  };
}

async function sendTelegramMessage(token: string, chatId: number, text: string): Promise<void> {
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'Markdown',
    }),
  });
}

/**
 * Webhook 24/7 para Telegram Bot API.
 * Valida que el chat_id esté autorizado en la colección `telegramAuthorizedChats` de Firestore,
 * consulta el diagrama del mes actual en Firestore y responde al instante sin necesidad de tener el navegador abierto.
 */
export const telegramWebhook = onRequest(
  { secrets: [TELEGRAM_BOT_TOKEN], cors: false },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).send('Method Not Allowed');
      return;
    }

    const token = TELEGRAM_BOT_TOKEN.value();
    if (!token) {
      res.status(500).send('TELEGRAM_BOT_TOKEN not configured');
      return;
    }

    const update = req.body as TelegramUpdate;
    const msg = update?.message;
    if (!msg || !msg.text) {
      res.status(200).json({ ok: true });
      return;
    }

    const chatId = msg.chat.id;
    const chatDoc = await db.collection('telegramAuthorizedChats').doc(String(chatId)).get();

    if (!chatDoc.exists || chatDoc.data()?.activo !== true) {
      await sendTelegramMessage(
        token,
        chatId,
        `⛔ Acceso no autorizado para este chat (\`${chatId}\`). Solicita al Super Administrador que habilite tu ID en TurnoSmart.`
      );
      res.status(200).json({ ok: true, unauthorized: true });
      return;
    }

    const text = msg.text.trim().toLowerCase();
    const now = new Date();
    const rosterId = `${now.getFullYear()}_${now.getMonth() + 1}`;
    const [rosterSnap, employeesSnap] = await Promise.all([
      db.collection('rosters').doc(rosterId).get(),
      db.collection('employees').where('activo', '==', true).get(),
    ]);

    const employees = employeesSnap.docs.map((d) => d.data());
    const asignaciones = (rosterSnap.data()?.asignaciones || {}) as Record<
      string,
      Record<string, string>
    >;

    const dayMatch = text.match(/d[ií]a\s+(\d{1,2})/);
    const day = dayMatch ? Math.min(Math.max(Number(dayMatch[1]), 1), 31) : now.getDate();

    if (text.includes('hoy') || text.includes('guardia') || text.includes('trabaja')) {
      const mList: string[] = [];
      const tList: string[] = [];
      const nList: string[] = [];

      employees
        .filter((e) => e.role === 'OPERATIVO')
        .forEach((emp) => {
          const shift = asignaciones[emp.id]?.[String(day)] || 'F';
          const label = `• ${emp.nombre} ${emp.apellido} (${emp.puesto})`;
          if (shift === 'M') mList.push(label);
          if (shift === 'T') tList.push(label);
          if (shift === 'N') nList.push(label);
        });

      const reply =
        `📋 *Guardia Día ${day}/${now.getMonth() + 1}*\n\n` +
        `🌅 *Mañana (M)*:\n${mList.join('\n') || '_Sin asignaciones_'}\n\n` +
        `🌇 *Tarde (T)*:\n${tList.join('\n') || '_Sin asignaciones_'}\n\n` +
        `🌙 *Noche (N)*:\n${nList.join('\n') || '_Sin asignaciones_'}`;

      await sendTelegramMessage(token, chatId, reply);
      res.status(200).json({ ok: true });
      return;
    }

    await sendTelegramMessage(
      token,
      chatId,
      `🤖 *TurnoSmart 24/7*: Recibí "${msg.text}". Prueba preguntar _"¿Quién trabaja hoy?"_ o _"Guardia día 15"_.`
    );
    res.status(200).json({ ok: true });
  }
);

/**
 * Proxy seguro para Gemini API y Google Maps Traffic sin exponer claves en el navegador.
 */
export const fleetTrafficProxy = onRequest(
  { secrets: [GOOGLE_MAPS_API_KEY], cors: true },
  async (req, res) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing Firebase ID token' });
      return;
    }
    try {
      await admin.auth().verifyIdToken(authHeader.replace('Bearer ', ''));
    } catch {
      res.status(401).json({ error: 'Invalid Firebase ID token' });
      return;
    }

    const { origin, destination } = (req.body || {}) as {
      origin?: string;
      destination?: string;
    };
    if (!origin || !destination) {
      res.status(400).json({ error: 'origin and destination are required' });
      return;
    }

    const apiKey = GOOGLE_MAPS_API_KEY.value();
    if (!apiKey) {
      res.status(500).json({ error: 'GOOGLE_MAPS_API_KEY not configured' });
      return;
    }

    const resp = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'routes.duration,routes.staticDuration,routes.distanceMeters',
      },
      body: JSON.stringify({
        origin: { address: origin },
        destination: { address: destination },
        travelMode: 'DRIVE',
        routingPreference: 'TRAFFIC_AWARE',
      }),
    });

    const data = await resp.json();
    res.status(resp.status).json(data);
  }
);

export const geminiCopilotProxy = onRequest(
  { secrets: [GEMINI_API_KEY], cors: true },
  async (req, res) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing Firebase ID token' });
      return;
    }
    try {
      await admin.auth().verifyIdToken(authHeader.replace('Bearer ', ''));
    } catch {
      res.status(401).json({ error: 'Invalid Firebase ID token' });
      return;
    }

    const apiKey = GEMINI_API_KEY.value();
    if (!apiKey) {
      res.status(500).json({ error: 'GEMINI_API_KEY not configured' });
      return;
    }

    const { prompt } = (req.body || {}) as { prompt?: string };
    if (!prompt) {
      res.status(400).json({ error: 'prompt is required' });
      return;
    }

    const resp = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        model: 'gemini-3.8-flash',
        input: prompt,
      }),
    });

    const data = await resp.json();
    res.status(resp.status).json(data);
  }
);
