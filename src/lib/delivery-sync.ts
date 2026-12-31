import { getArteloOrderStatus } from "@/lib/artelo";
import { listJobs, readJob, withJobLock, writeJob } from "@/lib/jobs";

/**
 * For live Artelo orders, poll the order status during the daily cron. Once Artelo reports
 * Delivered, record deliveredAt; purgeExpiredCustomerFiles then deletes customer photos
 * 30 days after that timestamp. Test/mock orders are skipped.
 */
export async function syncDeliveredOrders(
  fetchImpl: typeof fetch = fetch,
  now = new Date(),
): Promise<{ checked: number; delivered: number; errors: number }> {
  let checked = 0;
  let delivered = 0;
  let errors = 0;
  if (!process.env.ARTELO_API_KEY) return { checked, delivered, errors };

  for (const candidate of await listJobs()) {
    if (!candidate.paidAt || candidate.deliveredAt) continue;
    if (candidate.artelo?.mode !== "api" || candidate.artelo.isTestOrder) continue;
    checked += 1;
    try {
      const remote = await getArteloOrderStatus(candidate.artelo.id, fetchImpl);
      if (!remote || remote.id !== candidate.artelo.id) {
        errors += 1;
        continue;
      }
      if (remote.status !== "Delivered") continue;
      const updated = await withJobLock(candidate.id, async () => {
        const fresh = await readJob(candidate.id);
        if (!fresh?.paidAt || fresh.deliveredAt || fresh.artelo?.id !== remote.id ||
            fresh.artelo.mode !== "api" || fresh.artelo.isTestOrder) return false;
        fresh.deliveredAt = now.toISOString();
        fresh.updatedAt = now.toISOString();
        await writeJob(fresh);
        return true;
      });
      if (updated) delivered += 1;
    } catch {
      errors += 1;
      // Only aggregate counts go to cron. Never expose order IDs or provider errors.
    }
  }
  return { checked, delivered, errors };
}
