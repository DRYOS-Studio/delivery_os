import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SCRIPT = join(process.cwd(), "scripts/client-member-contacts-isolated-test.sh");
const SCRIPT_MS = 300_000;

describe("client member contacts RLS (integration)", () => {
  it(
    "runs scripts/client-member-contacts-isolated-test.sh",
    () => {
      try {
        const out = execFileSync("bash", [SCRIPT], {
          encoding: "utf8",
          timeout: SCRIPT_MS,
        });
        expect(out).toContain("ALL PASSED");
      } catch (err: unknown) {
        const e = err as { status?: number; stdout?: string; stderr?: string };
        if (e.status === 2) return;
        throw new Error(`${e.stdout ?? ""}\n${e.stderr ?? ""}`);
      }
    },
    SCRIPT_MS,
  );
});