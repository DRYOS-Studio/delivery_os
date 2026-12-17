import { validateCustomFieldMap } from "@/lib/client-custom-fields/value";
import type { ClientCustomFieldDefinitionRow } from "@/lib/validators/client-custom-field";

export function validateRegistrationCustomFields(
  definitions: ClientCustomFieldDefinitionRow[],
  raw: Record<string, unknown> | undefined,
): { ok: true } | { ok: false; error: string } {
  const registrationDefs = definitions.filter((d) => d.show_in_registration);
  if (registrationDefs.length === 0) return { ok: true };
  const validated = validateCustomFieldMap(registrationDefs, raw ?? {});
  if (!validated.ok) return validated;
  return { ok: true };
}