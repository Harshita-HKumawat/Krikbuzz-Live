import { env } from '../config/env.js';

const GEMINI_TIMEOUT_MS = 6000;

// Deterministic moderation safety net when Gemini API key is absent or unavailable
const BLOCKED_PATTERNS = [
  /\b(idiot|moron|stupid|loser|scam|trash|pathetic|shut\s*up)\b/i,
  /\b(hate\s+you|kill\s+yourself|die\b|kys)\b/i,
  /\b(f+u+c+k+|s+h+i+t+|b+i+t+c+h+|a+s+s+h+o+l+e+|b+a+s+t+a+r+d+|c+u+n+t+|d+i+c+k+|s+l+u+t+)\b/i,
];

function hasValidGeminiKey() {
  return Boolean(
    env.geminiApiKey &&
      env.geminiApiKey.trim().length > 10 &&
      !env.geminiApiKey.includes('your_gemini_api_key')
  );
}

async function callGemini(prompt, { temperature = 0.4, maxOutputTokens = 200 } = {}) {
  if (!hasValidGeminiKey()) {
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      env.geminiModel
    )}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature,
          maxOutputTokens,
        },
      }),
    });

    if (!res.ok) {
      return null;
    }

    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return text || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function buildFallbackCommentary(ball) {
  const { overLabel, bowler, batter, totalRuns, runsOffBat, extraType, isWicket, wicketType } = ball;

  if (isWicket) {
    return `${overLabel} — WICKET! ${bowler} dismisses ${batter} (${wicketType || 'out'})!`;
  }
  if (extraType === 'wide') {
    return `${overLabel} — ${bowler} strays down the line, wide called for ${totalRuns} extra run${totalRuns > 1 ? 's' : ''}.`;
  }
  if (extraType === 'noball') {
    return `${overLabel} — No ball by ${bowler}! ${totalRuns} run${totalRuns > 1 ? 's' : ''} added to the total, free hit territory.`;
  }
  if (extraType === 'bye' || extraType === 'legbye') {
    const label = extraType === 'bye' ? 'bye' : 'leg bye';
    return `${overLabel} — ${totalRuns} ${label}${totalRuns > 1 ? 's' : ''} taken off ${bowler}'s delivery.`;
  }
  if (runsOffBat === 6) {
    return `${overLabel} — SIX! ${batter} launches ${bowler} deep into the stands!`;
  }
  if (runsOffBat === 4) {
    return `${overLabel} — FOUR! Crisp stroke by ${batter} off ${bowler} racing to the rope.`;
  }
  if (runsOffBat === 0) {
    return `${overLabel} — Dot ball! Tight line from ${bowler} keeps ${batter} quiet.`;
  }
  return `${overLabel} — ${batter} works ${bowler} for ${runsOffBat} run${runsOffBat > 1 ? 's' : ''}.`;
}

/**
 * Generates a single-line cricket commentary using ONLY the given delivery data.
 * Never throws; gracefully falls back to deterministic commentary.
 */
