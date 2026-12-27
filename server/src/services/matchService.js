import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { Prediction } from '../models/Prediction.js';
import {
  calculateRunRate,
  computeDeliveryTotals,
  formatOvers,
  getNextOpenOver,
  scorePrediction,
} from '../utils/cricket.js';
import { AppError } from '../utils/errors.js';
import { createInitialDemoMatch, DEMO_MATCH_ID } from '../utils/seedData.js';
import { generateBallCommentary } from './geminiService.js';
import { wsHub } from './wsHub.js';

const WICKET_TYPES = ['bowled', 'caught', 'lbw', 'stumped', 'run out'];

// Per-match mutex so concurrent simulate calls never produce duplicate seq numbers
const matchLocks = new Map();

async function withMatchLock(matchId, fn) {
  const prev = matchLocks.get(matchId) || Promise.resolve();
  let release;
  const next = new Promise((resolve) => {
    release = resolve;
  });
  matchLocks.set(matchId, prev.then(() => next));
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (matchLocks.get(matchId) === next) {
      matchLocks.delete(matchId);
    }
  }
}

export async function ensureSeeded() {
  // Seed admin user (never allowed via public signup)
  const existingAdmin = await User.findOne({ email: env.seedAdminEmail.toLowerCase() });
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(env.seedAdminPassword, 10);
    await User.create({
      name: env.seedAdminName,
      email: env.seedAdminEmail.toLowerCase(),
      passwordHash,
      role: 'admin',
    });
  }

  // Seed demo fan user
  const existingFan = await User.findOne({ email: env.seedFanEmail.toLowerCase() });
  if (!existingFan) {
    const passwordHash = await bcrypt.hash(env.seedFanPassword, 10);
    await User.create({
      name: env.seedFanName,
      email: env.seedFanEmail.toLowerCase(),
      passwordHash,
      role: 'fan',
    });
  }

  // Seed demo match
  const existingMatch = await Match.findOne({ matchId: DEMO_MATCH_ID });
  if (!existingMatch) {
    await Match.create(createInitialDemoMatch());
  }
}

export async function getLeaderboardData(matchId) {
  const rows = await Prediction.aggregate([
    { $match: { matchId } },
    {
      $group: {
        _id: '$userId',
        userName: { $last: '$userName' },
        points: { $sum: '$points' },
        totalPredictions: { $sum: 1 },
        scoredPredictions: {
          $sum: { $cond: [{ $eq: ['$status', 'scored'] }, 1, 0] },
        },
        exactHits: {
          $sum: { $cond: [{ $eq: ['$points', 10] }, 1, 0] },
        },
        adjacentHits: {
          $sum: { $cond: [{ $eq: ['$points', 3] }, 1, 0] },
        },
      },
    },
    { $sort: { points: -1, exactHits: -1, userName: 1 } },
    { $limit: 50 },
  ]);

  return rows.map((row, idx) => ({
    rank: idx + 1,
    userId: row._id.toString(),
    userName: row.userName,
    points: row.points,
    totalPredictions: row.totalPredictions,
    scoredPredictions: row.scoredPredictions,
    exactHits: row.exactHits,
    adjacentHits: row.adjacentHits,
  }));
}

export async function scoreOverPredictions(matchId, inningsNumber, overNumber, actualRuns) {
  const pending = await Prediction.find({
    matchId,
    innings: inningsNumber,
    over: overNumber,
    status: 'pending',
  });

  if (pending.length === 0) return 0;

  const now = new Date();
  const bulkOps = pending.map((pred) => {
    const { actualBucket, points } = scorePrediction(pred.bucket, actualRuns);
    return {
      updateOne: {
        filter: { _id: pred._id },
        update: {
          $set: {
            status: 'scored',
            actualRuns,
            actualBucket,
            points,
            scoredAt: now,
          },
        },
      },
    };
  });

  await Prediction.bulkWrite(bulkOps);

  const leaderboard = await getLeaderboardData(matchId);
  wsHub.broadcastLeaderboard(matchId, leaderboard);
  return pending.length;
}

