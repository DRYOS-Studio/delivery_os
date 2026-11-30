import { createServiceRole } from "../src/lib/db/service-role";
import { backfillCommissionDisbursementsForPaidCharges } from "../src/lib/db/backfill-commission-disbursements";

async function main() {
  const clientId = process.env.CLIENT_ID?.trim() || undefined;
  const limitRaw = process.env.LIMIT?.trim();
  const limit = limitRaw ? Number(limitRaw) : undefined;

  const supabase = createServiceRole();
  const opts: { clientId?: string; limit?: number } = {};
  if (clientId) opts.clientId = clientId;
  if (limit !== undefined && Number.isFinite(limit)) opts.limit = limit;
  const result = await backfillCommissionDisbursementsForPaidCharges(
    supabase,
    opts,
  );

  console.log(JSON.stringify(result, null, 2));
  if (result.errors.length > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});