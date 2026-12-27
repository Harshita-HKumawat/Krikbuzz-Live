import http from 'http';
import { createApp } from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { env } from './config/env.js';
import { ensureSeeded } from './services/matchService.js';
import { matchSimulator } from './services/simulatorService.js';
import { wsHub } from './services/wsHub.js';

async function bootstrap() {
  await connectDB();
  console.log('[DB] Connected to MongoDB');

  await ensureSeeded();
  console.log('[Seed] Verified demo match, admin, and fan accounts');

  const app = createApp();
  const server = http.createServer(app);

  wsHub.attach(server);
  console.log('[WS] WebSocket hub attached at /ws?matchId=demo&since=<seq>');

  server.listen(env.port, () => {
    console.log(`[API] Krikbuzz Live server running on http://localhost:${env.port}`);
    if (env.autoSimulate) {
      matchSimulator.start(env.simulationIntervalMs);
    }
  });

  const shutdown = async (signal) => {
    console.log(`\n[Server] Received ${signal}, shutting down gracefully...`);
    matchSimulator.stop();
    wsHub.close();
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[Fatal] Failed to start server:', err);
  process.exit(1);
});
