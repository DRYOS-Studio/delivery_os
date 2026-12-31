import { readdirSync } from "node:fs";
import { join, sep } from "node:path";
import { describe, expect, it } from "vitest";

/** Nomes de segmento dinâmico por nível de URL. Grupos `(x)` não entram na URL. */
function dynamicNamesByLevel(files: string[]): Map<string, Set<string>> {
  const found = new Map<string, Set<string>>();
  for (const file of files) {
    if (!/(^|[\\/])(page|route)\.tsx?$/.test(file)) continue;
    let url = "";
    for (const segment of file.split(sep).slice(0, -1)) {
      if (/^\(.+\)$/.test(segment)) continue;
      if (segment.startsWith("[")) {
        found.set(url, (found.get(url) ?? new Set()).add(segment));
        url += "/[]";
      } else {
        url += `/${segment}`;
      }
    }
  }
  return found;
}

const conflicts = (files: string[]) =>
  [...dynamicNamesByLevel(files)]
    .filter(([, names]) => names.size > 1)
    .map(([url, names]) => `${url}: ${[...names].join(", ")}`);

describe("segmentos dinâmicos do App Router", () => {
  it("detecta nomes diferentes no mesmo nível", () => {
    expect(
      conflicts([
        join("api", "tasks", "[taskId]", "a", "route.ts"),
        join("(app)", "api", "tasks", "[tid]", "b", "route.ts"),
      ]),
    ).toEqual(["/api/tasks: [taskId], [tid]"]);
  });

  it("src/app usa um só nome por nível (o build passa, mas o servidor responde 500)", () => {
    const files = readdirSync(join(process.cwd(), "src/app"), {
      recursive: true,
      encoding: "utf8",
    });
    expect(dynamicNamesByLevel(files).size).toBeGreaterThan(0);
    expect(conflicts(files)).toEqual([]);
  });
});
