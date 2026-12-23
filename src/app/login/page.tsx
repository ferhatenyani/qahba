import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Connexion" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-bg px-5 py-10">
      <div className="w-full max-w-[360px]">
        <p className="text-[26px] font-bold tracking-[-0.02em]">qehba</p>
        <p className="mt-1 text-sm text-muted">Clients, commandes et créances.</p>
        <LoginForm next={next ?? "/"} />
      </div>
    </main>
  );
}
