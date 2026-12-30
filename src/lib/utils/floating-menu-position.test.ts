import { describe, expect, it } from "vitest";
import { computeFloatingMenuPosition } from "@/lib/utils/floating-menu-position";

describe("computeFloatingMenuPosition", () => {
  const floating = { width: 160, height: 200 };
  const viewport = { width: 400, height: 800 };

  it("abre abaixo e alinha à esquerda do anchor quando cabe", () => {
    const anchor = { top: 100, left: 40, right: 60, bottom: 120, width: 20 };
    expect(
      computeFloatingMenuPosition({ anchor, floating, viewport }),
    ).toEqual({ top: 124, left: 40 });
  });

  it("alinha pela direita do anchor quando estoura à direita da viewport", () => {
    const anchor = { top: 100, left: 300, right: 320, bottom: 120, width: 20 };
    expect(
      computeFloatingMenuPosition({ anchor, floating, viewport }),
    ).toEqual({ top: 124, left: 160 });
  });

  it("abre acima quando não cabe embaixo", () => {
    const anchor = { top: 700, left: 40, right: 60, bottom: 720, width: 20 };
    expect(
      computeFloatingMenuPosition({ anchor, floating, viewport }),
    ).toEqual({ top: 496, left: 40 });
  });

  it("respeita margem mínima da viewport", () => {
    const anchor = { top: 2, left: 2, right: 22, bottom: 22, width: 20 };
    expect(
      computeFloatingMenuPosition({ anchor, floating, viewport }),
    ).toEqual({ top: 26, left: 8 });
  });
});