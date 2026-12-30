// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { measureFloatingNaturalSize } from "@/lib/a11y/measure-floating-natural-size";

describe("measureFloatingNaturalSize", () => {
  it("usa scrollHeight real mesmo com maxHeight menor aplicado", () => {
    const surface = document.createElement("div");
    surface.style.maxHeight = "40px";
    surface.style.overflow = "hidden";
    surface.innerHTML = `
      <ul>
        <li><button type="button">A fazer</button></li>
        <li><button type="button">Em andamento</button></li>
        <li><button type="button">Concluída</button></li>
        <li><button type="button">Bloqueada</button></li>
      </ul>
    `;
    document.body.append(surface);
    Object.defineProperty(surface, "scrollHeight", {
      configurable: true,
      get: () => 128,
    });
    Object.defineProperty(surface, "offsetWidth", {
      configurable: true,
      get: () => 176,
    });
    surface.scrollTop = 24;
    const natural = measureFloatingNaturalSize(surface);
    expect(natural.height).toBe(128);
    expect(natural.width).toBe(176);
    expect(surface.scrollTop).toBe(24);
  });
});