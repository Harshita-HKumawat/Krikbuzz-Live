import { Router } from 'express';
import {
  askTheMatch,
  createPrediction,
  getChatMessages,
  getLeaderboard,
  getMatchBalls,
  getMyPredictions,
  listMatches,
  postChatMessage,
  simulateBall,
} from '../controllers/matchController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { createUserRateLimiter } from '../middleware/rateLimiter.js';

const router = Router();

const chatRateLimiter = createUserRateLimiter({ maxRequests: 5, windowMs: 10_000 });

router.get('/', listMatches);
router.get('/:id/balls', getMatchBalls);
router.post('/:id/predictions', requireAuth, createPrediction);
router.get('/:id/predictions/me', requireAuth, getMyPredictions);
router.get('/:id/leaderboard', getLeaderboard);
router.get('/:id/chat', getChatMessages);
router.post('/:id/chat', requireAuth, chatRateLimiter, postChatMessage);
router.post('/:id/ask', askTheMatch);
router.post('/:id/simulate', requireAuth, requireRole('admin'), simulateBall);

export default router;
