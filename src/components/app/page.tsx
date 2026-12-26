"use client";

import * as React from "react";
import { ViewTransition } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/components/ui/core";

/** Wraps each page so navigations from the menus fade the old page out and raise the new one in. */
export function Page({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <ViewTransition enter={{ nav: "page", default: "none" }} exit={{ nav: "page", default: "none" }} default="none">
      <div className={cn("flex flex-col", className)}>{children}</div>
    </ViewTransition>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  back,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-5 md:mb-7">
      {back ? (
        <Link href={back.href} transitionTypes={["nav"]} className="-ml-1 mb-2 inline-flex h-9 items-center gap-1.5 rounded-md px-1 text-[14px] font-medium text-muted hover:text-ink md:h-8 md:text-[13px]">
          <ArrowLeft className="size-4" /> {back.label}
        </Link>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[26px] font-bold leading-tight tracking-[-0.025em] text-ink md:text-[30px]">{title}</h1>
          {description ? <div className="mt-1 text-[14px] text-muted">{description}</div> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}