export function getMatchSummaryPayload(matchDoc, currentOverHasDelivery = false) {
  const match = typeof matchDoc.toObject === 'function' ? matchDoc.toObject() : matchDoc;
  const activeInnings =
    match.innings.find((inn) => inn.inningsNumber === match.currentInnings) || match.innings[0];

  const overs = formatOvers(activeInnings?.legalBalls || 0);
  const runRate = calculateRunRate(activeInnings?.runs || 0, activeInnings?.legalBalls || 0);

  const strikerStat = activeInnings?.battingStats.find(
    (b) => b.name === activeInnings.currentStriker
  ) || { name: activeInnings?.currentStriker || '', runs: 0, balls: 0, fours: 0, sixes: 0 };

  const nonStrikerStat = activeInnings?.battingStats.find(
    (b) => b.name === activeInnings.currentNonStriker
  ) || { name: activeInnings?.currentNonStriker || '', runs: 0, balls: 0, fours: 0, sixes: 0 };

  const bowlerStatRaw = activeInnings?.bowlingStats.find(
    (b) => b.name === activeInnings.currentBowler
  ) || { name: activeInnings?.currentBowler || '', legalBalls: 0, runs: 0, wickets: 0, wides: 0, noBalls: 0 };

  const nextOpenOver = activeInnings
    ? getNextOpenOver({
        legalBalls: activeInnings.legalBalls,
        currentOverHasDelivery,
        oversLimit: match.oversLimit,
      })
    : null;

  const currentOverNumber = activeInnings ? Math.floor(activeInnings.legalBalls / 6) + 1 : 1;

  const requiredRunRate =
    match.currentInnings === 2 && match.target && activeInnings
      ? calculateRunRate(
          Math.max(0, match.target - activeInnings.runs),
          Math.max(0, match.oversLimit * 6 - activeInnings.legalBalls)
        )
      : null;

  return {
    matchId: match.matchId,
    title: match.title,
    format: match.format,
    venue: match.venue,
    status: match.status,
    oversLimit: match.oversLimit,
    teamA: match.teamA,
    teamB: match.teamB,
    currentInnings: match.currentInnings,
    target: match.target,
    lastSeq: match.lastSeq,
    winner: match.winner,
    resultText: match.resultText,
    score: {
      battingTeam: activeInnings?.battingTeam || match.teamA.shortName,
      bowlingTeam: activeInnings?.bowlingTeam || match.teamB.shortName,
      runs: activeInnings?.runs || 0,
      wickets: activeInnings?.wickets || 0,
      legalBalls: activeInnings?.legalBalls || 0,
      overs,
      runRate,
      requiredRunRate,
      extras: activeInnings?.extras || { wides: 0, noBalls: 0, byes: 0, legByes: 0, total: 0 },
    },
    currentBatters: [
      { ...strikerStat, isOnStrike: true },
      { ...nonStrikerStat, isOnStrike: false },
    ],
    currentBowler: {
      ...bowlerStatRaw,
      overs: formatOvers(bowlerStatRaw.legalBalls || 0),
      economy: calculateRunRate(bowlerStatRaw.runs || 0, bowlerStatRaw.legalBalls || 0),
    },
    currentOverNumber,
    nextOpenOver,
    inningsSummaries: match.innings.map((inn) => ({
      inningsNumber: inn.inningsNumber,
      battingTeam: inn.battingTeam,
      bowlingTeam: inn.bowlingTeam,
      runs: inn.runs,
      wickets: inn.wickets,
      legalBalls: inn.legalBalls,
      overs: formatOvers(inn.legalBalls),
      runRate: calculateRunRate(inn.runs, inn.legalBalls),
      extras: inn.extras,
    })),
    overSummaries: activeInnings?.overSummaries?.slice(-8) || [],
    fallOfWickets: activeInnings?.fallOfWickets || [],
    updatedAt: match.updatedAt,
  };
}

function getOrCreateBatterStat(inn, name) {
  let stat = inn.battingStats.find((b) => b.name === name);
  if (!stat) {
    stat = { name, runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, dismissalText: '' };
    inn.battingStats.push(stat);
    stat = inn.battingStats[inn.battingStats.length - 1];
  }
  return stat;
}

function getOrCreateBowlerStat(inn, name) {
  let stat = inn.bowlingStats.find((b) => b.name === name);
  if (!stat) {
    stat = { name, legalBalls: 0, runs: 0, wickets: 0, wides: 0, noBalls: 0 };
    inn.bowlingStats.push(stat);
    stat = inn.bowlingStats[inn.bowlingStats.length - 1];
  }
  return stat;
}

function getOrCreateOverSummary(inn, overNumber) {
  let summary = inn.overSummaries.find((o) => o.over === overNumber);
  if (!summary) {
    summary = { over: overNumber, runs: 0, wickets: 0, legalBalls: 0, completed: false };
    inn.overSummaries.push(summary);
    summary = inn.overSummaries[inn.overSummaries.length - 1];
  }
  return summary;
}

