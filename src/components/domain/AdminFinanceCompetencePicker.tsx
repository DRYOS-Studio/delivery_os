"use client";

import { useRouter } from "next/navigation";
import { adminFinanceCompetenceHref } from "@/lib/utils/admin-finance-navigation";

type Props = {
  competenceYm: string;
};

export function AdminFinanceCompetencePicker({
  competenceYm,
}: Props): React.JSX.Element {
  const router = useRouter();

  return (
    <label
      className="flex flex-wrap items-center gap-2 text-sm text-ink"
      data-testid="finance-competence-picker"
    >
      <span className="font-medium">Competência</span>
      <input
        type="month"
        value={competenceYm}
        className="rounded border border-line bg-cream-paper px-2 py-1.5 font-mono text-sm"
        onChange={(e) => {
          const v = e.target.value;
          if (!v) return;
          router.push(adminFinanceCompetenceHref(v));
        }}
      />
    </label>
  );
}