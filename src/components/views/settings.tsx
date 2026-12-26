"use client";

import * as React from "react";
import { Download, LogOut } from "lucide-react";
import { Page, PageHeader } from "@/components/app/page";
import { useData } from "@/components/app/provider";
import { Button, Card, Field, Input, SectionTitle } from "@/components/ui/core";
import { report } from "@/components/ui/toast";
import { saveCompany } from "@/server/actions";
import { logout } from "@/server/auth-actions";
import { exportAll } from "@/lib/export";
import { plural } from "@/lib/format";

export function SettingsView() {
  const { L, company } = useData();
  const [name, setName] = React.useState(company.name);
  const [phone, setPhone] = React.useState(company.phone);
  const [address, setAddress] = React.useState(company.address);
  const [pending, start] = React.useTransition();
  const [exporting, setExporting] = React.useState(false);

  return (
    <Page>
      <PageHeader title="Paramètres" />
      <div className="flex max-w-2xl flex-col gap-5">
        <Card className="p-4 md:p-5">
          <SectionTitle>Vos informations</SectionTitle>
          <p className="-mt-2 mb-4 text-[14px] text-muted">Affichées en haut des relevés de compte envoyés aux clients.</p>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                report(await saveCompany({ name, phone, address }));
              });
            }}
          >
            <Field label="Nom de l'entreprise">
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Téléphone">
              <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </Field>
            <Field label="Adresse">
              <Input value={address} onChange={(e) => setAddress(e.target.value)} />
            </Field>
            <div>
              <Button type="submit" variant="primary" loading={pending}>
                Enregistrer
              </Button>
            </div>
          </form>
        </Card>

        <Card className="p-4 md:p-5">
          <SectionTitle>Sauvegarde</SectionTitle>
          <p className="-mt-2 mb-4 text-[14px] text-muted">
            Télécharge un fichier Excel avec tous les clients, commandes et paiements ({plural(L.clients.length, "client")}, {plural(L.orders.length, "commande")},{" "}
            {plural(L.payments.length, "paiement")}). Il s&apos;ouvre aussi dans Google Sheets.
          </p>
          <Button
            loading={exporting}
            onClick={() => {
              setExporting(true);
              exportAll(L)
                .catch(() => report({ ok: false, error: "L'export a échoué." }))
                .finally(() => setExporting(false));
            }}
          >
            {exporting ? null : <Download />} Télécharger tout (Excel)
          </Button>
        </Card>

        <Card className="p-4 md:p-5">
          <SectionTitle>Compte</SectionTitle>
          <form action={logout}>
            <Button type="submit" variant="danger">
              <LogOut /> Se déconnecter
            </Button>
          </form>
        </Card>
      </div>
    </Page>
  );
}