/**
 * Generates a realistic random T20 delivery input.
 */
export function generateRandomDeliveryInput() {
  const r = Math.random();
  if (r < 0.24) return { runsOffBat: 0, extraType: 'none', extraRuns: 0, isWicket: false };
  if (r < 0.56) return { runsOffBat: 1, extraType: 'none', extraRuns: 0, isWicket: false };
  if (r < 0.69) return { runsOffBat: 2, extraType: 'none', extraRuns: 0, isWicket: false };
  if (r < 0.72) return { runsOffBat: 3, extraType: 'none', extraRuns: 0, isWicket: false };
  if (r < 0.82) return { runsOffBat: 4, extraType: 'none', extraRuns: 0, isWicket: false };
  if (r < 0.88) return { runsOffBat: 6, extraType: 'none', extraRuns: 0, isWicket: false };
  if (r < 0.92) return { runsOffBat: 0, extraType: 'wide', extraRuns: 1, isWicket: false };
  if (r < 0.945) {
    const batOnNb = Math.random() < 0.35 ? 4 : Math.random() < 0.6 ? 1 : 0;
    return { runsOffBat: batOnNb, extraType: 'noball', extraRuns: 1, isWicket: false };
  }
  if (r < 0.96) return { runsOffBat: 0, extraType: 'legbye', extraRuns: 1, isWicket: false };
  if (r < 0.97) return { runsOffBat: 0, extraType: 'bye', extraRuns: 1, isWicket: false };
  return {
    runsOffBat: 0,
    extraType: 'none',
    extraRuns: 0,
    isWicket: true,
    wicketType: WICKET_TYPES[Math.floor(Math.random() * WICKET_TYPES.length)],
  };
}

/**
 * Resets the demo match cleanly after completion so continuous hackathon demos keep flowing.
 */
export async function resetDemoMatch() {
  await Ball.deleteMany({ matchId: DEMO_MATCH_ID });
  await Prediction.deleteMany({ matchId: DEMO_MATCH_ID });
  const fresh = createInitialDemoMatch();
  const match = await Match.findOneAndUpdate(
    { matchId: DEMO_MATCH_ID },
    { $set: fresh },
    { new: true, upsert: true }
  );
  wsHub.broadcastToMatch(DEMO_MATCH_ID, {
    type: 'match_reset',
    match: getMatchSummaryPayload(match, false),
  });
  return match;
}

/**
 * Applies a single delivery to the match atomically:
 * 1. Updates innings stats, overs, extras, wickets, run rate
 * 2. Persists Ball and Match in MongoDB BEFORE broadcasting
 * 3. Scores predictions if the over ended
 * 4. Broadcasts ball event over WebSocket
 * 5. Triggers non-blocking Gemini AI commentary generation
 */
