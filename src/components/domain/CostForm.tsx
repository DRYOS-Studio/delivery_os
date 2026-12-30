"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/Button";
import { VoidCostButton } from "@/components/domain/VoidCostButton";
import {
  createOperationCostAction,
  updateOperationCostAction,
} from "@/lib/actions/operationCosts";
import type { OperationCostRow } from "@/lib/db/queries/operation-costs";
import {
  OPERATION_COST_CATEGORIES_UI,
  operationCostCategoryLabel,
  type OperationCostCategory,
} from "@/lib/utils/operation-cost-category";
import {
  computePartnerCommissionBaseOnPaid,
  computePartnerCommissionMonthlyAmount,
} from "@/lib/utils/operation-cost-amount";
import type { PartnerCommissionRulesContext } from "@/lib/utils/partner-commission-rules";
import { partnerCommissionReferenceTaxPctForActivated } from "@/lib/utils/partner-commission-rules";
import { FinancialValue } from "@/components/financial-privacy/FinancialValue";
import {
  financialPrivacySubmitLockFormProps,
  validateFinancialPrivacyFieldsInForm,
  withFinancialPrivacySubmitPendingClear,
} from "@/lib/financial-privacy/form-submit";
import {
  FinancialPrivacyMoneyInput,
  FinancialPrivacyPercentInput,
} from "@/components/financial-privacy/FinancialPrivacyMoneyInput";

type Props = (
  | {
      mode: "create";
      operationId: string;
      initialCategory?: OperationCostCategory;
    }
  | {
      mode: "edit";
      operationId: string;
      initialData: OperationCostRow;
    }
) & {
  isAdmin: boolean;
  operationMrr: number | null;
  operationTaxRatePct: number | null;
  partnerOptions: { id: string; name: string }[];
  partnerCommissionRules: PartnerCommissionRulesContext;
};

type FormShape = {
  category: OperationCostCategory;
  label: string;
  amount: string;
  commission_percent: string;
  commission_mode: "percent" | "fixed_monthly";
  recurrence: "mensal" | "unica";
  started_at: string;
  ended_at: string;
  notes: string;
  referral_partner_id: string;
};

const RECURRENCE_OPTIONS = [
  { value: "mensal", label: "Mensal (recorrente)" },
  { value: "unica", label: "Única (pontual)" },
] as const;

