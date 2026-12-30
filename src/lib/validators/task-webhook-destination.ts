import { z } from "zod";

export const taskWebhookDestinationSchema = z.object({
  name: z.string().trim().min(2).max(80),
  target_url: z
    .string()
    .trim()
    .url()
    .refine((u) => u.startsWith("https://"), "URL precisa ser HTTPS."),
  signing_secret: z.string().trim().min(16).max(256).optional(),
  enabled: z.coerce.boolean(),
  event_task_created: z.coerce.boolean(),
  event_task_status_changed: z.coerce.boolean(),
  event_task_completed: z.coerce.boolean(),
  event_task_comment_added: z.coerce.boolean(),
});

export const taskWebhookDestinationCreateSchema =
  taskWebhookDestinationSchema.extend({
    signing_secret: z.string().trim().min(16).max(256),
  });