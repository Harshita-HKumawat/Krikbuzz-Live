import { env } from '../config/env.js';
import { DEMO_MATCH_ID } from '../utils/seedData.js';
import {
  applyDelivery,
  generateRandomDeliveryInput,
  resetDemoMatch,
} from './matchService.js';

class MatchSimulator {
  constructor() {
    this.timer = null;
    this.running = false;
    this.tickInProgress = false;
  }

  start(intervalMs = env.simulationIntervalMs) {
    if (this.timer) return;
    this.running = true;

    this.timer = setInterval(async () => {
      if (this.tickInProgress) return;
      this.tickInProgress = true;
      try {
        await applyDelivery(DEMO_MATCH_ID, generateRandomDeliveryInput());
      } catch (err) {
        if (err.code === 'MATCH_COMPLETED') {
          // Wait briefly and restart the demo match so live stream stays active
          console.log('[Simulator] Demo match completed — starting fresh innings.');
          await resetDemoMatch();
        } else {
          console.error('[Simulator] Delivery error:', err.message);
        }
      } finally {
        this.tickInProgress = false;
      }
    }, intervalMs);

    console.log(`[Simulator] Auto-simulator started for '${DEMO_MATCH_ID}' every ${intervalMs}ms`);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.running = false;
  }
}

export const matchSimulator = new MatchSimulator();
