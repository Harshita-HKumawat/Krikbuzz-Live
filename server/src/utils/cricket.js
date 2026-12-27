export const PREDICTION_BUCKETS = ['0-5', '6-10', '11+'];

/**
 * Formats legal ball count into standard cricket overs notation (e.g., 7 -> "1.1").
 */
export function formatOvers(legalBalls = 0) {
  const safeBalls = Math.max(0, Math.floor(legalBalls));
  const completedOvers = Math.floor(safeBalls / 6);
  const ballsInOver = safeBalls % 6;
  return `${completedOvers}.${ballsInOver}`;
}

/**
 * Calculates run rate (runs per over) rounded to 2 decimal places.
 */
export function calculateRunRate(runs = 0, legalBalls = 0) {
  if (!legalBalls || legalBalls <= 0) return 0;
  return Number(((runs / legalBalls) * 6).toFixed(2));
}

/**
 * Maps an over's total runs to its prediction bucket.
 */
export function getBucketForRuns(runs) {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

/**
 * Scores a fan prediction against actual runs in an over.
 * - Exact bucket match: 10 points
 * - Adjacent bucket match: 3 points
 * - Non-adjacent bucket: 0 points
 */
export function scorePrediction(predictedBucket, actualRuns) {
  const actualBucket = getBucketForRuns(actualRuns);
  const predictedIdx = PREDICTION_BUCKETS.indexOf(predictedBucket);
  const actualIdx = PREDICTION_BUCKETS.indexOf(actualBucket);

  if (predictedIdx === -1 || actualIdx === -1) {
    return { actualBucket, points: 0 };
  }

  const distance = Math.abs(predictedIdx - actualIdx);
  if (distance === 0) return { actualBucket, points: 10 };
  if (distance === 1) return { actualBucket, points: 3 };
  return { actualBucket, points: 0 };
}

/**
 * Determines whether predictions for a given 1-indexed over are locked.
 * An over locks as soon as it has started (any delivery recorded in it) or has already finished.
 */
export function isOverLocked({ legalBalls = 0, currentOverHasDelivery = false }, targetOver) {
  const completedOvers = Math.floor(legalBalls / 6);
  const currentInningsOver = completedOvers + 1;

  if (targetOver < currentInningsOver) return true;
  if (targetOver === currentInningsOver && (legalBalls % 6 > 0 || currentOverHasDelivery)) {
    return true;
  }
  return false;
}

/**
 * Returns the next open (unlocked) 1-indexed over number for predictions.
 */
export function getNextOpenOver({ legalBalls = 0, currentOverHasDelivery = false, oversLimit = 20 }) {
  const completedOvers = Math.floor(legalBalls / 6);
  const currentInningsOver = completedOvers + 1;
  const candidate =
    legalBalls % 6 > 0 || currentOverHasDelivery ? currentInningsOver + 1 : currentInningsOver;
  return candidate <= oversLimit ? candidate : null;
}

/**
 * Computes total runs for a delivery according to cricket scoring rules.
 */
export function computeDeliveryTotals({
  runsOffBat = 0,
  extraType = 'none',
  extraRuns = 0,
}) {
  const safeBat = Math.max(0, Number(runsOffBat) || 0);
  const safeExtra = Math.max(0, Number(extraRuns) || 0);

  if (extraType === 'wide') {
    const appliedExtras = Math.max(1, safeExtra || 1);
    return {
      isLegal: false,
      runsOffBat: 0,
      extraRuns: appliedExtras,
      totalRuns: appliedExtras,
      batterBallFaced: false,
      rotateStrike: (appliedExtras - 1) % 2 === 1,
    };
  }

  if (extraType === 'noball') {
    const appliedExtras = Math.max(1, safeExtra || 1);
    return {
      isLegal: false,
      runsOffBat: safeBat,
      extraRuns: appliedExtras,
      totalRuns: safeBat + appliedExtras,
      batterBallFaced: false,
      rotateStrike: safeBat % 2 === 1,
    };
  }

  if (extraType === 'bye' || extraType === 'legbye') {
    const appliedExtras = Math.max(1, safeExtra || 1);
    return {
      isLegal: true,
      runsOffBat: 0,
      extraRuns: appliedExtras,
      totalRuns: appliedExtras,
      batterBallFaced: true,
      rotateStrike: appliedExtras % 2 === 1,
    };
  }

  return {
    isLegal: true,
    runsOffBat: safeBat,
    extraRuns: 0,
    totalRuns: safeBat,
    batterBallFaced: true,
    rotateStrike: safeBat % 2 === 1,
  };
}
