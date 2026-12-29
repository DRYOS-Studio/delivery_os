import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function canRunLocalPostgres(): boolean {
  try {
    execFileSync("bash", ["-c", "sudo -u postgres psql -tAc 'SELECT 1'"], {
      stdio: "pipe",
    });
    return true;
  } catch {
    return false;
  }
}

const ISOLATED_SCRIPT_MS = 180_000;

describe("client contract gate isolated postgres (integration)", () => {
  it.skipIf(!canRunLocalPostgres())(
    "runs scripts/client-contract-gate-isolated-test.sh",
    () => {
      const script = join(process.cwd(), "scripts/client-contract-gate-isolated-test.sh");
      const out = execFileSync(script, [], {
        encoding: "utf8",
        stdio: ["pipe", "pipe", "pipe"],
        timeout: ISOLATED_SCRIPT_MS,
        env: { ...process.env, FORCE_LOCAL_PG: "1" },
      });
      expect(out).toContain("client-contract-gate isolated test: PASSED");
    },
    ISOLATED_SCRIPT_MS,
  );
});