// ─── TECHLORDS Bot Configuration ──────────────────────────────────────────────
import 'dotenv/config';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const config = {
  botName: 'TECHLORDS',
  botVersion: '1.0',
  creator: 'Bravin',

  // ── Start command ──────────────────────────────────────────────────────────
  // Change this path any time to update the .start welcome image.
  startImagePath: join(__dirname, 'assets', 'start-banner.jpg'),

  // ── Prefix ─────────────────────────────────────────────────────────────────
  prefix: '.',

  // ── Owner ──────────────────────────────────────────────────────────────────
  ownerNumber: process.env.OWNER_NUMBER || '254700000000',

  // ── Database ───────────────────────────────────────────────────────────────
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/techlords',

  // ── AI ─────────────────────────────────────────────────────────────────────
  geminiKey: process.env.GEMINI_API_KEY,
  openaiKey: process.env.OPENAI_API_KEY,

  // ── Mode ───────────────────────────────────────────────────────────────────
  defaultMode: 'public', // 'public' | 'private'
};

export default config;
