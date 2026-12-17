import type {
  ClientCustomFieldDefinitionRow,
  ClientCustomFieldNativeValue,
  ClientCustomFieldType,
} from "@/lib/validators/client-custom-field";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export function parseOptionsFromDb(options: unknown): string[] | null {
  if (options == null) return null;
  if (!Array.isArray(options)) return null;
  return options.filter((o): o is string => typeof o === "string");
}

export function coerceRawCustomFieldValue(
  fieldType: ClientCustomFieldType,
  raw: unknown,
): ClientCustomFieldNativeValue | null {
  if (raw === undefined || raw === null || raw === "") return null;

  switch (fieldType) {
    case "text":
    case "long_text":
    case "url":
    case "date":
    case "select":
      return typeof raw === "string" ? raw.trim() : String(raw).trim();
    case "number":
    case "currency": {
      if (typeof raw === "number" && Number.isFinite(raw)) return raw;
      const n = Number(String(raw).replace(",", "."));
      return Number.isFinite(n) ? n : null;
    }
    case "multi_select": {
      if (Array.isArray(raw)) {
        return raw.map((v) => String(v).trim()).filter(Boolean);
      }
      if (typeof raw === "string") {
        return raw
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
      }
      return null;
    }
    default: {
      const _exhaustive: never = fieldType;
      return _exhaustive;
    }
  }
}

export function validateCustomFieldValue(
  def: Pick<
    ClientCustomFieldDefinitionRow,
    "field_type" | "options" | "is_required" | "label"
  >,
  raw: unknown,
): { ok: true; value: ClientCustomFieldNativeValue | null } | { ok: false; error: string } {
  const coerced = coerceRawCustomFieldValue(def.field_type, raw);
  if (coerced === null || coerced === "") {
    if (def.is_required) {
      return { ok: false, error: `${def.label}: obrigatório.` };
    }
    return { ok: true, value: null };
  }

  switch (def.field_type) {
    case "text": {
      const v = String(coerced);
      if (v.length < 1 || v.length > 500) {
        return { ok: false, error: `${def.label}: texto inválido (1–500).` };
      }
      return { ok: true, value: v };
    }
    case "long_text": {
      const v = String(coerced);
      if (v.length < 1 || v.length > 5000) {
        return { ok: false, error: `${def.label}: texto longo inválido (1–5000).` };
      }
      return { ok: true, value: v };
    }
    case "url": {
      const v = String(coerced);
      if (!isValidHttpUrl(v)) {
        return { ok: false, error: `${def.label}: URL inválida.` };
      }
      return { ok: true, value: v };
    }
    case "date": {
      const v = String(coerced);
      if (!ISO_DATE_RE.test(v)) {
        return { ok: false, error: `${def.label}: data inválida (AAAA-MM-DD).` };
      }
      return { ok: true, value: v };
    }
    case "number":
    case "currency": {
      const n = typeof coerced === "number" ? coerced : Number(coerced);
      if (!Number.isFinite(n)) {
        return { ok: false, error: `${def.label}: número inválido.` };
      }
      return { ok: true, value: n };
    }
    case "select": {
      const v = String(coerced);
      const opts = def.options ?? [];
      if (!opts.includes(v)) {
        return { ok: false, error: `${def.label}: opção inválida.` };
      }
      return { ok: true, value: v };
    }
    case "multi_select": {
      const arr = Array.isArray(coerced) ? coerced : [String(coerced)];
      if (arr.length < 1 || arr.length > 50) {
        return { ok: false, error: `${def.label}: selecione 1–50 opções.` };
      }
      const opts = def.options ?? [];
      for (const item of arr) {
        if (!opts.includes(item)) {
          return { ok: false, error: `${def.label}: opção inválida (${item}).` };
        }
      }
      return { ok: true, value: arr };
    }
    default: {
      const _exhaustive: never = def.field_type;
      return _exhaustive;
    }
  }
}

export function nativeValueToJsonb(
  value: ClientCustomFieldNativeValue,
): string | number | string[] {
  return value;
}

export function jsonbToNativeValue(
  fieldType: ClientCustomFieldType,
  value: unknown,
): ClientCustomFieldNativeValue | null {
  if (value === null || value === undefined) return null;
  switch (fieldType) {
    case "text":
    case "long_text":
    case "url":
    case "date":
    case "select":
      return typeof value === "string" ? value : null;
    case "number":
    case "currency":
      return typeof value === "number" && Number.isFinite(value) ? value : null;
    case "multi_select":
      return Array.isArray(value)
        ? value.filter((v): v is string => typeof v === "string")
        : null;
    default: {
      const _exhaustive: never = fieldType;
      return _exhaustive;
    }
  }
}

export function formatCustomFieldDisplay(
  fieldType: ClientCustomFieldType,
  value: ClientCustomFieldNativeValue | null,
): string {
  if (value === null) return "—";
  switch (fieldType) {
    case "currency":
      return new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
      }).format(Number(value));
    case "multi_select":
      return Array.isArray(value) ? value.join(", ") : String(value);
    default:
      return String(value);
  }
}

export function validateCustomFieldMap(
  definitions: ClientCustomFieldDefinitionRow[],
  rawMap: Record<string, unknown> | undefined,
  options?: { onlyKeys?: Set<string> },
): { ok: true; byDefinitionId: Map<string, ClientCustomFieldNativeValue> } | { ok: false; error: string } {
  const map = rawMap ?? {};
  const byDefinitionId = new Map<string, ClientCustomFieldNativeValue>();

  for (const def of definitions) {
    if (options?.onlyKeys && !options.onlyKeys.has(def.field_key)) continue;
    const hasKey = Object.prototype.hasOwnProperty.call(map, def.field_key);
    const raw = hasKey ? map[def.field_key] : undefined;
    const validated = validateCustomFieldValue(def, raw);
    if (!validated.ok) return validated;
    if (validated.value !== null) {
      byDefinitionId.set(def.id, validated.value);
    }
  }

  for (const key of Object.keys(map)) {
    if (options?.onlyKeys && !options.onlyKeys.has(key)) continue;
    if (!definitions.some((d) => d.field_key === key)) {
      return { ok: false, error: `Campo personalizado desconhecido: ${key}.` };
    }
  }

  return { ok: true, byDefinitionId };
}