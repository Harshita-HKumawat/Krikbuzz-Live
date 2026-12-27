import mongoose from 'mongoose';

const chatMessageSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, required: true },
    userRole: { type: String, enum: ['fan', 'admin'], default: 'fan' },
    message: { type: String, required: true, trim: true, maxlength: 500 },
    moderationStatus: {
      type: String,
      enum: ['approved', 'blocked'],
      default: 'approved',
    },
    moderationReason: { type: String, default: null },
    moderationSource: {
      type: String,
      enum: ['gemini', 'fallback'],
      default: 'fallback',
    },
  },
  { timestamps: true }
);

chatMessageSchema.index({ matchId: 1, moderationStatus: 1, createdAt: -1 });
chatMessageSchema.index({ userId: 1, createdAt: -1 });

export const ChatMessage = mongoose.model('ChatMessage', chatMessageSchema);