export async function generateBallCommentary(ball) {
  const prompt = [
    'You are a crisp T20 cricket commentator. Write EXACTLY ONE short exciting commentary sentence (max 20 words).',
    'Use ONLY the ball data below. Do NOT invent stadium weather, past matches, records, or player career stats.',
    `Ball data: ${JSON.stringify({
      over: ball.overLabel,
      batter: ball.batter,
      bowler: ball.bowler,
      runsOffBat: ball.runsOffBat,
      extraType: ball.extraType,
      extraRuns: ball.extraRuns,
      totalRuns: ball.totalRuns,
      isWicket: ball.isWicket,
      wicketType: ball.wicketType,
      scoreAfter: ball.scoreAfter,
    })}`,
  ].join('\n');

  const geminiText = await callGemini(prompt, { temperature: 0.6, maxOutputTokens: 60 });
  if (geminiText) {
    const singleLine = geminiText.replace(/\s+/g, ' ').replace(/^["']|["']$/g, '').trim();
    if (singleLine.length > 0 && singleLine.length <= 220) {
      return { commentary: singleLine, source: 'gemini' };
    }
  }

  return { commentary: buildFallbackCommentary(ball), source: 'fallback' };
}

/**
 * Moderates fan chat messages via Gemini with deterministic local safety fallback.
 */
export async function moderateChatMessage(message) {
  // Always catch obvious abusive patterns immediately
  const matchedPattern = BLOCKED_PATTERNS.find((re) => re.test(message));
  if (matchedPattern) {
    return {
      allowed: false,
      reason: 'Message violates community guidelines (abusive or profane language).',
      source: 'fallback',
    };
  }

  const prompt = [
    'You are a sports chat moderator. Decide if the following fan message is abusive, hateful, harassing, threatening, sexually explicit, or contains profanity.',
    'Friendly cricket banter and excitement are ALLOWED.',
    'Respond strictly with valid JSON: {"allowed": true|false, "reason": "short reason if blocked, else null"}',
    `Message: ${JSON.stringify(message)}`,
  ].join('\n');

  const raw = await callGemini(prompt, { temperature: 0.0, maxOutputTokens: 80 });
  if (raw) {
    try {
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (typeof parsed.allowed === 'boolean') {
          return {
            allowed: parsed.allowed,
            reason: parsed.allowed ? null : parsed.reason || 'Blocked by AI moderation policy.',
            source: 'gemini',
          };
        }
      }
    } catch {
      // Fall through to safe default
    }
  }

  return {
    allowed: true,
    reason: null,
    source: 'fallback',
  };
}

/**
 * Deterministic grounded fallback when Gemini is unavailable.
 * Strictly answers from stored DB stats or refuses clearly.
 */
function answerFromContextDeterministically(question, ctx) {
  const q = question.toLowerCase();
  const active = ctx.currentInnings;

  if (!active || ctx.totalBallsRecorded === 0) {
    return {
      answer:
        'I cannot answer that yet because no deliveries have been recorded in the database for this match.',
      refused: true,
      source: 'fallback',
    };
  }

  // Explicitly refuse questions about unsupported / external data
  const externalPatterns = [
    /weather|rain|pitch report|umpire|ticket|salary|net worth|career|world cup|ipl|last year|previous match|history|age|wife|born|height/,
  ];
  if (externalPatterns.some((re) => re.test(q))) {
    return {
      answer:
        'I can only answer using statistics currently stored in the match database (scores, overs, run rate, wickets, extras, batters, bowlers, and recent balls). That information is not available in the match database.',
      refused: true,
      source: 'fallback',
    };
  }

  if (q.includes('score') || q.includes('run rate') || q.includes('rr') || q.includes('overs')) {
    return {
      answer: `${ctx.title} — ${active.battingTeam} are ${active.runs}/${active.wickets} in ${active.overs} overs (Run Rate: ${active.runRate}).${
        ctx.target ? ` Target is ${ctx.target}.` : ''
      }`,
      refused: false,
      source: 'fallback',
    };
  }

  if (q.includes('extra') || q.includes('wide') || q.includes('no ball') || q.includes('noball')) {
    const e = active.extras;
    return {
      answer: `Extras in innings ${active.inningsNumber}: ${e.total} total (${e.wides} wides, ${e.noBalls} no-balls, ${e.byes} byes, ${e.legByes} leg-byes).`,
      refused: false,
      source: 'fallback',
    };
  }

  if (q.includes('wicket') || q.includes('bowler') || q.includes('bowling')) {
    const topBowler = [...active.bowlingStats].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
    if (!topBowler) {
      return {
        answer: 'No bowling figures are recorded yet in the database.',
        refused: true,
        source: 'fallback',
      };
    }
    return {
      answer: `Current bowler: ${active.currentBowler}. Leading wicket-taker this innings: ${topBowler.name} with ${topBowler.wickets} wicket(s) for ${topBowler.runs} run(s) in ${topBowler.overs} overs.`,
      refused: false,
      source: 'fallback',
    };
  }

  if (
    q.includes('batter') ||
    q.includes('batsman') ||
    q.includes('top scorer') ||
    q.includes('highest') ||
    q.includes('most runs') ||
    q.includes('six') ||
    q.includes('four') ||
    q.includes('batting')
  ) {
    const topBatter = [...active.battingStats].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
    if (!topBatter) {
      return {
        answer: 'No batting figures are recorded yet in the database.',
        refused: true,
        source: 'fallback',
      };
    }
    return {
      answer: `Top scorer in innings ${active.inningsNumber}: ${topBatter.name} with ${topBatter.runs} (${topBatter.balls} balls, ${topBatter.fours} fours, ${topBatter.sixes} sixes). Currently batting: ${active.currentStriker} and ${active.currentNonStriker}.`,
      refused: false,
      source: 'fallback',
    };
  }

  if (q.includes('last') || q.includes('recent')) {
    const recent = ctx.recentBalls
      .slice(0, 6)
      .map((b) => `${b.overLabel}: ${b.totalRuns}${b.isWicket ? 'W' : ''}`)
      .join(', ');
    return {
      answer: `Most recent deliveries: ${recent}. Current score: ${active.battingTeam} ${active.runs}/${active.wickets} (${active.overs} ov).`,
      refused: false,
      source: 'fallback',
    };
  }

  if (q.includes('who is winning') || q.includes('result') || q.includes('status') || q.includes('target')) {
    if (ctx.status === 'completed' && ctx.resultText) {
      return { answer: `Match completed: ${ctx.resultText}`, refused: false, source: 'fallback' };
    }
    return {
      answer: `Match status: ${ctx.status}. ${active.battingTeam} ${active.runs}/${active.wickets} in ${active.overs} overs (RR ${active.runRate})${
        ctx.target ? `, chasing ${ctx.target}` : ''
      }.`,
      refused: false,
      source: 'fallback',
    };
  }

  return {
    answer:
      'I cannot verify that specific question from the stored match database. Try asking about the live score, run rate, top scorer, leading bowler, extras, wickets, or recent deliveries.',
    refused: true,
    source: 'fallback',
  };
}

/**
 * Answers user questions strictly grounded in stored MongoDB match statistics.
 */
export async function answerMatchQuestion(question, matchContext) {
  const prompt = [
    'You are "Ask the Match", a strict factual cricket stats assistant.',
    'RULES:',
    '1. Answer ONLY using the JSON match data provided below.',
    '2. NEVER invent, guess, or extrapolate any number, statistic, player career fact, weather, pitch report, or historical record.',
    '3. If the provided JSON does NOT contain the answer, respond starting with "REFUSE:" followed by a brief polite explanation that the database does not have that information.',
    '4. Keep answers concise (1-3 sentences).',
    `Question: ${question}`,
    `Stored Match Database Snapshot: ${JSON.stringify(matchContext)}`,
  ].join('\n');

  const geminiText = await callGemini(prompt, { temperature: 0.1, maxOutputTokens: 200 });
  if (geminiText) {
    const cleaned = geminiText.trim();
    if (cleaned.toUpperCase().startsWith('REFUSE:')) {
      return {
        answer: cleaned.slice(7).trim() || 'The match database does not contain that information.',
        refused: true,
        source: 'gemini',
      };
    }
    return {
      answer: cleaned,
      refused: false,
      source: 'gemini',
    };
  }

  return answerFromContextDeterministically(question, matchContext);
}
