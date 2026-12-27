import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load server/.env first, then root .env as fallback
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/krikbuzz_live',
  jwtSecret: process.env.JWT_SECRET || 'dev_only_krikbuzz_secret_change_in_production_2026',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
  autoSimulate: process.env.AUTO_SIMULATE !== 'false',
  simulationIntervalMs: Math.max(1000, Number(process.env.SIMULATION_INTERVAL_MS) || 3000),
  seedAdminEmail: process.env.SEED_ADMIN_EMAIL || 'admin@krikbuzz.live',
  seedAdminPassword: process.env.SEED_ADMIN_PASSWORD || 'AdminPass123!',
  seedAdminName: process.env.SEED_ADMIN_NAME || 'Match Admin',
  seedFanEmail: process.env.SEED_FAN_EMAIL || 'fan@krikbuzz.live',
  seedFanPassword: process.env.SEED_FAN_PASSWORD || 'FanPass123!',
  seedFanName: process.env.SEED_FAN_NAME || 'Demo Fan',
};
