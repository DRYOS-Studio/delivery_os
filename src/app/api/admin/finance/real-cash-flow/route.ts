import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/server";
import { loadRealCashFlowSummary } from "@/lib/db/queries/real-cash-flow-summary";

export async function GET(): Promise<NextResponse> {
  try {
    await requireAdmin();
    const summary = await loadRealCashFlowSummary();
    return NextResponse.json({ ok: true, summary });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Não autorizado ou falha ao calcular caixa." },
      { status: 403 },
    );
  }
}