function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function CostForm(props: Props): React.JSX.Element {
  const router = useRouter();
  const isEdit = props.mode === "edit";
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const legacyCommissionR$ =
    isEdit &&
    props.initialData.category === "comissoes" &&
    props.initialData.commissionPercent === null &&
    (props.initialData.commissionMode === null ||
      props.initialData.commissionMode === undefined);

  const defaultValues: FormShape = isEdit
    ? {
        category: props.initialData.category,
        label: props.initialData.label,
        amount:
          props.initialData.amount !== null
            ? String(props.initialData.amount)
            : "",
        commission_percent:
          props.initialData.commissionPercent !== null
            ? String(props.initialData.commissionPercent)
            : "",
        recurrence: props.initialData.recurrence,
        started_at: props.initialData.startedAt,
        ended_at: props.initialData.endedAt ?? "",
        notes: props.initialData.notes ?? "",
        referral_partner_id: props.initialData.referralPartnerId ?? "",
        commission_mode:
          props.initialData.commissionMode === "fixed_monthly"
            ? "fixed_monthly"
            : "percent",
      }
    : {
        category: props.initialCategory ?? "time",
        label: "",
        amount: "",
        commission_percent: "",
        commission_mode: "percent",
        recurrence: "mensal",
        started_at: todayISO(),
        ended_at: "",
        notes: "",
        referral_partner_id: "",
      };

  const {
    register,
    handleSubmit,
    watch,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormShape>({ defaultValues });

  const [amountNumeric, setAmountNumeric] = useState<number | null>(
    isEdit && props.initialData.amount !== null
      ? props.initialData.amount
      : null,
  );
  const [percentNumeric, setPercentNumeric] = useState<number | null>(
    isEdit && props.initialData.commissionPercent !== null
      ? props.initialData.commissionPercent
      : null,
  );

  const category = watch("category");
  const commissionMode = watch("commission_mode");
  const usePercent =
    category === "comissoes" &&
    !legacyCommissionR$ &&
    commissionMode === "percent";

  const commissionPreview = useMemo(() => {
    if (!usePercent || percentNumeric === null || percentNumeric <= 0) {
      return null;
    }
    const pct = percentNumeric;
    if (!Number.isFinite(pct)) return null;
    return computePartnerCommissionMonthlyAmount(
      props.operationMrr,
      pct,
      props.partnerCommissionRules,
    );
  }, [
    usePercent,
    percentNumeric,
    props.operationMrr,
    props.partnerCommissionRules,
  ]);

  async function onSubmit(values: FormShape) {
    setGeneralError(null);
    const fd = new FormData();
    fd.set("category", values.category);
    fd.set("label", values.label);
    fd.set("recurrence", values.recurrence);
    fd.set("started_at", values.started_at);
    fd.set("ended_at", values.ended_at);
    fd.set("notes", values.notes);
    if (values.category === "comissoes") {
      fd.set("referral_partner_id", values.referral_partner_id);
    }
    if (category === "comissoes" && !legacyCommissionR$) {
      fd.set("commission_mode", values.commission_mode);
    }
    if (usePercent) {
      fd.set("commission_percent", values.commission_percent);
      fd.set("amount", "");
    } else if (category === "comissoes" && !legacyCommissionR$) {
      fd.set("amount", values.amount);
      fd.set("commission_percent", "");
    } else {
      fd.set("amount", values.amount);
      fd.set("commission_percent", "");
    }

    const result = isEdit
      ? await updateOperationCostAction(props.initialData.id, fd)
      : await createOperationCostAction(props.operationId, fd);

    if (result.ok) {
      setSaveSuccess(true);
      const dest = `/operations/${props.operationId}?tab=custos&cost_saved=1`;
      router.push(dest);
      router.refresh();
      return;
    }
    if (result.code?.startsWith("validation_")) {
      const field = result.code.replace("validation_", "") as keyof FormShape;
      setError(field, { message: result.error });
    } else {
      setGeneralError(result.error);
    }
  }

  const cancelHref = `/operations/${props.operationId}?tab=custos`;

  return (
    <form
      {...financialPrivacySubmitLockFormProps()}
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        if (!validateFinancialPrivacyFieldsInForm(form)) return;
        void withFinancialPrivacySubmitPendingClear(form, async () => {
          await handleSubmit(onSubmit)(e);
        });
      }}
      className="space-y-4 max-w-2xl"
    >
      {saveSuccess && (
        <div
          role="status"
          className="bg-sage/15 border border-sage/40 text-ink text-sm rounded px-3 py-2"
        >
          Custo salvo com sucesso. Redirecionando para a lista…
        </div>
      )}
      {generalError && (
        <div className="bg-critical-bg border border-critical text-critical text-sm rounded px-3 py-2">
          {generalError}
        </div>
      )}

      <Field
        label="Categoria"
        htmlFor="category"
        required
        error={errors.category?.message}
      >
        <select
          id="category"
          {...register("category")}
          disabled={isSubmitting || legacyCommissionR$}
          className={inputCn}
        >
          {(
            isEdit && props.initialData.category === "a_classificar"
              ? ([
                  "a_classificar",
                  ...OPERATION_COST_CATEGORIES_UI,
                ] as const)
              : OPERATION_COST_CATEGORIES_UI
          ).map((c) => (
            <option key={c} value={c}>
              {operationCostCategoryLabel(c)}
            </option>
          ))}
        </select>
      </Field>

      {category === "comissoes" && !legacyCommissionR$ && (
        <Field
          label="Tipo de comissão"
          htmlFor="commission_mode"
          required
          hint="Fixo mensal: repasse integral na mensalidade quitada (sem desconto de 10%)."
        >
          <select
            id="commission_mode"
            {...register("commission_mode")}
            disabled={isSubmitting}
            className={inputCn}
          >
            <option value="percent">Percentual sobre recebido</option>
            <option
              value="fixed_monthly"
              disabled={!props.partnerCommissionRules.rulesV2Activated}
            >
              Valor fixo mensal (R$)
              {!props.partnerCommissionRules.rulesV2Activated
                ? " — após virada"
                : ""}
            </option>
          </select>
        </Field>
      )}

      {category === "comissoes" && (
        <Field
          label="Parceiro"
          htmlFor="referral_partner_id"
          required={!legacyCommissionR$}
          error={errors.referral_partner_id?.message}
          hint={
            legacyCommissionR$ && !props.initialData.referralPartnerId
              ? "Legado sem parceiro: associe um parceiro para comissão automática no recebimento."
              : undefined
          }
        >
          <select
            id="referral_partner_id"
            {...register("referral_partner_id")}
            disabled={isSubmitting}
            className={inputCn}
          >
            <option value="">Selecione…</option>
            {props.partnerOptions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
      )}

      <Field label="Descrição" htmlFor="label" required error={errors.label?.message}>
        <input
          id="label"
          type="text"
          {...register("label")}
          maxLength={150}
          disabled={isSubmitting}
          placeholder="Ex: Licença Figma, hospedagem, freelancer Maria"
          className={inputCn}
        />
      </Field>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {usePercent ? (
          <Field
            label="Percentual (%)"
            htmlFor="commission_percent"
            required
            error={errors.commission_percent?.message}
            hint={
              props.operationMrr && props.operationMrr > 0 ? (
                <CostCommissionBaseHint
                  operationMrr={props.operationMrr}
                  partnerCommissionRules={props.partnerCommissionRules}
                />
              ) : (
                "Operação sem MRR: o valor calculado fica R$ 0 até definir MRR."
              )
            }
          >
            <FinancialPrivacyPercentInput
              id="commission_percent"
              numericValue={percentNumeric}
              maximumFractionDigits={3}
              onNumericValueChange={(next) => {
                setPercentNumeric(next);
                setValue(
                  "commission_percent",
                  next !== null ? String(next) : "",
                  { shouldValidate: true },
                );
              }}
              disabled={isSubmitting}
              placeholder="10"
              className={inputCn}
            />
            {commissionPreview !== null && (
              <p className="font-mono text-xs text-mute mt-1">
                ≈ <FinancialValue kind="currency" value={commissionPreview} /> /
                mês
              </p>
            )}
          </Field>
        ) : (
          <Field
            label="Valor (R$)"
            htmlFor="amount"
            required
            error={errors.amount?.message}
            hint={
              legacyCommissionR$
                ? "Comissão legada em R$ fixo. Novos itens usam percentual."
                : undefined
            }
          >
            <FinancialPrivacyMoneyInput
              id="amount"
              numericValue={amountNumeric}
              onNumericValueChange={(next) => {
                setAmountNumeric(next);
                setValue("amount", next !== null ? String(next) : "", {
                  shouldValidate: true,
                });
              }}
              disabled={isSubmitting}
              placeholder="1000.00"
              className={inputCn}
            />
          </Field>
        )}

        <Field
          label="Recorrência"
          htmlFor="recurrence"
          required
          error={errors.recurrence?.message}
        >
          <select
            id="recurrence"
            {...register("recurrence")}
            disabled={isSubmitting}
            className={inputCn}
          >
            {RECURRENCE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field
          label="Início"
          htmlFor="started_at"
          required
          error={errors.started_at?.message}
        >
          <input
            id="started_at"
            type="date"
            {...register("started_at")}
            disabled={isSubmitting}
            className={inputCn}
          />
        </Field>

        <Field
          label="Fim"
          htmlFor="ended_at"
          error={errors.ended_at?.message}
          hint="Opcional. Vazio = ativo até cancelar."
        >
          <input
            id="ended_at"
            type="date"
            {...register("ended_at")}
            disabled={isSubmitting}
            className={inputCn}
          />
        </Field>
      </div>

      <Field label="Notas" htmlFor="notes" error={errors.notes?.message}>
        <textarea
          id="notes"
          {...register("notes")}
          rows={3}
          maxLength={1000}
          disabled={isSubmitting}
          className={`${inputCn} resize-y`}
        />
      </Field>

      <div className="flex items-center justify-between pt-2">
        <div className="flex items-center gap-2">
          <Button type="submit" variant="primary" disabled={isSubmitting}>
            {isSubmitting ? "Salvando..." : isEdit ? "Salvar" : "Criar custo"}
          </Button>
          <Link href={cancelHref}>
            <Button variant="ghost" type="button">
              Cancelar
            </Button>
          </Link>
        </div>
        {isEdit && props.isAdmin && (
          <VoidCostButton
            costId={props.initialData.id}
            label={props.initialData.label}
            redirectTo={cancelHref}
            variant="button"
          />
        )}
      </div>
    </form>
  );
}

function CostCommissionBaseHint({
  operationMrr,
  partnerCommissionRules,
}: {
  operationMrr: number;
  partnerCommissionRules: PartnerCommissionRulesContext;
}): React.JSX.Element {
  const refPct = partnerCommissionReferenceTaxPctForActivated(
    partnerCommissionRules,
  );
  const base = computePartnerCommissionBaseOnPaid(operationMrr, refPct);
  return (
    <span>
      Base = recebido menos{" "}
      <FinancialValue
        kind="percent"
        value={refPct}
        maximumFractionDigits={2}
      />{" "}
      de referência (imposto real da operação não entra). MRR{" "}
      <FinancialValue kind="currency" value={operationMrr} /> → base{" "}
      <FinancialValue kind="currency" value={base} />.
    </span>
  );
}

const inputCn =
  "w-full bg-card border border-line rounded px-3 py-2 text-sm text-ink-soft placeholder:text-mute-soft focus:outline-none focus:border-line-strong disabled:opacity-50 disabled:cursor-not-allowed";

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
  hint?: React.ReactNode;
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

