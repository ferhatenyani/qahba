import { ClientView } from "@/components/views/client";

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ClientView id={Number(id)} />;
}