export async function applyDelivery(matchId, rawInput = {}) {
  return withMatchLock(matchId, async () => {
    let match = await Match.findOne({ matchId });
    if (!match) {
      throw new AppError(`Match '${matchId}' not found`, 404, 'MATCH_NOT_FOUND');
    }

    // If match is completed on demo auto-sim, caller can decide to reset
    if (match.status === 'completed') {
      throw new AppError('Match is already completed', 409, 'MATCH_COMPLETED');
    }

    const inn = match.innings.find((i) => i.inningsNumber === match.currentInnings);
    if (!inn) {
      throw new AppError('Active innings not found', 500, 'INNINGS_MISSING');
    }

    const extraType = ['none', 'wide', 'noball', 'bye', 'legbye'].includes(rawInput.extraType)
      ? rawInput.extraType
      : 'none';

    const computed = computeDeliveryTotals({
      runsOffBat: rawInput.runsOffBat,
      extraType,
      extraRuns: rawInput.extraRuns,
    });

    const isWicket = Boolean(rawInput.isWicket) && extraType !== 'wide' && extraType !== 'noball';
    const wicketType = isWicket ? rawInput.wicketType || 'caught' : null;

    const batterName = inn.currentStriker;
    const nonStrikerName = inn.currentNonStriker;
    const bowlerName = inn.currentBowler;

    // 1-indexed over number this delivery belongs to
    const overNumber = Math.floor(inn.legalBalls / 6) + 1;
    const overSummary = getOrCreateOverSummary(inn, overNumber);

    const batterStat = getOrCreateBatterStat(inn, batterName);
    const bowlerStat = getOrCreateBowlerStat(inn, bowlerName);

    // Update totals
    inn.runs += computed.totalRuns;
    overSummary.runs += computed.totalRuns;

    if (extraType === 'wide') {
      inn.extras.wides += computed.extraRuns;
      inn.extras.total += computed.extraRuns;
      bowlerStat.wides += computed.extraRuns;
      bowlerStat.runs += computed.totalRuns;
    } else if (extraType === 'noball') {
      inn.extras.noBalls += computed.extraRuns;
      inn.extras.total += computed.extraRuns;
      bowlerStat.noBalls += 1;
      bowlerStat.runs += computed.totalRuns;
      batterStat.runs += computed.runsOffBat;
      if (computed.runsOffBat === 4) batterStat.fours += 1;
      if (computed.runsOffBat === 6) batterStat.sixes += 1;
    } else if (extraType === 'bye') {
      inn.extras.byes += computed.extraRuns;
      inn.extras.total += computed.extraRuns;
    } else if (extraType === 'legbye') {
      inn.extras.legByes += computed.extraRuns;
      inn.extras.total += computed.extraRuns;
    } else {
      batterStat.runs += computed.runsOffBat;
      bowlerStat.runs += computed.runsOffBat;
      if (computed.runsOffBat === 4) batterStat.fours += 1;
      if (computed.runsOffBat === 6) batterStat.sixes += 1;
    }

    if (computed.batterBallFaced) {
      batterStat.balls += 1;
    }

    let ballInOver;
    if (computed.isLegal) {
      inn.legalBalls += 1;
      bowlerStat.legalBalls += 1;
      overSummary.legalBalls += 1;
      ballInOver = overSummary.legalBalls;
    } else {
      ballInOver = overSummary.legalBalls;
    }

    const overLabel = computed.isLegal
      ? formatOvers(inn.legalBalls)
      : `${Math.floor(inn.legalBalls / 6)}.${ballInOver}`;

    let dismissedBatter = null;
    if (isWicket) {
      inn.wickets += 1;
      overSummary.wickets += 1;
      dismissedBatter = batterName;
      batterStat.isOut = true;
      batterStat.dismissalText = wicketType;
      if (wicketType !== 'run out') {
        bowlerStat.wickets += 1;
      }
      inn.fallOfWickets.push({
        wicketNumber: inn.wickets,
        score: `${inn.runs}/${inn.wickets}`,
        over: overLabel,
        batter: batterName,
      });

      if (inn.wickets < 10 && inn.nextBatterIndex < inn.battingOrder.length) {
        const nextBatter = inn.battingOrder[inn.nextBatterIndex];
        inn.nextBatterIndex += 1;
        inn.currentStriker = nextBatter;
        getOrCreateBatterStat(inn, nextBatter);
      }
    } else if (computed.rotateStrike) {
      const temp = inn.currentStriker;
      inn.currentStriker = inn.currentNonStriker;
      inn.currentNonStriker = temp;
    }

    const seq = match.lastSeq + 1;
    match.lastSeq = seq;

    const scoreAfter = {
      runs: inn.runs,
      wickets: inn.wickets,
      overs: formatOvers(inn.legalBalls),
      legalBalls: inn.legalBalls,
      runRate: calculateRunRate(inn.runs, inn.legalBalls),
    };

    const overCompleted = computed.isLegal && inn.legalBalls % 6 === 0;
    const completedOverRuns = overSummary.runs;

    if (overCompleted) {
      overSummary.completed = true;
      // Rotate strike at end of over
      const temp = inn.currentStriker;
      inn.currentStriker = inn.currentNonStriker;
      inn.currentNonStriker = temp;

      // Rotate bowler from lineup
      const nextBowler = inn.bowlingLineup[overNumber % inn.bowlingLineup.length];
      inn.currentBowler = nextBowler;
      getOrCreateBowlerStat(inn, nextBowler);
    }

    // Check innings / match completion
    const allOut = inn.wickets >= 10;
    const oversFinished = inn.legalBalls >= match.oversLimit * 6;
    const chasedTarget = match.currentInnings === 2 && match.target && inn.runs >= match.target;

    let inningsEnded = false;
    if (match.currentInnings === 1 && (allOut || oversFinished)) {
      match.target = inn.runs + 1;
      match.currentInnings = 2;
      match.status = 'live';
      inningsEnded = true;
    } else if (match.currentInnings === 2 && (allOut || oversFinished || chasedTarget)) {
      match.status = 'completed';
      inningsEnded = true;
      if (chasedTarget) {
        const wicketsLeft = 10 - inn.wickets;
        match.winner = inn.battingTeam;
        match.resultText = `${inn.battingTeam} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'}`;
      } else if (inn.runs < match.target - 1) {
        const margin = match.target - 1 - inn.runs;
        match.winner = inn.bowlingTeam;
        match.resultText = `${inn.bowlingTeam} won by ${margin} run${margin === 1 ? '' : 's'}`;
      } else {
        match.winner = 'TIE';
        match.resultText = 'Match Tied!';
      }
    }

    // 1. PERSIST Ball & Match FIRST before any broadcast
    const ballDoc = await Ball.create({
      matchId,
      seq,
      innings: inn.inningsNumber,
      over: overNumber,
      ballInOver,
      overLabel,
      isLegal: computed.isLegal,
      runsOffBat: computed.runsOffBat,
      extraType,
      extraRuns: computed.extraRuns,
      totalRuns: computed.totalRuns,
      isWicket,
      wicketType,
      dismissedBatter,
      batter: batterName,
      nonStriker: nonStrikerName,
      bowler: bowlerName,
      scoreAfter,
      commentary: '',
      commentarySource: 'pending',
    });

    match.markModified('innings');
    await match.save();

    // 2. Score predictions if the over ended (or innings ended mid-over)
    if (overCompleted || (inningsEnded && overSummary.legalBalls > 0)) {
      await scoreOverPredictions(matchId, inn.inningsNumber, overNumber, completedOverRuns);
    }

    const currentOverHasDelivery = !overCompleted && !inningsEnded;
    const summary = getMatchSummaryPayload(match, currentOverHasDelivery);

    // 3. BROADCAST immediately after persistence (never blocked by AI)
    wsHub.broadcastBall(matchId, ballDoc, summary);

    // 4. Fire-and-forget non-blocking AI commentary generation
    generateAndAttachCommentary(ballDoc).catch((err) => {
      console.error('[AI Commentary] Non-blocking update error:', err.message);
    });

    return { ball: ballDoc, match: summary };
  });
}

