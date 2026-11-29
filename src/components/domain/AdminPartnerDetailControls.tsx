"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  addPartnerReferralAction,
  invitePartnerPortalUserAction,
  recordPartnerPayoutAction,
} from "@/lib/actions/referral-partners";
import type { PartnerReferralLink } from "@/lib/db/queries/referral-partners";
import { Card } from "@/components/ui/Card";

type ClientPick = { id: string; name: string };

type Props = {
  partnerId: string;
  partnerName: string;
  profileLinked: boolean;
  referrals: PartnerReferralLink[];
  clients: ClientPick[];
};

export function AdminPartnerDetailControls({
  partnerId,
  partnerName,
  profileLinked,
  referrals,
  clients,
}: Props): React.JSX.Element {
  const router = useRouter();
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState(partnerName);
  const [clientId, setClientId] = useState("");
  const [payoutClientId, setPayoutClientId] = useState("");
  const [payoutAmount, setPayoutAmount] = useState("");
  const [payoutCompetence, setPayoutCompetence] = useState("");
  const [payoutPaidOn, setPayoutPaidOn] = useState("");
  const [busy, setBusy] = useState(false);

  async function onInvite(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const fd = new FormData();
    fd.set("partner_id", partnerId);
    fd.set("email", inviteEmail);
    fd.set("name", inviteName);
    const r = await invitePartnerPortalUserAction(fd);
    setBusy(false);
    if (!r.ok) {
      window.alert(r.error);
      return;
    }
    window.alert(
      r.data.mode === "invited"
        ? "Convite enviado por e-mail (Supabase Auth)."
        : "Usuário existente vinculado como parceiro.",
    );
    router.refresh();
  }

  async function onAddReferral(e: React.FormEvent) {
    e.preventDefault();
    if (!clientId) return;
    setBusy(true);
    const fd = new FormData();
    fd.set("partner_id", partnerId);
    fd.set("client_id", clientId);
    const r = await addPartnerReferralAction(fd);
    setBusy(false);
    if (!r.ok) {
      window.alert(r.error);
      return;
    }
    setClientId("");
    router.refresh();
  }

  async function onPayout(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const fd = new FormData();
    fd.set("partner_id", partnerId);
    fd.set("client_id", payoutClientId);
    fd.set("competence", payoutCompetence);
    fd.set("amount", payoutAmount);
    fd.set("paid_on", payoutPaidOn);
    const r = await recordPartnerPayoutAction(fd);
    setBusy(false);
    if (!r.ok) {
      window.alert(r.error);
      return;
    }
    setPayoutAmount("");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link
          href={`/admin/parceiros/${partnerId}/previa`}
          className="inline-flex items-center px-4 py-2 rounded border border-line text-sm text-ink hover:bg-surface transition-colors"
        >
          Ver como parceiro
        </Link>
        <p className="text-xs text-mute">
          Prévia somente leitura — mesma visão do portal /parceiro.
        </p>
      </div>

      <Card className="p-4 space-y-3">
        <h3 className="font-display text-base text-ink font-semibold">
          Acesso ao portal
        </h3>
        {profileLinked ? (
          <p className="text-sm text-mute">
            Login já vinculado. Para redefinir senha, use o fluxo de recuperação do
            Supabase Auth no e-mail do parceiro.
          </p>
        ) : (
          <form onSubmit={onInvite} className="grid gap-3 sm:grid-cols-2">
            <input
              type="email"
              required
              className="border border-line rounded px-3 py-2 text-sm"
              placeholder="E-mail do login"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
            />
            <input
              required
              className="border border-line rounded px-3 py-2 text-sm"
              placeholder="Nome no perfil"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
            />
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded bg-ink text-bg text-sm disabled:opacity-50"
              >
                Convidar / vincular login
              </button>
            </div>
          </form>
        )}
      </Card>

      <Card className="p-4 space-y-3">
        <h3 className="font-display text-base text-ink font-semibold">Indicações</h3>
        <ul className="text-sm space-y-1">
          {referrals.map((r) => (
            <li key={r.id} className="text-ink">
              {r.clientName}
            </li>
          ))}
          {referrals.length === 0 ? (
            <li className="text-mute">Nenhuma indicação vinculada.</li>
          ) : null}
        </ul>
        <form onSubmit={onAddReferral} className="flex flex-wrap gap-2 items-end">
          <select
            className="border border-line rounded px-3 py-2 text-sm min-w-[12rem]"
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            required
          >
            <option value="">Cliente indicado…</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 rounded border border-line text-sm disabled:opacity-50"
          >
            Vincular cliente
          </button>
        </form>
        <p className="text-xs text-mute">
          Comissões recorrentes: marque <code className="font-mono">referral_partner_id</code>{" "}
          no custo da operação (categoria Comissões). CAC de indicação: campo equivalente no CAC
          do cliente.
        </p>
      </Card>

      <Card className="p-4 space-y-3">
        <h3 className="font-display text-base text-ink font-semibold">
          Registrar pagamento
        </h3>
        <form onSubmit={onPayout} className="grid gap-3 sm:grid-cols-2">
          <select
            className="border border-line rounded px-3 py-2 text-sm"
            value={payoutClientId}
            onChange={(e) => setPayoutClientId(e.target.value)}
          >
            <option value="">Cliente (opcional)</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            required
            className="border border-line rounded px-3 py-2 text-sm"
            value={payoutCompetence}
            onChange={(e) => setPayoutCompetence(e.target.value)}
            title="Competência (1º dia do mês)"
          />
          <input
            type="number"
            step="0.01"
            min="0"
            required
            className="border border-line rounded px-3 py-2 text-sm"
            placeholder="Valor pago (R$)"
            value={payoutAmount}
            onChange={(e) => setPayoutAmount(e.target.value)}
          />
          <input
            type="date"
            required
            className="border border-line rounded px-3 py-2 text-sm"
            value={payoutPaidOn}
            onChange={(e) => setPayoutPaidOn(e.target.value)}
            title="Data do pagamento"
          />
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded bg-sage-deep text-bg text-sm disabled:opacity-50"
            >
              Salvar pagamento
            </button>
          </div>
        </form>
      </Card>
    </div>
  );
}