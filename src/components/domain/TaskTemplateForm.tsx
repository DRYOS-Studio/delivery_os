"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/Button";
import {
  createTaskTemplateAction,
  updateTaskTemplateAction,
} from "@/lib/actions/task-templates";
import type { TaskTemplateRow } from "@/lib/db/queries/task-templates";
import { taskTemplateSchema } from "@/lib/validators/task-template";
import { z } from "zod";

type TemplateFormInput = z.input<typeof taskTemplateSchema>;
type TemplateFormOutput = z.output<typeof taskTemplateSchema>;

type Props =
  | { mode: "create" }
  | { mode: "edit"; initialData: TaskTemplateRow };

export function TaskTemplateForm(props: Props): React.JSX.Element {
  const router = useRouter();
  const isEdit = props.mode === "edit";
  const [generalError, setGeneralError] = useState<string | null>(null);

  const defaultValues: TemplateFormInput = isEdit
    ? {
        name: props.initialData.name,
        description: props.initialData.description ?? undefined,
        category: props.initialData.category ?? undefined,
        tags: props.initialData.tags ?? undefined,
      }
    : {
        name: "",
        description: undefined,
        category: undefined,
        tags: undefined,
      };

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<TemplateFormInput, undefined, TemplateFormOutput>({
    resolver: zodResolver(taskTemplateSchema),
    defaultValues,
  });

  const onSubmit = async (values: TemplateFormOutput) => {
    setGeneralError(null);
    const fd = new FormData();
    fd.set("name", values.name);
    if (values.description) fd.set("description", values.description);
    if (values.category) fd.set("category", values.category);
    if (values.tags?.length) fd.set("tags", values.tags.join(", "));

    const result = isEdit
      ? await updateTaskTemplateAction(props.initialData.id, fd)
      : await createTaskTemplateAction(fd);

    if (!result.ok) {
      if (result.code === "name_conflict") {
        setError("name", { message: result.error });
        return;
      }
      setGeneralError(result.error);
      return;
    }
    router.push(`/task-templates/${result.data.id}`);
    router.refresh();
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="bg-card border border-line rounded p-6 max-w-xl flex flex-col gap-4"
    >
      {generalError && (
        <p className="text-sm text-critical" role="alert">
          {generalError}
        </p>
      )}
      <Field label="Nome" htmlFor="name" required error={errors.name?.message}>
        <input
          id="name"
          className={inputCn}
          {...register("name")}
          autoComplete="off"
        />
      </Field>
      <Field
        label="Descrição"
        htmlFor="description"
        error={errors.description?.message}
      >
        <textarea
          id="description"
          rows={3}
          className={textareaCn}
          {...register("description")}
        />
      </Field>
      <Field
        label="Categoria"
        htmlFor="category"
        error={errors.category?.message}
        hint="Ex.: onboarding, creative"
      >
        <input id="category" className={inputCn} {...register("category")} />
      </Field>
      <Field
        label="Tags"
        htmlFor="tags"
        error={errors.tags?.message as string | undefined}
        hint="Separadas por vírgula"
      >
        <input
          id="tags"
          className={inputCn}
          {...register("tags")}
          placeholder="cliente, kickoff"
        />
      </Field>
      <div className="flex gap-2 pt-2">
        <Button type="submit" variant="primary" disabled={isSubmitting}>
          {isSubmitting ? "Salvando…" : isEdit ? "Salvar" : "Criar modelo"}
        </Button>
        <Link href={isEdit ? `/task-templates/${props.initialData.id}` : "/task-templates"}>
          <Button type="button" variant="ghost" size="md">
            Cancelar
          </Button>
        </Link>
      </div>
    </form>
  );
}

const inputCn =
  "w-full bg-card border border-line rounded px-3 py-2 text-sm text-ink-soft placeholder:text-mute-soft focus:outline-none focus:border-line-strong disabled:opacity-50";
const textareaCn = `${inputCn} font-body leading-relaxed resize-y`;

function Field({
  label,
  htmlFor,
  required,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  hint?: string;
  error?: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label
        htmlFor={htmlFor}
        className="block font-mono text-[10px] text-mute uppercase tracking-wide"
      >
        {label}
        {required && <span className="text-critical ml-1">*</span>}
      </label>
      {children}
      {hint && !error && (
        <p className="font-mono text-[10px] text-mute-soft">{hint}</p>
      )}
      {error && <p className="text-critical text-xs">{error}</p>}
    </div>
  );
}