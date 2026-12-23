import type { Metadata } from "next";
import { getFieldDefs, getSettings } from "@/server/data";
import { listTrash } from "@/server/actions";
import { SettingsView } from "@/components/views/settings-view";

export const metadata: Metadata = { title: "Paramètres" };

export default async function SettingsPage() {
  const [settings, fields, trash] = await Promise.all([getSettings(), getFieldDefs(), listTrash()]);
  return (
    <SettingsView
      settings={settings}
      fields={fields}
      trash={trash}
      username={process.env.AUTH_USERNAME ?? "admin"}
      usingDefaultPassword={!process.env.AUTH_PASSWORD_HASH}
      storage={process.env.DATABASE_URL ? "neon" : "local"}
      blob={!!process.env.BLOB_READ_WRITE_TOKEN}
    />
  );
}
