import { z } from "zod";

const emptyToUndefined = (v: unknown) => (v === "" ? undefined : v);

export const CLIENT_WEB_PROFILE_KINDS = [
  "website",
  "instagram",
  "tiktok",
  "google_business",
] as const;

export type ClientWebProfileKind = (typeof CLIENT_WEB_PROFILE_KINDS)[number];

const urlField = z
  .string()
  .trim()
  .min(1, "URL ou @handle obrigatório.")
  .max(500, "Muito longo.");

export const clientWebProfileBodySchema = z.object({
  kind: z.enum(CLIENT_WEB_PROFILE_KINDS),
  url: urlField,
  label: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .trim()
      .min(1, "Rótulo muito curto.")
      .max(120, "Máximo 120 caracteres.")
      .optional(),
  ),
});

export const clientWebProfileCreateSchema = clientWebProfileBodySchema.extend({
  client_id: z.string().uuid(),
});

export const clientWebProfileUpdateSchema = clientWebProfileBodySchema.extend({
  profile_id: z.string().uuid(),
});