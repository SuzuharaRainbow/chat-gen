import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import OpenAI from 'openai';

dotenv.config();

const PORT = Number.parseInt(process.env.PORT ?? '3001', 10);
const CHAT_MODEL = process.env.OPENAI_CHAT_MODEL ?? 'gpt-4.1-mini';
const PERSONA_MODEL = process.env.OPENAI_PERSONA_MODEL ?? CHAT_MODEL;

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.static('web'));

const buildClient = () => {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('Missing OPENAI_API_KEY. Please set it in your environment.');
  }

  const defaultHeaders = {};
  if (process.env.OPENAI_HTTP_REFERER) {
    defaultHeaders['HTTP-Referer'] = process.env.OPENAI_HTTP_REFERER;
  }
  if (process.env.OPENAI_APP_TITLE) {
    defaultHeaders['X-Title'] = process.env.OPENAI_APP_TITLE;
  }

  return new OpenAI({
    apiKey,
    baseURL: process.env.OPENAI_BASE_URL || undefined,
    organization: process.env.OPENAI_ORGANIZATION || undefined,
    defaultHeaders: Object.keys(defaultHeaders).length > 0 ? defaultHeaders : undefined,
  });
};

const formatHistory = (history, latestUserMessage, personaPrompt) => {
  const messages = [];
  const baseSystem = process.env.CHAT_SYSTEM_PROMPT ?? 'You are a helpful creative assistant for a desktop art co-creation tool.';
  messages.push({ role: 'system', content: baseSystem });
  if (personaPrompt) {
    messages.push({
      role: 'system',
      content: `Persona guidance for this session:\n${personaPrompt}`,
    });
  }

  if (Array.isArray(history)) {
    history.forEach((item) => {
      const { role, content } = item ?? {};
      if (role === 'user' || role === 'assistant') {
        messages.push({ role, content: String(content ?? '') });
      }
    });
  }

  messages.push({ role: 'user', content: latestUserMessage });
  return messages;
};

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', models: { chat: CHAT_MODEL, persona: PERSONA_MODEL } });
});

app.post('/api/chat', async (req, res) => {
  try {
    const { message, history = [], personaPrompt } = req.body ?? {};

    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Missing chat message.' });
    }

    let client;
    try {
      client = buildClient();
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }

    const input = formatHistory(history, message, personaPrompt);
    const response = await client.responses.create({
      model: CHAT_MODEL,
      input,
    });

    const outputText = response.output_text ?? '';
    res.json({
      message: outputText.trim(),
      usage: response.usage ?? null,
      raw: process.env.NODE_ENV === 'development' ? response : undefined,
    });
  } catch (error) {
    console.error('Chat error', error);
    const message = error?.message ?? 'Unknown error';
    res.status(500).json({ error: message });
  }
});

app.post('/api/persona', async (req, res) => {
  try {
    const { seed } = req.body ?? {};
    let client;
    try {
      client = buildClient();
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }

    const personaSystemPrompt = process.env.PERSONA_SYSTEM_PROMPT ?? [
      'You are a senior art director crafting concise English generation prompts.',
      'Respond with a single paragraph containing subject, pose, camera, lighting, background, style, texture, and quality cues.',
      'Do not include Markdown or explanations.',
    ].join(' ');

    const userSeed = typeof seed === 'string' && seed.trim().length > 0
      ? seed.trim()
      : 'Design a stylised character portrait based on the current conversation context.';

    const response = await client.responses.create({
      model: PERSONA_MODEL,
      input: [
        { role: 'system', content: personaSystemPrompt },
        { role: 'user', content: userSeed },
      ],
    });

    const promptText = response.output_text?.trim() ?? '';
    res.json({
      prompt: promptText,
      usage: response.usage ?? null,
    });
  } catch (error) {
    console.error('Persona error', error);
    const message = error?.message ?? 'Unknown error';
    res.status(500).json({ error: message });
  }
});

app.get(/^(?!\/api).*/, (_req, res) => {
  res.sendFile('index.html', { root: 'web' });
});

app.listen(PORT, () => {
  console.log(`BFF listening on http://localhost:${PORT}`);
});
