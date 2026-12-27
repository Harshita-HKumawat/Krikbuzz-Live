import { z } from 'zod';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { Prediction } from '../models/Prediction.js';
import { ChatMessage } from '../models/ChatMessage.js';
import { AppError } from '../utils/errors.js';
import { isOverLocked, PREDICTION_BUCKETS } from '../utils/cricket.js';
import {
  applyDelivery,
  buildMatchStatsContext,
  generateRandomDeliveryInput,
  getLeaderboardData,
  getMatchSummaryPayload,
  resetDemoMatch,
} from '../services/matchService.js';
import { answerMatchQuestion, moderateChatMessage } from '../services/geminiService.js';
import { formatBallPayload, wsHub } from '../services/wsHub.js';

const predictionSchema = z.object({
  innings: z.coerce.number().int().min(1).max(2).optional(),
  over: z.coerce.number().int().min(1).max(50),
  bucket: z.enum(PREDICTION_BUCKETS, {
    errorMap: () => ({ message: 'Bucket must be one of: 0-5, 6-10, 11+' }),
  }),
});

const chatSchema = z.object({
  message: z.string().trim().min(1, 'Message cannot be empty').max(500, 'Message max length is 500 characters'),
});

const askSchema = z.object({
  question: z.string().trim().min(2, 'Question must be at least 2 characters').max(400),
});

const simulateSchema = z
  .object({
    runsOffBat: z.coerce.number().int().min(0).max(6).optional(),
    extraType: z.enum(['none', 'wide', 'noball', 'bye', 'legbye']).optional(),
    extraRuns: z.coerce.number().int().min(0).max(5).optional(),
    isWicket: z.boolean().optional(),
    wicketType: z.enum(['bowled', 'caught', 'lbw', 'stumped', 'run out']).optional(),
    reset: z.boolean().optional(),
  })
  .optional();

export async function listMatches(_req, res, next) {
  try {
    const matches = await Match.find().sort({ createdAt: -1 });
    const payloads = await Promise.all(
      matches.map(async (match) => {
        const activeInn = match.innings.find((i) => i.inningsNumber === match.currentInnings);
        const currentOver = activeInn ? Math.floor(activeInn.legalBalls / 6) + 1 : 1;
        const hasDelivery = activeInn
          ? Boolean(await Ball.exists({ matchId: match.matchId, innings: activeInn.inningsNumber, over: currentOver }))
          : false;
        return getMatchSummaryPayload(match, hasDelivery);
      })
    );

    res.status(200).json({ matches: payloads });
  } catch (err) {
    next(err);
  }
}

export async function getMatchBalls(req, res, next) {
  try {
    const matchId = req.params.id;
    const match = await Match.findOne({ matchId }).select('matchId lastSeq').lean();
    if (!match) {
      throw new AppError(`Match '${matchId}' not found`, 404, 'MATCH_NOT_FOUND');
    }

    const sinceRaw = req.query.since;
    const hasSince = sinceRaw !== undefined && sinceRaw !== '';
    const since = hasSince ? Math.max(0, Number(sinceRaw) || 0) : null;

    const filter = hasSince ? { matchId, seq: { $gt: since } } : { matchId };
    const balls = await Ball.find(filter).sort({ seq: 1 }).lean();

    res.status(200).json({
      matchId,
      since: since ?? 0,
      lastSeq: match.lastSeq,
      count: balls.length,
      balls: balls.map(formatBallPayload),
    });
  } catch (err) {
    next(err);
  }
}

