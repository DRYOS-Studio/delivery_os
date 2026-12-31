import { expect } from "vitest";

export type Row = Record<string, unknown>;

/**
 * Banco em memória para testar detectores, dedup e dispatcher reais. Só
 * `notifications_log` aplica filtros; as outras tabelas devolvem tudo.
 */
export const db = {
  frentes: [] as Row[],
  sla_incidents: [] as Row[],
  notifications_log: [] as Row[],
};

const val = (v: unknown) =>
  typeof v === "string" ? new Date(v).getTime() : Number(v);

export function memoryClient() {
  return {
    from(table: keyof typeof db) {
      let rows = [...db[table]];
      const keep = (fn: (r: Row) => boolean) => {
        if (table === "notifications_log") rows = rows.filter(fn);
        return query;
      };
      const query = {
        select: () => query,
        is: () => query,
        eq: (c: string, v: unknown) => keep((r) => r[c] === v),
        in: (c: string, v: unknown[]) => keep((r) => v.includes(r[c])),
        gt: (c: string, v: unknown) => keep((r) => val(r[c]) > val(v)),
        gte: (c: string, v: unknown) => keep((r) => val(r[c]) >= val(v)),
        lt: (c: string, v: unknown) => keep((r) => val(r[c]) < val(v)),
        or: (expr: string) => {
          expect(expr).toBe("response_status.lt.200,response_status.gte.300");
          return keep(
            (r) => val(r.response_status) < 200 || val(r.response_status) >= 300,
          );
        },
        order: (c: string) => {
          rows.sort((a, b) => val(b[c]) - val(a[c]));
          return query;
        },
        limit: (n: number) => {
          rows = rows.slice(0, n);
          return query;
        },
        maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
        insert: async (row: Row) => {
          db[table].push({ id: "log", sent_at: new Date().toISOString(), ...row });
          return { error: null };
        },
        then: (resolve: (v: { data: Row[]; error: null }) => void) =>
          resolve({ data: rows, error: null }),
      };
      return query;
    },
  };
}