async function generateAndAttachCommentary(ballDoc) {
  const { commentary, source } = await generateBallCommentary(ballDoc);
  await Ball.updateOne(
    { _id: ballDoc._id },
    { $set: { commentary, commentarySource: source } }
  );
  wsHub.broadcastCommentary(ballDoc.matchId, ballDoc.seq, commentary, source);
}

/**
 * Builds a verified factual snapshot from MongoDB for the Ask the Match endpoint.
 */
export async function buildMatchStatsContext(matchId) {
  const match = await Match.findOne({ matchId }).lean();
  if (!match) {
    throw new AppError(`Match '${matchId}' not found`, 404, 'MATCH_NOT_FOUND');
  }

  const totalBallsRecorded = await Ball.countDocuments({ matchId });
  const recentBalls = await Ball.find({ matchId })
    .sort({ seq: -1 })
    .limit(12)
    .select('seq innings overLabel batter bowler runsOffBat extraType extraRuns totalRuns isWicket wicketType commentary -_id')
    .lean();

  const active =
    match.innings.find((inn) => inn.inningsNumber === match.currentInnings) || match.innings[0];

  return {
    matchId: match.matchId,
    title: match.title,
    venue: match.venue,
    format: match.format,
    status: match.status,
    oversLimit: match.oversLimit,
    target: match.target,
    winner: match.winner,
    resultText: match.resultText,
    totalBallsRecorded,
    currentInnings: active
      ? {
          inningsNumber: active.inningsNumber,
          battingTeam: active.battingTeam,
          bowlingTeam: active.bowlingTeam,
          runs: active.runs,
          wickets: active.wickets,
          overs: formatOvers(active.legalBalls),
          legalBalls: active.legalBalls,
          runRate: calculateRunRate(active.runs, active.legalBalls),
          extras: active.extras,
          currentStriker: active.currentStriker,
          currentNonStriker: active.currentNonStriker,
          currentBowler: active.currentBowler,
          battingStats: active.battingStats,
          bowlingStats: active.bowlingStats.map((b) => ({
            ...b,
            overs: formatOvers(b.legalBalls),
            economy: calculateRunRate(b.runs, b.legalBalls),
          })),
          fallOfWickets: active.fallOfWickets,
          overSummaries: active.overSummaries.slice(-10),
        }
      : null,
    recentBalls,
  };
}
