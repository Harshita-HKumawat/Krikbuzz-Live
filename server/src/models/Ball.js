import mongoose from 'mongoose';

const ballSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true },
    seq: { type: Number, required: true },
    innings: { type: Number, required: true },
    // 1-indexed over number (e.g., over 1 = 0.1..0.6, over 2 = 1.1..1.6)
    over: { type: Number, required: true },
    ballInOver: { type: Number, required: true },
    overLabel: { type: String, required: true },
    isLegal: { type: Boolean, required: true },
    runsOffBat: { type: Number, default: 0 },
    extraType: {
      type: String,
      enum: ['none', 'wide', 'noball', 'bye', 'legbye'],
      default: 'none',
    },
    extraRuns: { type: Number, default: 0 },
    totalRuns: { type: Number, required: true },
    isWicket: { type: Boolean, default: false },
    wicketType: { type: String, default: null },
    dismissedBatter: { type: String, default: null },
    batter: { type: String, required: true },
    nonStriker: { type: String, default: '' },
    bowler: { type: String, required: true },
    scoreAfter: {
      runs: { type: Number, required: true },
      wickets: { type: Number, required: true },
      overs: { type: String, required: true },
      legalBalls: { type: Number, required: true },
      runRate: { type: Number, required: true },
    },
    commentary: { type: String, default: '' },
    commentarySource: {
      type: String,
      enum: ['gemini', 'fallback', 'pending'],
      default: 'pending',
    },
  },
  {
    timestamps: true,
  }
);

ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index({ matchId: 1, innings: 1, over: 1 });
ballSchema.index({ matchId: 1, createdAt: -1 });

export const Ball = mongoose.model('Ball', ballSchema);
