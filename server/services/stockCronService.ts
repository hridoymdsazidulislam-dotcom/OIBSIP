import cron, { type ScheduledTask } from 'node-cron';
import { env } from '../config/env.ts';
import { dataService, type InventoryRecord } from './dataService.ts';
import { sendEmail } from './emailService.ts';

let scheduledTask: ScheduledTask | null = null;

let lastAlertedSignature = '';

export async function runLowStockCheck(forceNotify = false): Promise<{
  checkedAt: string;
  lowStockItems: InventoryRecord[];
  alertDispatched: boolean;
  emailError?: string;
}> {
  const nowIso = new Date().toISOString();
  const settings = await dataService.getNotificationSettings();
  const inventory = await dataService.listInventory();

  const defaultThreshold = settings?.defaultThreshold || env.lowStockThreshold || 20;
  const lowStockItems = inventory.filter(
    (item) => item.stock < (item.threshold || defaultThreshold)
  );

  await dataService.upsertNotificationSettings({
    lastCheckedAt: nowIso,
  });

  let alertDispatched = false;
  let emailError: string | undefined;
  const alertsEnabled = settings ? settings.lowStockAlertsEnabled : true;
  const targetEmail =
    settings?.adminEmail || env.adminEmail || (await dataService.findFirstAdmin())?.email || '';

  if (lowStockItems.length === 0) {
    lastAlertedSignature = '';
  } else if (alertsEnabled && targetEmail) {
    const currentSignature = lowStockItems
      .map((i) => i.id)
      .sort()
      .join(',');
    const lastSentMs = settings?.lastAlertSentAt
      ? new Date(settings.lastAlertSentAt).getTime()
      : 0;
    const cooldownElapsed = Date.now() - lastSentMs > 30 * 60 * 1000;
    const hasNewLowStockItems = currentSignature !== lastAlertedSignature;

    if (forceNotify || cooldownElapsed || hasNewLowStockItems) {
      const itemLines = lowStockItems
        .map(
          (i) =>
            `• ${i.name} (${i.category}): ${i.stock} ${i.unit} remaining (threshold: ${i.threshold})`
        )
        .join('\n');

      const htmlRows = lowStockItems
        .map(
          (i) =>
            `<tr><td style="padding:6px 12px;border-bottom:1px solid #eee;">${i.name}</td><td style="padding:6px 12px;border-bottom:1px solid #eee;text-transform:capitalize;">${i.category}</td><td style="padding:6px 12px;border-bottom:1px solid #eee;color:#dc2626;font-weight:600;">${i.stock} ${i.unit}</td><td style="padding:6px 12px;border-bottom:1px solid #eee;">${i.threshold}</td></tr>`
        )
        .join('');

      const result = await sendEmail({
        to: targetEmail,
        subject: `PIZZA NOVA Low-Stock Alert: ${lowStockItems.length} ingredient(s) below threshold`,
        type: 'low-stock',
        summary: `${lowStockItems.length} item(s) low: ${lowStockItems
          .map((i) => `${i.name} (${i.stock})`)
          .join(', ')}`,
        text: `Low Stock Alert at PIZZA NOVA:\n\n${itemLines}\n\nPlease restock via the Admin Inventory Console.`,
        html: `
          <div style="font-family:sans-serif;max-width:600px;margin:0 auto;color:#1c1917;">
            <h2 style="color:#e85d24;">PIZZA NOVA — Inventory Low-Stock Alert</h2>
            <p>The following ingredients have fallen below their minimum configured thresholds:</p>
            <table style="width:100%;border-collapse:collapse;margin:16px 0;">
              <thead>
                <tr style="background:#faf8f5;text-align:left;">
                  <th style="padding:8px 12px;">Ingredient</th>
                  <th style="padding:8px 12px;">Category</th>
                  <th style="padding:8px 12px;">Current Stock</th>
                  <th style="padding:8px 12px;">Threshold</th>
                </tr>
              </thead>
              <tbody>${htmlRows}</tbody>
            </table>
            <p style="font-size:13px;color:#57534e;">Automated check completed at ${nowIso}</p>
          </div>
        `,
      });

      if (result.delivered) {
        lastAlertedSignature = currentSignature;
        await dataService.upsertNotificationSettings({
          lastAlertSentAt: nowIso,
        });
        alertDispatched = true;
      } else {
        emailError = result.error;
      }
    }
  }

  return {
    checkedAt: nowIso,
    lowStockItems,
    alertDispatched,
    ...(emailError ? { emailError } : {}),
  };
}

export async function startStockCronJob(overrideSchedule?: string): Promise<void> {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }

  let scheduleExpr = overrideSchedule;
  if (!scheduleExpr) {
    const settings = await dataService.getNotificationSettings();
    scheduleExpr = settings?.cronSchedule || '0 * * * *';
  }

  if (!cron.validate(scheduleExpr)) {
    scheduleExpr = '0 * * * *';
  }

  scheduledTask = cron.schedule(scheduleExpr, async () => {
    try {
      await runLowStockCheck(false);
    } catch (error) {
      console.error('Scheduled low-stock check failed:', error);
    }
  });
}

export function stopStockCronJob(): void {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
}
