import mongoose, { type Document, Schema } from 'mongoose';

export interface INotificationSettings extends Document {
  adminEmail: string;
  lowStockAlertsEnabled: boolean;
  defaultThreshold: number;
  cronSchedule: string;
  lastCheckedAt: Date | null;
  lastAlertSentAt: Date | null;
}

const notificationSettingsSchema = new Schema<INotificationSettings>(
  {
    adminEmail: { type: String, default: '' },
    lowStockAlertsEnabled: { type: Boolean, default: true },
    defaultThreshold: { type: Number, default: 20, min: 1 },
    cronSchedule: { type: String, default: '0 * * * *' },
    lastCheckedAt: { type: Date, default: null },
    lastAlertSentAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const NotificationSettingsModel =
  mongoose.models.NotificationSettings ||
  mongoose.model<INotificationSettings>('NotificationSettings', notificationSettingsSchema);
