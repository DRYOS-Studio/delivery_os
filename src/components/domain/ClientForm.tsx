"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/Button";
import {
  bindFinancialPrivacyFormHandleSubmit,
  financialPrivacySubmitLockFormProps,
} from "@/lib/financial-privacy/form-submit";
import {
  archiveClientAction,
  createClientAction,
  updateClientAction,
} from "@/lib/actions/clients";
import type { ClientDetail } from "@/lib/db/queries/clients";
import {
  applyCepMask,
  applyCnpjMask,
  applyCpfMask,
  formatCep,
  formatCnpj,
  formatCpf,
  stripDigits,
} from "@/lib/utils/mask";
import { slugify } from "@/lib/utils/slug";
import { UFS } from "@/lib/utils/ufs";
import {
  clientSchema,
  type ClientInput,
  type ClientOutput,
} from "@/lib/validators/client";
import { getClientArchiveImpact } from "@/lib/actions/archive-impact";
import { saveClientCustomFieldValuesAction } from "@/lib/actions/client-custom-fields";
import {
  ClientCustomFieldInputs,
  type CustomFieldValuesState,
} from "@/components/domain/ClientCustomFieldInputs";
import type { ClientCustomFieldDefinitionRow } from "@/lib/validators/client-custom-field";

type Props = (
  | { mode: "create" }
  | {
      mode: "edit";
      initialData: ClientDetail;
      canChangeSlug: boolean;
      canArchive: boolean;
      /** Motivo exibido quando `canArchive` é falso. `null` quando liberado. */
      archiveBlockedReason: string | null;
      hasActiveOperations?: boolean;
    }
) & {
  isAdmin?: boolean;
  customFieldDefinitions?: ClientCustomFieldDefinitionRow[];
  initialCustomFieldValues?: Record<string, unknown>;
};

const ERROR_TO_FIELD: Record<string, keyof ClientInput> = {
  validation_name: "name",
  validation_slug: "slug",
  slug_taken: "slug",
  slug_locked: "slug",
  validation_notes: "notes",
  validation_legal_name: "legal_name",
  validation_medical_specialty: "medical_specialty",
  validation_cnpj: "cnpj",
  validation_inscricao_estadual: "inscricao_estadual",
  validation_primary_contact_name: "primary_contact_name",
  validation_primary_contact_email: "primary_contact_email",
  validation_primary_contact_phone: "primary_contact_phone",
  validation_address_street: "address_street",
  validation_address_number: "address_number",
  validation_address_complement: "address_complement",
  validation_address_district: "address_district",
  validation_address_city: "address_city",
  validation_address_state: "address_state",
  validation_address_zip: "address_zip",
  validation_cpf: "cpf",
  validation_formal_email: "formal_email",
  validation_focal_point_name: "focal_point_name",
  validation_focal_point_email: "focal_point_email",
  validation_focal_point_phone: "focal_point_phone",
  validation_financial_contact_name: "financial_contact_name",
  validation_financial_contact_email: "financial_contact_email",
  validation_financial_contact_phone: "financial_contact_phone",
  validation_legal_representative_cpf: "legal_representative_cpf",
  validation_legal_representative_email: "legal_representative_email",
};

