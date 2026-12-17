import type { FieldErrors, FieldPath } from "react-hook-form";
import type { z } from "zod";
import type { clientRegistrationSubmissionSchema } from "@/lib/validators/client-registration";

export type RegistrationFormInput = z.input<
  typeof clientRegistrationSubmissionSchema
>;

export type WizardStepId =
  | "qualification"
  | "address"
  | "legal_rep"
  | "focal"
  | "financial"
  | "tools"
  | "custom"
  | "review";

export function wizardStepsForPersonType(
  personType: "pf" | "pj",
  options?: { hasCustomFields?: boolean },
): WizardStepId[] {
  const tail: WizardStepId[] =
    options?.hasCustomFields === true
      ? ["tools", "custom", "review"]
      : ["tools", "review"];
  if (personType === "pf") {
    return ["qualification", "address", "focal", "financial", ...tail];
  }
  return ["qualification", "address", "legal_rep", "focal", "financial", ...tail];
}

export const WIZARD_STEP_LABELS: Record<WizardStepId, string> = {
  qualification: "Qualificação",
  address: "Endereço",
  legal_rep: "Representante legal",
  focal: "Ponto focal",
  financial: "Contato financeiro",
  tools: "Ferramentas",
  custom: "Informações adicionais",
  review: "Revisão",
};

type Path = FieldPath<RegistrationFormInput>;

export function fieldsForWizardStep(
  step: WizardStepId,
  personType: "pf" | "pj",
): Path[] {
  switch (step) {
    case "qualification":
      if (personType === "pf") {
        return [
          "full_name",
          "profession",
          "medical_specialty",
          "marital_status",
          "cpf",
          "formal_email",
        ];
      }
      return ["legal_name", "trade_name", "cnpj", "medical_specialty"];
    case "address":
      return [
        "address_zip",
        "address_street",
        "address_number",
        "address_complement",
        "address_district",
        "address_city",
        "address_state",
      ];
    case "legal_rep":
      return [
        "legal_representative_name",
        "legal_representative_role",
        "legal_representative_cpf",
        "legal_representative_marital_status",
        "legal_representative_email",
      ];
    case "focal":
      return ["focal_point_name", "focal_point_email", "focal_point_phone"];
    case "financial":
      return [
        "financial_contact_name",
        "financial_contact_email",
        "financial_contact_phone",
      ];
    case "tools":
      return ["software_items"];
    case "custom":
      return [];
    case "review":
      return ["lgpd_consent"];
    default: {
      const _exhaustive: never = step;
      return _exhaustive;
    }
  }
}

/** Caminhos de campo com erro (react-hook-form), recursivo. */
export function collectRegistrationErrorPaths(
  errors: FieldErrors<RegistrationFormInput>,
  prefix = "",
): string[] {
  const paths: string[] = [];
  if (!errors || typeof errors !== "object") return paths;
  for (const [key, value] of Object.entries(errors)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && "message" in value && value.message) {
      paths.push(path);
      continue;
    }
    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        if (item && typeof item === "object") {
          paths.push(
            ...collectRegistrationErrorPaths(
              item as FieldErrors<RegistrationFormInput>,
              `${path}.${index}`,
            ),
          );
        }
      });
      continue;
    }
    if (value && typeof value === "object") {
      paths.push(
        ...collectRegistrationErrorPaths(
          value as FieldErrors<RegistrationFormInput>,
          path,
        ),
      );
    }
  }
  return paths;
}

export function wizardStepForFieldPath(
  fieldPath: string,
  personType: "pf" | "pj",
): WizardStepId | null {
  if (fieldPath.startsWith("software_items")) return "tools";
  if (fieldPath.startsWith("custom_fields")) return "custom";
  if (fieldPath === "lgpd_consent") return "review";
  if (fieldPath === "person_type") return "qualification";

  const steps: WizardStepId[] = [
    "qualification",
    "address",
    "legal_rep",
    "focal",
    "financial",
    "tools",
    "custom",
    "review",
  ];
  for (const step of steps) {
    const fields = fieldsForWizardStep(step, personType);
    if (fields.some((f) => fieldPath === f || fieldPath.startsWith(`${f}.`))) {
      return step;
    }
  }
  return null;
}

export function firstWizardStepIndexForErrors(
  errors: FieldErrors<RegistrationFormInput>,
  personType: "pf" | "pj",
  options?: { hasCustomFields?: boolean },
): number | null {
  const steps = wizardStepsForPersonType(personType, options);
  const errorPaths = collectRegistrationErrorPaths(errors);
  let first: number | null = null;
  for (const path of errorPaths) {
    const stepId = wizardStepForFieldPath(path, personType);
    if (!stepId) continue;
    const idx = steps.indexOf(stepId);
    if (idx < 0) continue;
    if (first === null || idx < first) first = idx;
  }
  return first;
}
