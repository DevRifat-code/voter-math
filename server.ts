import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

const geminiApiKey = process.env.GEMINI_API_KEY;
const audioAi = geminiApiKey
  ? new GoogleGenAI({
      apiKey: geminiApiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

// Compact in-memory WAV cache so sample previews stay fast and low-cost
const wavCache = new Map<string, string>();
const MAX_CACHE_ITEMS = 40;

function cacheSet(key: string, value: string) {
  if (wavCache.size >= MAX_CACHE_ITEMS) {
    const firstKey = wavCache.keys().next().value;
    if (firstKey) wavCache.delete(firstKey);
  }
  wavCache.set(key, value);
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    ttsAvailable: Boolean(audioAi),
  });
});

// Server-side Bangla Voiceover & Duet Campaign Song TTS
app.post('/api/audio/tts', async (req, res) => {
  const { text, voiceMode = 'male', style = 'Warm, clear Bangladeshi political campaign narrator', lines, cacheKey } = req.body ?? {};

  if (!audioAi) {
    res.status(503).json({ error: 'TTS service not configured' });
    return;
  }

  const normalizedKey = typeof cacheKey === 'string' && cacheKey.length <= 120 ? cacheKey : '';
  if (normalizedKey && wavCache.has(normalizedKey)) {
    res.json({ audioBase64: wavCache.get(normalizedKey), mimeType: 'audio/wav', cached: true });
    return;
  }

  try {
    let audioBase64: string | undefined;

    if (voiceMode === 'duet' && Array.isArray(lines) && lines.length >= 2) {
      const sanitizedLines = lines.slice(0, 6).map((line: { speaker?: string; text?: string; style?: string }, idx: number) => ({
        speaker: idx % 2 === 0 ? 'SingerA' : 'SingerB',
        text: String(line.text ?? '').slice(0, 260),
        style: String(line.style ?? 'Melodic energetic Bangladeshi folk election campaign song').slice(0, 120),
      }));

      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-tts',
        input: sanitizedLines.map((l) => ({
          type: 'text' as const,
          text: `${l.speaker}: ${l.text}`,
          annotations: [
            {
              type: 'speech_metadata' as const,
              speaker: l.speaker,
              style: l.style,
            },
          ],
        })),
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: {
            speakers: [
              { speaker: 'SingerA', voice: 'Puck' },
              { speaker: 'SingerB', voice: 'Kore' },
            ],
          },
        },
        store: false,
      });

      audioBase64 = interaction.output_audio?.data;
    } else {
      const cleanText = typeof text === 'string' ? text.trim().slice(0, 700) : '';
      if (!cleanText) {
        res.status(400).json({ error: 'Text is required' });
        return;
      }

      const chosenVoice = voiceMode === 'female' ? 'Kore' : 'Charon';
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: cleanText,
            annotations: [
              {
                type: 'speech_metadata',
                style: String(style).slice(0, 140),
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'bn-BD',
              voice: chosenVoice,
            },
          ],
        },
        store: false,
      });

      audioBase64 = interaction.output_audio?.data;
    }

    if (!audioBase64) {
      res.status(502).json({ error: 'Audio could not be generated' });
      return;
    }

    if (normalizedKey) {
      cacheSet(normalizedKey, audioBase64);
    }
    res.json({ audioBase64, mimeType: 'audio/wav', cached: false });
  } catch (error) {
    console.error('TTS generation error:', error instanceof Error ? error.message : String(error));
    res.status(502).json({ error: 'অডিও তৈরি করা যায়নি, অনুগ্রহ করে আবার চেষ্টা করুন।' });
  }
});

async function start() {
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT || 3000);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (
            filePath.endsWith('index.html') ||
            filePath.endsWith('sw.js') ||
            filePath.endsWith('registerSW.js') ||
            filePath.endsWith('manifest.webmanifest')
          ) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Voter Math server listening on http://localhost:${port}`);
  });
}

start();
