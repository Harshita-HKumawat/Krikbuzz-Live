import mongoose from 'mongoose';

const predictionSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, required: true },
    innings: { type: Number, required: true },
    // 1-indexed over number being predicted
    over: { type: Number, required: true },
    bucket: {
      type: String,
      enum: ['0-5', '6-10', '11+'],
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'scored'],
      default: 'pending',
    },
    actualRuns: { type: Number, default: null },
    actualBucket: { type: String, default: null },
    points: { type: Number, default: 0 },
    scoredAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Enforce one prediction per fan per innings and over
predictionSchema.index(
  { matchId: 1, userId: 1, innings: 1, over: 1 },
  { unique: true }
);
predictionSchema.index({ matchId: 1, innings: 1, over: 1, status: 1 });
predictionSchema.index({ matchId: 1, status: 1, points: -1 });

export const Prediction = mongoose.model('Prediction', predictionSchema);
