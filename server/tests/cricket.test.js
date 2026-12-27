import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateRunRate,
  computeDeliveryTotals,
  formatOvers,
  getBucketForRuns,
  getNextOpenOver,
  isOverLocked,
  scorePrediction,
} from '../src/utils/cricket.js';

test('formatOvers formats legal ball counts accurately', () => {
  assert.equal(formatOvers(0), '0.0');
  assert.equal(formatOvers(1), '0.1');
  assert.equal(formatOvers(5), '0.5');
  assert.equal(formatOvers(6), '1.0');
  assert.equal(formatOvers(13), '2.1');
  assert.equal(formatOvers(120), '20.0');
});

test('calculateRunRate computes runs per over and handles zero balls', () => {
  assert.equal(calculateRunRate(0, 0), 0);
  assert.equal(calculateRunRate(12, 6), 12);
  assert.equal(calculateRunRate(10, 8), 7.5);
  assert.equal(calculateRunRate(15, 7), 12.86);
});

test('getBucketForRuns maps runs to 0-5, 6-10, 11+', () => {
  assert.equal(getBucketForRuns(0), '0-5');
  assert.equal(getBucketForRuns(5), '0-5');
  assert.equal(getBucketForRuns(6), '6-10');
  assert.equal(getBucketForRuns(10), '6-10');
  assert.equal(getBucketForRuns(11), '11+');
  assert.equal(getBucketForRuns(24), '11+');
});

test('scorePrediction awards 10 exact, 3 adjacent, 0 non-adjacent', () => {
  assert.deepEqual(scorePrediction('0-5', 3), { actualBucket: '0-5', points: 10 });
  assert.deepEqual(scorePrediction('6-10', 8), { actualBucket: '6-10', points: 10 });
  assert.deepEqual(scorePrediction('11+', 14), { actualBucket: '11+', points: 10 });

  assert.deepEqual(scorePrediction('0-5', 7), { actualBucket: '6-10', points: 3 });
  assert.deepEqual(scorePrediction('6-10', 4), { actualBucket: '0-5', points: 3 });
  assert.deepEqual(scorePrediction('6-10', 12), { actualBucket: '11+', points: 3 });
  assert.deepEqual(scorePrediction('11+', 9), { actualBucket: '6-10', points: 3 });

  assert.deepEqual(scorePrediction('0-5', 15), { actualBucket: '11+', points: 0 });
  assert.deepEqual(scorePrediction('11+', 2), { actualBucket: '0-5', points: 0 });
});

test('computeDeliveryTotals handles legal, wide, noball, bye, and legbye correctly', () => {
  const normal4 = computeDeliveryTotals({ runsOffBat: 4, extraType: 'none', extraRuns: 0 });
  assert.equal(normal4.isLegal, true);
  assert.equal(normal4.totalRuns, 4);
  assert.equal(normal4.batterBallFaced, true);
  assert.equal(normal4.rotateStrike, false);

  const wide = computeDeliveryTotals({ runsOffBat: 2, extraType: 'wide', extraRuns: 1 });
  assert.equal(wide.isLegal, false);
  assert.equal(wide.runsOffBat, 0);
  assert.equal(wide.extraRuns, 1);
  assert.equal(wide.totalRuns, 1);
  assert.equal(wide.batterBallFaced, false);

  const noball = computeDeliveryTotals({ runsOffBat: 4, extraType: 'noball', extraRuns: 1 });
  assert.equal(noball.isLegal, false);
  assert.equal(noball.runsOffBat, 4);
  assert.equal(noball.extraRuns, 1);
  assert.equal(noball.totalRuns, 5);
  assert.equal(noball.batterBallFaced, false);

  const legbye = computeDeliveryTotals({ runsOffBat: 0, extraType: 'legbye', extraRuns: 2 });
  assert.equal(legbye.isLegal, true);
  assert.equal(legbye.runsOffBat, 0);
  assert.equal(legbye.extraRuns, 2);
  assert.equal(legbye.totalRuns, 2);
  assert.equal(legbye.batterBallFaced, true);
});

test('isOverLocked and getNextOpenOver lock started overs', () => {
  // Before any ball in over 1
  assert.equal(isOverLocked({ legalBalls: 0, currentOverHasDelivery: false }, 1), false);
  assert.equal(getNextOpenOver({ legalBalls: 0, currentOverHasDelivery: false }), 1);

  // After a wide on the very first ball (still 0 legal balls!)
  assert.equal(isOverLocked({ legalBalls: 0, currentOverHasDelivery: true }, 1), true);
  assert.equal(isOverLocked({ legalBalls: 0, currentOverHasDelivery: true }, 2), false);
  assert.equal(getNextOpenOver({ legalBalls: 0, currentOverHasDelivery: true }), 2);

  // Mid over 2
  assert.equal(isOverLocked({ legalBalls: 8, currentOverHasDelivery: true }, 1), true);
  assert.equal(isOverLocked({ legalBalls: 8, currentOverHasDelivery: true }, 2), true);
  assert.equal(isOverLocked({ legalBalls: 8, currentOverHasDelivery: true }, 3), false);
  assert.equal(getNextOpenOver({ legalBalls: 8, currentOverHasDelivery: true }), 3);

  // Exact end of over 1 before over 2 starts
  assert.equal(isOverLocked({ legalBalls: 6, currentOverHasDelivery: false }, 1), true);
  assert.equal(isOverLocked({ legalBalls: 6, currentOverHasDelivery: false }, 2), false);
  assert.equal(getNextOpenOver({ legalBalls: 6, currentOverHasDelivery: false }), 2);
});
