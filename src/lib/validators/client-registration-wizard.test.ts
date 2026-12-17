import { describe, expect, it } from "vitest";
import {
  fieldsForWizardStep,
  firstWizardStepIndexForErrors,
  wizardStepForFieldPath,
  wizardStepsForPersonType,
} from "@/lib/validators/client-registration-wizard";

describe("client registration wizard", () => {
  it("PJ includes legal_rep step with marital status field", () => {
    const steps = wizardStepsForPersonType("pj");
    expect(steps).toContain("legal_rep");
    expect(fieldsForWizardStep("legal_rep", "pj")).toContain(
      "legal_representative_marital_status",
    );
  });

  it("PF has six steps ending in review", () => {
    const steps = wizardStepsForPersonType("pf");
    expect(steps).toHaveLength(6);
    expect(steps[steps.length - 1]).toBe("review");
  });

  it("maps nested software_items errors to tools step", () => {
    expect(
      wizardStepForFieldPath("software_items.0.url", "pj"),
    ).toBe("tools");
  });

  it("firstWizardStepIndexForErrors jumps to earliest step", () => {
    const steps = wizardStepsForPersonType("pj");
    const idx = firstWizardStepIndexForErrors(
      {
        focal_point_email: { message: "E-mail inválido.", type: "custom" },
        legal_name: { message: "Razão social obrigatório.", type: "custom" },
      },
      "pj",
    );
    expect(idx).toBe(steps.indexOf("qualification"));
  });
});
