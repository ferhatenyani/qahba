import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-start justify-center gap-3 px-6 md:px-16">
      <p className="text-[18px] font-bold tracking-[-0.02em]">qehba</p>
      <h1 className="text-[24px] font-bold">Page introuvable</h1>
      <p className="text-sm text-muted">Cette adresse ne correspond à aucune page de l&apos;application.</p>
      <Link href="/" className="mt-2 inline-flex h-10 items-center rounded-sm bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover">
        Retour au tableau de bord
      </Link>
    </main>
  );
}
