import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  buildPromoteStepArgs,
  promoteMeetingNextStepToTask,
} from "@/lib/meetings/meeting-next-step-tasks";

describe("buildPromoteStepArgs (responsável vai ao RPC; o SQL só insere com rc=1)", () => {
  it("interno: responsável como parâmetro e fallback com nota", () => {
    const a = buildPromoteStepArgs("Fazer X", { id: "p1", name: "Ana", kind: "internal" });
    expect(a.assigneePersonId).toBe("p1");
    expect(a.title).toBe("Fazer X");
    expect(a.assigneeSkippedExternal).toBe(false);
    // curto (<=200): título carrega o texto com a nota e a descrição fica nula, como hoje
    expect(a.fallbackTitle).toBe("Fazer X\n\nResponsável: Ana (cliente)");
    expect(a.fallbackDescription).toBeNull();
  });

  it("externo: nota no corpo e nenhum responsável a inserir", () => {
    const a = buildPromoteStepArgs("Fazer X", { id: "p2", name: "André", kind: "external" });
    expect(a.assigneePersonId).toBeNull();
    expect(a.fallbackTitle).toBeNull();
    expect(a.assigneeSkippedExternal).toBe(true);
    expect(a.title).toContain("Responsável: André (cliente)");
  });

  it("sem responsável: nada de responsável nem fallback", () => {
    const a = buildPromoteStepArgs("Fazer X", null);
    expect(a.assigneePersonId).toBeNull();
    expect(a.fallbackTitle).toBeNull();
    expect(a.description).toBeNull();
  });
});

function fakeSupabase(rpcData: unknown) {
  const rpc = vi.fn().mockResolvedValue({ data: rpcData, error: null });
  return { rpc } as unknown as Parameters<typeof promoteMeetingNextStepToTask>[0] & {
    rpc: typeof rpc;
  };
}

const base = {
  nextStepId: "s1",
  meetingId: "m1",
  operationId: "o1",
  description: "Fazer X",
  dueDate: null,
  assigneePersonId: null,
  explicitFrenteId: "f1",
  existingTaskId: null,
};

describe("promoteMeetingNextStepToTask via RPC único", () => {
  it("faz UMA chamada promote_step com caller e textos calculados no TS", async () => {
    const sb = fakeSupabase({ ok: true, task_id: "t1", frente_id: "f1", assignee_skipped: false });
    const r = await promoteMeetingNextStepToTask(sb, base);
    expect(r).toEqual({ ok: true, taskId: "t1", frenteId: "f1", assigneeSkippedExternal: false });
    expect(sb.rpc).toHaveBeenCalledTimes(1);
    expect(sb.rpc).toHaveBeenCalledWith(
      "promote_step",
      expect.objectContaining({ p_step: "s1", p_caller: "legado", p_explicit_frente: "f1", p_title: "Fazer X" }),
    );
  });

  it("perdedor (already_linked) mantém a recusa existente", async () => {
    const sb = fakeSupabase({ ok: false, reason: "already_linked" });
    expect(await promoteMeetingNextStepToTask(sb, base)).toEqual({ ok: false, reason: "already_linked" });
  });

  it("ponte_divergente vira already_linked (sem motivo novo)", async () => {
    const sb = fakeSupabase({ ok: false, reason: "ponte_divergente" });
    expect(await promoteMeetingNextStepToTask(sb, base)).toEqual({ ok: false, reason: "already_linked" });
  });

  it("rx_tarefa_alheia vira already_linked (sem motivo novo no TS)", async () => {
    const sb = fakeSupabase({ ok: false, reason: "rx_tarefa_alheia" });
    expect(await promoteMeetingNextStepToTask(sb, base)).toEqual({ ok: false, reason: "already_linked" });
  });
  it("frente ambígua preserva o motivo", async () => {
    const sb = fakeSupabase({ ok: false, reason: "ambiguous_frente" });
    expect(await promoteMeetingNextStepToTask(sb, base)).toEqual({ ok: false, reason: "ambiguous_frente" });
  });

  it("passo já ligado não chama o RPC", async () => {
    const sb = fakeSupabase({});
    const r = await promoteMeetingNextStepToTask(sb, { ...base, existingTaskId: "t0" });
    expect(r).toEqual({ ok: false, reason: "already_linked" });
    expect(sb.rpc).not.toHaveBeenCalled();
  });
});

