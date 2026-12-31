import { NextResponse } from "next/server";
import { sendTaskWhatsAppChargeAction } from "@/lib/actions/task-whatsapp";

type RouteContext = { params: Promise<{ tid: string }> };

/** POST — dispara template `deliveryos_cobranca_tarefa` para responsáveis da tarefa. */
export async function POST(
  request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  const { tid: taskId } = await context.params;
  let assigneePersonId: string | undefined;
  try {
    const body = (await request.json()) as { assignee_person_id?: string };
    if (typeof body.assignee_person_id === "string") {
      assigneePersonId = body.assignee_person_id.trim() || undefined;
    }
  } catch {
    // corpo vazio é válido (todos os responsáveis)
  }

  const result = await sendTaskWhatsAppChargeAction(taskId, assigneePersonId);
  if (!result.ok) {
    const status =
      result.code === "unauthenticated"
        ? 401
        : result.code === "not_found"
          ? 404
          : result.code === "forbidden" || result.code === "no_assignee"
            ? 400
            : 502;
    return NextResponse.json(
      { ok: false, error: result.error, code: result.code },
      { status },
    );
  }
  return NextResponse.json({ ok: true, data: result.data });
}