export async function createPrediction(req, res, next) {
  try {
    const matchId = req.params.id;
    const parsed = predictionSchema.parse(req.body);

    const match = await Match.findOne({ matchId });
    if (!match) {
      throw new AppError(`Match '${matchId}' not found`, 404, 'MATCH_NOT_FOUND');
    }
    if (match.status === 'completed') {
      throw new AppError('Predictions are closed because the match is completed.', 409, 'MATCH_COMPLETED');
    }

    const inningsNumber = parsed.innings ?? match.currentInnings;
    if (inningsNumber < match.currentInnings) {
      throw new AppError('Cannot predict for a completed innings.', 409, 'OVER_LOCKED');
    }

    if (parsed.over > match.oversLimit) {
      throw new AppError(`Over must be between 1 and ${match.oversLimit}.`, 400, 'INVALID_OVER');
    }

    const inn = match.innings.find((i) => i.inningsNumber === inningsNumber);
    if (!inn) {
      throw new AppError(`Innings ${inningsNumber} not found.`, 404, 'INNINGS_NOT_FOUND');
    }

    if (inningsNumber === match.currentInnings) {
      const hasDelivery = Boolean(
        await Ball.exists({ matchId, innings: inningsNumber, over: parsed.over })
      );
      if (isOverLocked({ legalBalls: inn.legalBalls, currentOverHasDelivery: hasDelivery }, parsed.over)) {
        throw new AppError(
          `Predictions for over ${parsed.over} are locked because the over has already started.`,
          409,
          'OVER_LOCKED'
        );
      }
    }

    const existing = await Prediction.findOne({
      matchId,
      userId: req.user._id,
      innings: inningsNumber,
      over: parsed.over,
    });
    if (existing) {
      throw new AppError(
        `You have already submitted a prediction for innings ${inningsNumber}, over ${parsed.over}.`,
        409,
        'PREDICTION_EXISTS'
      );
    }

    const prediction = await Prediction.create({
      matchId,
      userId: req.user._id,
      userName: req.user.name,
      innings: inningsNumber,
      over: parsed.over,
      bucket: parsed.bucket,
      status: 'pending',
    });

    res.status(201).json({
      prediction: {
        id: prediction._id.toString(),
        matchId: prediction.matchId,
        innings: prediction.innings,
        over: prediction.over,
        bucket: prediction.bucket,
        status: prediction.status,
        points: prediction.points,
        createdAt: prediction.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getMyPredictions(req, res, next) {
  try {
    const matchId = req.params.id;
    const predictions = await Prediction.find({ matchId, userId: req.user._id })
      .sort({ innings: -1, over: -1 })
      .limit(40)
      .lean();

    res.status(200).json({
      predictions: predictions.map((p) => ({
        id: p._id.toString(),
        matchId: p.matchId,
        innings: p.innings,
        over: p.over,
        bucket: p.bucket,
        status: p.status,
        actualRuns: p.actualRuns,
        actualBucket: p.actualBucket,
        points: p.points,
        createdAt: p.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
}

export async function getLeaderboard(req, res, next) {
  try {
    const matchId = req.params.id;
    const match = await Match.findOne({ matchId }).select('matchId').lean();
    if (!match) {
      throw new AppError(`Match '${matchId}' not found`, 404, 'MATCH_NOT_FOUND');
    }

    const leaderboard = await getLeaderboardData(matchId);
    res.status(200).json({ matchId, leaderboard });
  } catch (err) {
    next(err);
  }
}

export async function getChatMessages(req, res, next) {
  try {
    const matchId = req.params.id;
    const messages = await ChatMessage.find({ matchId, moderationStatus: 'approved' })
      .sort({ createdAt: -1 })
      .limit(60)
      .lean();

    res.status(200).json({
      matchId,
      messages: messages.reverse().map((m) => ({
        id: m._id.toString(),
        matchId: m.matchId,
        userId: m.userId.toString(),
        userName: m.userName,
        userRole: m.userRole,
        message: m.message,
        moderationStatus: m.moderationStatus,
        createdAt: m.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
}

export async function postChatMessage(req, res, next) {
  try {
    const matchId = req.params.id;
    const { message } = chatSchema.parse(req.body);

    const match = await Match.findOne({ matchId }).select('matchId').lean();
    if (!match) {
      throw new AppError(`Match '${matchId}' not found`, 404, 'MATCH_NOT_FOUND');
    }

    const moderation = await moderateChatMessage(message);

    // Persist every message (approved or blocked) for moderation audit trail
    const doc = await ChatMessage.create({
      matchId,
      userId: req.user._id,
      userName: req.user.name,
      userRole: req.user.role,
      message,
      moderationStatus: moderation.allowed ? 'approved' : 'blocked',
      moderationReason: moderation.reason,
      moderationSource: moderation.source,
    });

    if (!moderation.allowed) {
      return res.status(422).json({
        error: moderation.reason || 'Message blocked by moderation policy.',
        code: 'MODERATION_BLOCKED',
        moderationSource: moderation.source,
      });
    }

    const payload = {
      id: doc._id.toString(),
      matchId: doc.matchId,
      userId: doc.userId.toString(),
      userName: doc.userName,
      userRole: doc.userRole,
      message: doc.message,
      moderationStatus: doc.moderationStatus,
      moderationSource: doc.moderationSource,
      createdAt: doc.createdAt,
    };

    wsHub.broadcastChat(matchId, payload);

    res.status(201).json({ chat: payload });
  } catch (err) {
    next(err);
  }
}

export async function askTheMatch(req, res, next) {
  try {
    const matchId = req.params.id;
    const { question } = askSchema.parse(req.body);

    const matchContext = await buildMatchStatsContext(matchId);
    const result = await answerMatchQuestion(question, matchContext);

    res.status(200).json({
      matchId,
      question,
      answer: result.answer,
      refused: result.refused,
      source: result.source,
    });
  } catch (err) {
    next(err);
  }
}

export async function simulateBall(req, res, next) {
  try {
    const matchId = req.params.id;
    const input = simulateSchema.parse(req.body) || {};

    if (input.reset && matchId === 'demo') {
      const resetMatch = await resetDemoMatch();
      return res.status(200).json({
        message: 'Demo match reset successfully.',
        match: getMatchSummaryPayload(resetMatch, false),
      });
    }

    const hasCustomDelivery =
      input.runsOffBat !== undefined ||
      input.extraType !== undefined ||
      input.isWicket !== undefined;

    const deliveryInput = hasCustomDelivery ? input : generateRandomDeliveryInput();
    const { ball, match } = await applyDelivery(matchId, deliveryInput);

    res.status(201).json({
      type: 'ball',
      seq: ball.seq,
      ball: formatBallPayload(ball),
      match,
    });
  } catch (err) {
    next(err);
  }
}