describe("migration 20261208030000 (regra rc=1 → responsável, sem SECURITY DEFINER)", () => {
  const sql = readFileSync(
    join(process.cwd(), "supabase/migrations/20261208030000_meeting_step_promotion_reservation.sql"),
    "utf8",
  );
  const code = sql
    .split("\n")
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n");

  it("não usa SECURITY DEFINER", () => {
    expect(code).not.toMatch(/SECURITY\s+DEFINER/i);
    expect(code.match(/SECURITY INVOKER/g)?.length).toBeGreaterThanOrEqual(6);
  });

  it("INSERT em task_assignees só existe em create_reserved_task, sob IF rc = 1, com ON CONFLICT DO NOTHING", () => {
    const inserts = code.match(/INSERT INTO public\.task_assignees/g) ?? [];
    expect(inserts).toHaveLength(1);
    const idx = code.indexOf("INSERT INTO public.task_assignees");
    const fnStart = code.lastIndexOf("CREATE OR REPLACE FUNCTION", idx);
    expect(code.slice(fnStart, fnStart + 80)).toContain("public.create_reserved_task");
    const guard = code.lastIndexOf("IF rc = 1", idx);
    expect(guard).toBeGreaterThan(fnStart);
    expect(code.slice(idx, idx + 200)).toMatch(/ON CONFLICT DO NOTHING/);
  });

  it("vínculo condicionado a task_id nulo ou ao mesmo valor", () => {
    expect(code).toMatch(/SET task_id = r\.task_id WHERE id = p_step AND \(task_id IS NULL OR task_id = r\.task_id\)/);
  });

  it("TTL vem da configuração (300)", () => {
    expect(code).toMatch(/'reservation_ttl_seconds', '300'/);
    expect(code).toMatch(/now\(\) \+ public\.promotion_reservation_ttl\(\)/);
  });

  // WARN-1: REVOKE explícito de authenticated ANTES de qualquer GRANT, nas duas tabelas novas.
  for (const tabela of ["promotion_reservation_config", "meeting_step_promotion_reservations"]) {
    it(`${tabela}: REVOKE ALL de PUBLIC, anon e authenticated antes de qualquer GRANT`, () => {
      const revoke = code.search(
        new RegExp(`REVOKE ALL ON public\\.${tabela} FROM PUBLIC, anon, authenticated;`),
      );
      expect(revoke).toBeGreaterThan(-1);
      const primeiroGrant = code.search(new RegExp(`GRANT [^;]* ON public\\.${tabela} TO`));
      expect(primeiroGrant).toBeGreaterThan(revoke);
    });
  }

  it("privilégio mínimo: config só SELECT; reservas SELECT + INSERT/UPDATE por coluna; nunca DELETE/TRUNCATE/TRIGGER/REFERENCES", () => {
    const grants = code.match(/^GRANT [^;]* ON public\.(promotion_reservation_config|meeting_step_promotion_reservations) TO [^;]*;/gm) ?? [];
    expect(grants.sort()).toEqual(
      [
        "GRANT SELECT ON public.promotion_reservation_config TO authenticated;",
        "GRANT SELECT ON public.meeting_step_promotion_reservations TO authenticated;",
        "GRANT INSERT (step_id, gen, frente_id, expires_at) ON public.meeting_step_promotion_reservations TO authenticated;",
        "GRANT UPDATE (state, closed_at, closed_reason) ON public.meeting_step_promotion_reservations TO authenticated;",
      ].sort(),
    );
    expect(code).not.toMatch(/GRANT [^;]*(DELETE|TRUNCATE|TRIGGER|REFERENCES|ALL)[^;]* ON public\.(promotion_reservation_config|meeting_step_promotion_reservations)/i);
    expect(code).not.toMatch(/GRANT [^;]* TO [^;]*\banon\b/i);
  });

  it("funções: EXECUTE só para authenticated (revogado de PUBLIC e anon)", () => {
    expect(code.match(/GRANT EXECUTE ON FUNCTION [^;]* TO authenticated;/g)).toHaveLength(6);
    expect(code.match(/REVOKE ALL ON FUNCTION [^;]* FROM PUBLIC, anon;/g)).toHaveLength(6);
    expect(code).not.toMatch(/GRANT EXECUTE[^;]* TO [^;]*\b(anon|PUBLIC)\b/);
  });

  // WARN-2: escrita direta nas reservas.
  it("INSERT e UPDATE: WITH CHECK exige frente_id da mesma operação do passo", () => {
    const checks = code.match(/WITH CHECK \([\s\S]*?\)\);/g) ?? [];
    expect(checks).toHaveLength(2);
    for (const c of checks) {
      expect(c).toMatch(/JOIN public\.frentes f ON f\.id = meeting_step_promotion_reservations\.frente_id AND f\.operation_id = m\.operation_id/);
      expect(c).toMatch(/WHERE s\.id = meeting_step_promotion_reservations\.step_id/);
      expect(c).toMatch(/can_see_operation\(m\.operation_id\)/);
    }
  });

  // Captura de nome: meeting_agenda_next_steps também tem frente_id; "frente_id"/"step_id" soltos dentro da
  // subconsulta de política não podem existir (resolveriam para s.frente_id, a coluna do passo).
  it("políticas: nenhuma coluna da reserva sem qualificação dentro das subconsultas (frente_id/step_id)", () => {
    const policies = code.split(/(?=CREATE POLICY )/).slice(1).map((x) => x.split(/\n\n/)[0] ?? "");
    const doReserva = policies.filter((x) => /ON public\.meeting_step_promotion_reservations\b/.test(x));
    expect(doReserva).toHaveLength(3);
    for (const p of doReserva) {
      const semComentario = p.replace(/--.*$/gm, "");
      // remove ocorrências qualificadas por tabela/alias (x.coluna) e olha o que sobra
      const solto = semComentario.replace(/\b[a-z_]+\.(frente_id|step_id)\b/g, "");
      expect(solto).not.toMatch(/\b(frente_id|step_id)\b/);
    }
  });

  it("link_reserved_task recusa tarefa alheia (rx_tarefa_alheia) ANTES de gravar o vínculo", () => {
    const ini = code.indexOf("CREATE OR REPLACE FUNCTION public.link_reserved_task");
    const fim = code.indexOf("CREATE OR REPLACE FUNCTION public.promote_step");
    const corpo = code.slice(ini, fim);
    const recusa = corpo.indexOf("'rx_tarefa_alheia'");
    const update = corpo.indexOf("UPDATE public.meeting_agenda_next_steps SET task_id");
    expect(recusa).toBeGreaterThan(-1);
    expect(update).toBeGreaterThan(recusa);
    expect(corpo).toMatch(/t\.source_meeting_id IS DISTINCT FROM s\.meeting_id/);
    expect(corpo).toMatch(/t\.operation_id IS DISTINCT FROM m\.operation_id/);
  });
});
