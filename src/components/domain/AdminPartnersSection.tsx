"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createReferralPartnerAction } from "@/lib/actions/referral-partners";
import type { ReferralPartnerRow } from "@/lib/db/queries/referral-partners";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";

type Props = {
  partners: ReferralPartnerRow[];
};

export function AdminPartnersSection({ partners }: Props): React.JSX.Element {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [paymentDay, setPaymentDay] = useState("");

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const fd = new FormData();
    fd.set("name", name);
    fd.set("email", email);
    if (paymentDay) fd.set("commission_payment_day", paymentDay);
    const r = await createReferralPartnerAction(fd);
    if (!r.ok) {
      window.alert(r.error);
      setBusy(false);
      return;
    }
    setName("");
    setEmail("");
    setPaymentDay("");
    setBusy(false);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <Card className="p-4">
        <h3 className="font-display text-base text-ink font-semibold mb-3">
          Novo parceiro indicador
        </h3>
        <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2">
          <input
            className="w-full border border-line rounded px-3 py-2 text-sm"
            placeholder="Nome (ex.: Jonathan)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <input
            type="email"
            className="w-full border border-line rounded px-3 py-2 text-sm"
            placeholder="E-mail de contato (opcional)"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <input
            type="number"
            min={1}
            max={30}
            className="w-full border border-line rounded px-3 py-2 text-sm"
            placeholder="Dia de pagamento (1–30, opcional)"
            value={paymentDay}
            onChange={(e) => setPaymentDay(e.target.value)}
          />
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded bg-ink text-bg text-sm font-medium disabled:opacity-50"
            >
              Cadastrar parceiro
            </button>
          </div>
        </form>
      </Card>

      <Card className="p-0 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-surface border-b border-line text-left">
            <tr>
              <th className="px-4 py-2 font-mono text-[10px] uppercase text-mute">Nome</th>
              <th className="px-4 py-2 font-mono text-[10px] uppercase text-mute">Dia pgto.</th>
              <th className="px-4 py-2 font-mono text-[10px] uppercase text-mute">Login</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {partners.map((p) => (
              <tr key={p.id} className="border-b border-line last:border-0">
                <td className="px-4 py-3 text-ink">{p.name}</td>
                <td className="px-4 py-3 font-mono text-xs text-mute">
                  {p.commissionPaymentDay ?? "—"}
                </td>
                <td className="px-4 py-3">
                  {p.profileId ? (
                    <Pill variant="ok">Vinculado</Pill>
                  ) : (
                    <Pill variant="neutral">Sem login</Pill>
                  )}
                </td>
                <td className="px-4 py-3 text-right">
                  <Link
                    href={`/admin/parceiros/${p.id}`}
                    className="text-oak hover:underline text-sm"
                  >
                    Abrir
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {partners.length === 0 ? (
          <p className="p-4 text-sm text-mute">Nenhum parceiro cadastrado.</p>
        ) : null}
      </Card>
    </div>
  );
}