import mongoose, { type Document, Schema } from 'mongoose';

export interface IEmailLog extends Document {
  to: string;
  subject: string;
  type: 'verification' | 'reset' | 'low-stock' | 'order';
  summary: string;
  sentVia: 'smtp' | 'failed' | 'preview-outbox';
  createdAt: Date;
  updatedAt: Date;
}

const emailLogSchema = new Schema<IEmailLog>(
  {
    to: { type: String, required: true, trim: true },
    subject: { type: String, required: true },
    type: {
      type: String,
      required: true,
      enum: ['verification', 'reset', 'low-stock', 'order'],
    },
    summary: { type: String, required: true },
    sentVia: {
      type: String,
      required: true,
      enum: ['smtp', 'failed', 'preview-outbox'],
    },
  },
  { timestamps: true }
);

export const EmailLogModel =
  mongoose.models.EmailLog || mongoose.model<IEmailLog>('EmailLog', emailLogSchema);