export function ClientForm(props: Props): React.JSX.Element {
  const router = useRouter();
  const isEdit = props.mode === "edit";
  const isAdmin = props.isAdmin ?? false;
  const [generalError, setGeneralError] = useState<string | null>(null);
  const customDefs = props.customFieldDefinitions ?? [];
  const [customValues, setCustomValues] = useState<CustomFieldValuesState>(
    () => props.initialCustomFieldValues ?? {},
  );
  const [isArchiving, setIsArchiving] = useState(false);
  const [slugTouched, setSlugTouched] = useState(isEdit);

  const defaultValues: ClientInput = isEdit
    ? {
        name: props.initialData.name,
        slug: props.initialData.slug,
        notes: props.initialData.notes ?? undefined,
        legal_name: props.initialData.legal_name ?? undefined,
        medical_specialty: props.initialData.medical_specialty ?? undefined,
        cnpj: formatCnpj(props.initialData.cnpj) ?? undefined,
        inscricao_estadual:
          props.initialData.inscricao_estadual ?? undefined,
        primary_contact_name:
          props.initialData.primary_contact_name ?? undefined,
        primary_contact_email:
          props.initialData.primary_contact_email ?? undefined,
        primary_contact_phone:
          props.initialData.primary_contact_phone ?? undefined,
        address_street: props.initialData.address_street ?? undefined,
        address_number: props.initialData.address_number ?? undefined,
        address_complement:
          props.initialData.address_complement ?? undefined,
        address_district: props.initialData.address_district ?? undefined,
        address_city: props.initialData.address_city ?? undefined,
        address_state: props.initialData.address_state ?? undefined,
        address_zip: formatCep(props.initialData.address_zip) ?? undefined,
        cpf: formatCpf(props.initialData.cpf) ?? undefined,
        formal_email: props.initialData.formal_email ?? undefined,
        focal_point_name: props.initialData.focal_point_name ?? undefined,
        focal_point_email: props.initialData.focal_point_email ?? undefined,
        focal_point_phone: props.initialData.focal_point_phone ?? undefined,
        financial_contact_name:
          props.initialData.financial_contact_name ?? undefined,
        financial_contact_email:
          props.initialData.financial_contact_email ?? undefined,
        financial_contact_phone:
          props.initialData.financial_contact_phone ?? undefined,
        legal_representative_cpf:
          formatCpf(props.initialData.legal_representative_cpf) ?? undefined,
        legal_representative_email:
          props.initialData.legal_representative_email ?? undefined,
      }
    : {
        name: "",
        slug: "",
        notes: undefined,
        legal_name: undefined,
        medical_specialty: undefined,
        cnpj: undefined,
        inscricao_estadual: undefined,
        primary_contact_name: undefined,
        primary_contact_email: undefined,
        primary_contact_phone: undefined,
        address_street: undefined,
        address_number: undefined,
        address_complement: undefined,
        address_district: undefined,
        address_city: undefined,
        address_state: undefined,
        address_zip: undefined,
      };

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ClientInput, undefined, ClientOutput>({
    resolver: zodResolver(
      clientSchema.transform((data) => ({
        ...data,
        cnpj: data.cnpj ? stripDigits(data.cnpj) : data.cnpj,
        cpf: data.cpf ? stripDigits(data.cpf) : data.cpf,
        legal_representative_cpf: data.legal_representative_cpf
          ? stripDigits(data.legal_representative_cpf)
          : data.legal_representative_cpf,
        address_zip: data.address_zip
          ? stripDigits(data.address_zip)
          : data.address_zip,
      })),
    ),
    defaultValues,
  });

  const busy = isSubmitting || isArchiving;
  const slugDisabled = isEdit && !props.canChangeSlug;
  const watchedName = watch("name");

  useEffect(() => {
    if (slugTouched || slugDisabled) return;
    setValue("slug", slugify(watchedName ?? ""), { shouldDirty: true });
  }, [watchedName, slugTouched, slugDisabled, setValue]);

  async function onSubmit(data: ClientOutput) {
    setGeneralError(null);

    if (
      isEdit &&
      props.mode === "edit" &&
      props.hasActiveOperations &&
      data.slug !== props.initialData.slug
    ) {
      const confirmed = window.confirm(
        "Mudar slug pode quebrar referências externas. Continuar?",
      );
      if (!confirmed) return;
    }

    const fd = new FormData();
    fd.set("name", data.name);
    fd.set("slug", data.slug);
    fd.set("notes", data.notes ?? "");
    fd.set("legal_name", data.legal_name ?? "");
    fd.set("medical_specialty", data.medical_specialty ?? "");
    fd.set("cnpj", data.cnpj ?? "");
    fd.set("inscricao_estadual", data.inscricao_estadual ?? "");
    fd.set("primary_contact_name", data.primary_contact_name ?? "");
    fd.set("primary_contact_email", data.primary_contact_email ?? "");
    fd.set("primary_contact_phone", data.primary_contact_phone ?? "");
    fd.set("address_street", data.address_street ?? "");
    fd.set("address_number", data.address_number ?? "");
    fd.set("address_complement", data.address_complement ?? "");
    fd.set("address_district", data.address_district ?? "");
    fd.set("address_city", data.address_city ?? "");
    fd.set("address_state", data.address_state ?? "");
    fd.set("address_zip", data.address_zip ?? "");
    if (isAdmin) {
      fd.set("cpf", data.cpf ?? "");
      fd.set("formal_email", data.formal_email ?? "");
      fd.set("focal_point_name", data.focal_point_name ?? "");
      fd.set("focal_point_email", data.focal_point_email ?? "");
      fd.set("focal_point_phone", data.focal_point_phone ?? "");
      fd.set("financial_contact_name", data.financial_contact_name ?? "");
      fd.set("financial_contact_email", data.financial_contact_email ?? "");
      fd.set("financial_contact_phone", data.financial_contact_phone ?? "");
      fd.set("legal_representative_cpf", data.legal_representative_cpf ?? "");
      fd.set("legal_representative_email", data.legal_representative_email ?? "");
    }

    const result = isEdit
      ? await updateClientAction(props.initialData.id, fd)
      : await createClientAction(fd);

    if (result.ok) {
      const id = isEdit ? props.initialData.id : result.data.id;
      if (customDefs.length > 0) {
        const cfResult = await saveClientCustomFieldValuesAction(id, customValues);
        if (!cfResult.ok) {
          setGeneralError(cfResult.error);
          return;
        }
      }
      router.push(`/clients/${id}`);
      router.refresh();
      return;
    }
    const field = result.code ? ERROR_TO_FIELD[result.code] : undefined;
    if (field) {
      setError(field, { message: result.error });
    } else {
      setGeneralError(result.error);
    }
  }

  async function handleArchive() {
    if (!isEdit || !props.canArchive) return;

    setIsArchiving(true);
    const impact = await getClientArchiveImpact(props.initialData.id);
    if (!impact.ok) {
      setGeneralError(impact.error);
      setIsArchiving(false);
      return;
    }
    const { operacoes, frentes, alocacoes } = impact.data;
    const linhas = [
      "Arquivar este Cliente?",
      "",
      `• ${operacoes} ${operacoes === 1 ? "Operação será arquivada" : "Operações serão arquivadas"}`,
      `• ${frentes} ${frentes === 1 ? "Frente será arquivada" : "Frentes serão arquivadas"}`,
      `• ${alocacoes} ${alocacoes === 1 ? "alocação aberta será encerrada" : "alocações abertas serão encerradas"}`,
      "• Links públicos ativos serão revogados",
    ];
    if (!window.confirm(linhas.join("\n"))) {
      setIsArchiving(false);
      return;
    }
    setGeneralError(null);
    const result = await archiveClientAction(props.initialData.id);
    if (result.ok) {
      router.push("/clients");
      router.refresh();
    } else {
      setGeneralError(result.error);
      setIsArchiving(false);
    }
  }

  return (
    <form
      {...financialPrivacySubmitLockFormProps()}
      onSubmit={bindFinancialPrivacyFormHandleSubmit(handleSubmit, onSubmit)}
      className="space-y-7 max-w-2xl"
    >
      {generalError && (
        <div className="bg-critical-bg border border-critical text-critical text-sm rounded px-3 py-2">
          {generalError}
        </div>
      )}

      <Section title="Identificação">
        <Field label="Nome (fantasia)" htmlFor="name" required error={errors.name?.message}>
          <input
            id="name"
            type="text"
            {...register("name")}
            maxLength={120}
            disabled={busy}
            autoFocus={!isEdit}
            className={inputCn}
          />
        </Field>

        <Field
          label="Slug"
          htmlFor="slug"
          required
          error={errors.slug?.message}
          hint={
            slugDisabled
              ? "Slug não pode mudar enquanto houver Operações ativas."
              : isEdit &&
                  props.mode === "edit" &&
                  props.hasActiveOperations
                ? "Mudar slug com Operações ativas pode quebrar referências externas."
                : "minúsculas, números e hífens"
          }
        >
          <input
            id="slug"
            type="text"
            {...register("slug", { onChange: () => setSlugTouched(true) })}
            maxLength={60}
            disabled={busy || slugDisabled}
            className={inputCn}
          />
        </Field>

        <Field label="Razão social" htmlFor="legal_name" error={errors.legal_name?.message}>
          <input
            id="legal_name"
            type="text"
            {...register("legal_name")}
            maxLength={200}
            disabled={busy}
            className={inputCn}
          />
        </Field>

        <Field
          label="Especialidade médica"
          htmlFor="medical_specialty"
          error={errors.medical_specialty?.message}
          hint="Opcional — ex.: Dermatologia, Nutrologia"
        >
          <input
            id="medical_specialty"
            type="text"
            {...register("medical_specialty")}
            maxLength={120}
            disabled={busy}
            className={inputCn}
            placeholder="Medicina funcional integrativa"
          />
        </Field>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field
            label="CNPJ"
            htmlFor="cnpj"
            error={errors.cnpj?.message}
            hint="14 dígitos"
          >
            <input
              id="cnpj"
              type="text"
              {...register("cnpj", {
                onChange: (e) => {
                  e.target.value = applyCnpjMask(e.target.value);
                },
              })}
              placeholder="00.000.000/0000-00"
              maxLength={18}
              disabled={busy}
              className={inputCn}
              inputMode="numeric"
            />
          </Field>

          <Field
            label="Inscrição Estadual"
            htmlFor="inscricao_estadual"
            error={errors.inscricao_estadual?.message}
          >
            <input
              id="inscricao_estadual"
              type="text"
              {...register("inscricao_estadual")}
              maxLength={30}
              disabled={busy}
              className={inputCn}
            />
          </Field>
        </div>
      </Section>

      <Section title="Contato">
        <Field
          label="Nome do contato"
          htmlFor="primary_contact_name"
          error={errors.primary_contact_name?.message}
        >
          <input
            id="primary_contact_name"
            type="text"
            {...register("primary_contact_name")}
            maxLength={120}
            disabled={busy}
            className={inputCn}
          />
        </Field>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field
            label="E-mail"
            htmlFor="primary_contact_email"
            error={errors.primary_contact_email?.message}
          >
            <input
              id="primary_contact_email"
              type="email"
              {...register("primary_contact_email")}
              maxLength={150}
              disabled={busy}
              className={inputCn}
            />
          </Field>

          <Field
            label="Telefone"
            htmlFor="primary_contact_phone"
            error={errors.primary_contact_phone?.message}
          >
            <input
              id="primary_contact_phone"
              type="tel"
              {...register("primary_contact_phone")}
              maxLength={30}
              disabled={busy}
              className={inputCn}
            />
          </Field>
        </div>
      </Section>

      {isAdmin ? (
        <>
          <Section title="E-mail formal e documentos">
            <p className="text-xs text-mute font-body -mt-2">
              Dados do autocadastro ou contrato — visível só para admin.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field
                label="E-mail formal"
                htmlFor="formal_email"
                error={errors.formal_email?.message}
              >
                <input
                  id="formal_email"
                  type="email"
                  {...register("formal_email")}
                  maxLength={150}
                  disabled={busy}
                  className={inputCn}
                />
              </Field>
              <Field label="CPF" htmlFor="cpf" error={errors.cpf?.message} hint="11 dígitos">
                <input
                  id="cpf"
                  type="text"
                  {...register("cpf", {
                    onChange: (e) => {
                      e.target.value = applyCpfMask(e.target.value);
                    },
                  })}
                  placeholder="000.000.000-00"
                  maxLength={14}
                  disabled={busy}
                  className={inputCn}
                  inputMode="numeric"
                />
              </Field>
            </div>
          </Section>

          <Section title="Ponto focal">
            <Field
              label="Nome"
              htmlFor="focal_point_name"
              error={errors.focal_point_name?.message}
            >
              <input
                id="focal_point_name"
                type="text"
                {...register("focal_point_name")}
                maxLength={120}
                disabled={busy}
                className={inputCn}
              />
            </Field>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field
                label="E-mail"
                htmlFor="focal_point_email"
                error={errors.focal_point_email?.message}
              >
                <input
                  id="focal_point_email"
                  type="email"
                  {...register("focal_point_email")}
                  maxLength={150}
                  disabled={busy}
                  className={inputCn}
                />
              </Field>
              <Field
                label="Telefone"
                htmlFor="focal_point_phone"
                error={errors.focal_point_phone?.message}
              >
                <input
                  id="focal_point_phone"
                  type="tel"
                  {...register("focal_point_phone")}
                  maxLength={30}
                  disabled={busy}
                  className={inputCn}
                />
              </Field>
            </div>
          </Section>

          <Section title="Contato financeiro">
            <Field
              label="Nome"
              htmlFor="financial_contact_name"
              error={errors.financial_contact_name?.message}
            >
              <input
                id="financial_contact_name"
                type="text"
                {...register("financial_contact_name")}
                maxLength={120}
                disabled={busy}
                className={inputCn}
              />
            </Field>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field
                label="E-mail"
                htmlFor="financial_contact_email"
                error={errors.financial_contact_email?.message}
              >
                <input
                  id="financial_contact_email"
                  type="email"
                  {...register("financial_contact_email")}
                  maxLength={150}
                  disabled={busy}
                  className={inputCn}
                />
              </Field>
              <Field
                label="Telefone"
                htmlFor="financial_contact_phone"
                error={errors.financial_contact_phone?.message}
              >
                <input
                  id="financial_contact_phone"
                  type="tel"
                  {...register("financial_contact_phone")}
                  maxLength={30}
                  disabled={busy}
                  className={inputCn}
                />
              </Field>
            </div>
          </Section>

          <Section title="Representante legal">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field
                label="CPF"
                htmlFor="legal_representative_cpf"
                error={errors.legal_representative_cpf?.message}
                hint="11 dígitos"
              >
                <input
                  id="legal_representative_cpf"
                  type="text"
                  {...register("legal_representative_cpf", {
                    onChange: (e) => {
                      e.target.value = applyCpfMask(e.target.value);
                    },
                  })}
                  placeholder="000.000.000-00"
                  maxLength={14}
                  disabled={busy}
                  className={inputCn}
                  inputMode="numeric"
                />
              </Field>
              <Field
                label="E-mail"
                htmlFor="legal_representative_email"
                error={errors.legal_representative_email?.message}
              >
                <input
                  id="legal_representative_email"
                  type="email"
                  {...register("legal_representative_email")}
                  maxLength={150}
                  disabled={busy}
                  className={inputCn}
                />
              </Field>
            </div>
          </Section>
        </>
      ) : null}

      <Section title="Endereço">
        <div className="grid grid-cols-1 md:grid-cols-[3fr_1fr] gap-4">
          <Field
            label="Rua"
            htmlFor="address_street"
            error={errors.address_street?.message}
          >
            <input
              id="address_street"
              type="text"
              {...register("address_street")}
              maxLength={150}
              disabled={busy}
              className={inputCn}
            />
          </Field>

          <Field
            label="Número"
            htmlFor="address_number"
            error={errors.address_number?.message}
          >
            <input
              id="address_number"
              type="text"
              {...register("address_number")}
              maxLength={20}
              disabled={busy}
              className={inputCn}
            />
          </Field>
        </div>

        <Field
          label="Complemento"
          htmlFor="address_complement"
          error={errors.address_complement?.message}
        >
          <input
            id="address_complement"
            type="text"
            {...register("address_complement")}
            maxLength={100}
            disabled={busy}
            className={inputCn}
          />
        </Field>

        <Field
          label="Bairro"
          htmlFor="address_district"
          error={errors.address_district?.message}
        >
          <input
            id="address_district"
            type="text"
            {...register("address_district")}
            maxLength={100}
            disabled={busy}
            className={inputCn}
          />
        </Field>

        <div className="grid grid-cols-1 md:grid-cols-[2fr_1fr_1fr] gap-4">
          <Field
            label="Cidade"
            htmlFor="address_city"
            error={errors.address_city?.message}
          >
            <input
              id="address_city"
              type="text"
              {...register("address_city")}
              maxLength={100}
              disabled={busy}
              className={inputCn}
            />
          </Field>

          <Field
            label="UF"
            htmlFor="address_state"
            error={errors.address_state?.message}
          >
            <select
              id="address_state"
              {...register("address_state")}
              disabled={busy}
              className={inputCn}
            >
              <option value="">—</option>
              {UFS.map((uf) => (
                <option key={uf} value={uf}>
                  {uf}
                </option>
              ))}
            </select>
          </Field>

          <Field
            label="CEP"
            htmlFor="address_zip"
            error={errors.address_zip?.message}
          >
            <input
              id="address_zip"
              type="text"
              {...register("address_zip", {
                onChange: (e) => {
                  e.target.value = applyCepMask(e.target.value);
                },
              })}
              placeholder="00000-000"
              maxLength={9}
              disabled={busy}
              className={inputCn}
              inputMode="numeric"
            />
          </Field>
        </div>
      </Section>

      {customDefs.length > 0 && (
        <Section title="Campos personalizados">
          <ClientCustomFieldInputs
            definitions={customDefs}
            values={customValues}
            onChange={setCustomValues}
            disabled={busy}
          />
        </Section>
      )}

      <Section title="Observações">
        <Field label="Notas" htmlFor="notes" error={errors.notes?.message}>
          <textarea
            id="notes"
            {...register("notes")}
            maxLength={1000}
            rows={4}
            disabled={busy}
            className={`${inputCn} resize-y`}
          />
        </Field>
      </Section>

      <div className="flex items-center justify-between pt-2">
        <div className="flex items-center gap-2">
          <Button type="submit" variant="primary" disabled={busy}>
            {isSubmitting ? "Salvando..." : isEdit ? "Salvar" : "Criar cliente"}
          </Button>
          <Link href={isEdit ? `/clients/${props.initialData.id}` : "/clients"}>
            <Button variant="ghost" type="button">
              Cancelar
            </Button>
          </Link>
        </div>
        {isEdit && isAdmin && (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={handleArchive}
              disabled={busy || !props.canArchive}
              aria-describedby={
                props.archiveBlockedReason ? "archive-blocked" : undefined
              }
              className="text-critical hover:text-critical hover:bg-critical-bg"
            >
              Arquivar
            </Button>
            {props.archiveBlockedReason && (
              <p id="archive-blocked" className="text-xs text-mute">
                {props.archiveBlockedReason}
              </p>
            )}
          </div>
        )}
      </div>
    </form>
  );
}

const inputCn =
  "w-full bg-card border border-line rounded px-3 py-2 text-sm text-ink-soft placeholder:text-mute-soft focus:outline-none focus:border-line-strong disabled:opacity-50 disabled:cursor-not-allowed";

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-4">
      <h3 className="font-mono text-[11px] uppercase tracking-wide text-mute border-b border-line pb-2">
        {title}
      </h3>
      <div className="space-y-4">{children}</div>
    </div>
  );
}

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
  required?: boolean | undefined;
  hint?: string | undefined;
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
