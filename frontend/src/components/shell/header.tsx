"use client";

import { useQueryClient } from "@tanstack/react-query";
import { LogOut, Menu, User, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { iniciais } from "@/lib/format";
import { clearOutbox, getOutbox } from "@/lib/outbox";
import { useProfile } from "@/lib/queries";
import { supabase } from "@/lib/supabase/client";
import { Logo, NavItems } from "./sidebar";

function AvatarMenu() {
  const { data: profile } = useProfile();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const qc = useQueryClient();

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  async function sair() {
    const pendentes = getOutbox().length;
    if (
      pendentes > 0 &&
      !window.confirm(
        `Há ${pendentes} orçamento(s) ainda não enviado(s) ao servidor neste aparelho. Se sair agora, eles serão descartados. Sair mesmo assim?`,
      )
    ) {
      return;
    }
    await supabase().auth.signOut();
    clearOutbox();
    qc.clear();
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Menu do perfil"
        aria-expanded={open}
        className="flex size-9 items-center justify-center rounded-full bg-primaria-suave text-[13px] font-semibold text-primaria"
      >
        {iniciais(profile?.nome)}
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-30 w-56 rounded-xl border border-borda bg-cartao p-1.5 shadow-lg">
          <div className="border-b border-borda px-3 pb-2 pt-1.5">
            <p className="truncate text-sm font-semibold">{profile?.nome ?? "—"}</p>
            {profile?.login && <p className="truncate text-xs text-texto-2">{profile.login}</p>}
          </div>
          <Link
            href="/perfil"
            onClick={() => setOpen(false)}
            className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-sutil"
          >
            <User className="size-4" /> Perfil
          </Link>
          <button
            type="button"
            onClick={sair}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-cancelado hover:bg-cancelado-bg"
          >
            <LogOut className="size-4" /> Sair
          </button>
        </div>
      )}
    </div>
  );
}

/** Cabeçalho desktop do design: só título + perfil (76px). No celular, abre o menu. */
export function Header({ title }: { title: ReactNode }) {
  const [drawer, setDrawer] = useState(false);
  return (
    <>
      <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-borda bg-cartao px-4 lg:h-[76px] lg:px-8">
        <button
          type="button"
          className="-ml-1 rounded-lg p-2 text-texto lg:hidden"
          onClick={() => setDrawer(true)}
          aria-label="Abrir menu"
        >
          <Menu className="size-5" />
        </button>
        <h1 className="min-w-0 flex-1 truncate text-xl font-bold text-texto lg:text-2xl">{title}</h1>
        <AvatarMenu />
      </header>
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-[#16202a]/50" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 flex w-64 flex-col gap-6 bg-cartao px-3 py-5 shadow-xl">
            <div className="flex items-center justify-between">
              <Logo />
              <button type="button" onClick={() => setDrawer(false)} aria-label="Fechar menu" className="rounded-lg p-2">
                <X className="size-5" />
              </button>
            </div>
            <NavItems onNavigate={() => setDrawer(false)} />
          </div>
        </div>
      )}
    </>
  );
}

export function PageBody({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-[1280px] px-4 pb-8 pt-6 lg:px-8 ${className}`}>{children}</div>;
}
