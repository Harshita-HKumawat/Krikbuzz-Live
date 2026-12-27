import mongoose from 'mongoose';

const batterStatSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    runs: { type: Number, default: 0 },
    balls: { type: Number, default: 0 },
    fours: { type: Number, default: 0 },
    sixes: { type: Number, default: 0 },
    isOut: { type: Boolean, default: false },
    dismissalText: { type: String, default: '' },
  },
  { _id: false }
);

const bowlerStatSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    legalBalls: { type: Number, default: 0 },
    runs: { type: Number, default: 0 },
    wickets: { type: Number, default: 0 },
    wides: { type: Number, default: 0 },
    noBalls: { type: Number, default: 0 },
  },
  { _id: false }
);

const overSummarySchema = new mongoose.Schema(
  {
    over: { type: Number, required: true },
    runs: { type: Number, default: 0 },
    wickets: { type: Number, default: 0 },
    legalBalls: { type: Number, default: 0 },
    completed: { type: Boolean, default: false },
  },
  { _id: false }
);

const fallOfWicketSchema = new mongoose.Schema(
  {
    wicketNumber: { type: Number, required: true },
    score: { type: String, required: true },
    over: { type: String, required: true },
    batter: { type: String, required: true },
  },
  { _id: false }
);

const inningsSchema = new mongoose.Schema(
  {
    inningsNumber: { type: Number, required: true },
    battingTeam: { type: String, required: true },
    bowlingTeam: { type: String, required: true },
    runs: { type: Number, default: 0 },
    wickets: { type: Number, default: 0 },
    legalBalls: { type: Number, default: 0 },
    extras: {
      wides: { type: Number, default: 0 },
      noBalls: { type: Number, default: 0 },
      byes: { type: Number, default: 0 },
      legByes: { type: Number, default: 0 },
      total: { type: Number, default: 0 },
    },
    currentStriker: { type: String, default: '' },
    currentNonStriker: { type: String, default: '' },
    currentBowler: { type: String, default: '' },
    nextBatterIndex: { type: Number, default: 2 },
    battingOrder: [{ type: String }],
    bowlingLineup: [{ type: String }],
    battingStats: [batterStatSchema],
    bowlingStats: [bowlerStatSchema],
    overSummaries: [overSummarySchema],
    fallOfWickets: [fallOfWicketSchema],
  },
  { _id: false }
);

const teamSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    shortName: { type: String, required: true },
    color: { type: String, default: '#10B981' },
  },
  { _id: false }
);

const matchSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    title: { type: String, required: true },
    format: { type: String, default: 'T20' },
    venue: { type: String, default: 'Wankhede Stadium, Mumbai' },
    status: {
      type: String,
      enum: ['upcoming', 'live', 'innings_break', 'completed'],
      default: 'live',
    },
    oversLimit: { type: Number, default: 20 },
    teamA: { type: teamSchema, required: true },
    teamB: { type: teamSchema, required: true },
    currentInnings: { type: Number, default: 1 },
    target: { type: Number, default: null },
    innings: [inningsSchema],
    lastSeq: { type: Number, default: 0 },
    winner: { type: String, default: null },
    resultText: { type: String, default: '' },
  },
  { timestamps: true }
);

matchSchema.index({ status: 1 });

export const Match = mongoose.model('Match', matchSchema);
