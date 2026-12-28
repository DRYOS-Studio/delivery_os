import { NextResponse } from "next/server";
import { sendPersonOverdueWhatsAppChargeAction } from "@/lib/actions/person-whatsapp";

type RouteContext = { params: Promise<{ personId: string }> };

/** POST — cobrança batch de tarefas atrasadas (1 → cobrança; 2+ → resumo). */
export async function POST(
  _request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  const { personId } = await context.params;
  const result = await sendPersonOverdueWhatsAppChargeAction(personId);
  if (!result.ok) {
    const status =
      result.code === "unauthenticated"
        ? 401
        : result.code === "no_overdue" || result.code === "no_whatsapp"
          ? 400
          : 502;
    return NextResponse.json(
      { ok: false, error: result.error, code: result.code },
      { status },
    );
  }
  return NextResponse.json({ ok: true, data: result.data });
}