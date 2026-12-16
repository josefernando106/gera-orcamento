"use client";

import { clsx } from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

const NAV = [
  { items: [{ href: "/", label: "Início", icon: "inicio" }] },
  {
    title: "Indústria",
    items: [
      { href: "/industrias", label: "Indústrias", icon: "industrias" },
      { href: "/produtos", label: "Produtos", icon: "produtos" },
    ],
  },
  {
    title: "Cliente",
    items: [
      { href: "/orcamentos", label: "Orçamentos", icon: "orcamentos" },
      { href: "/clientes", label: "Clientes", icon: "clientes" },
    ],
  },
  {
    title: "Contato",
    items: [
      { href: "/whatsapp", label: "WhatsApp", icon: "whatsapp" },
      { href: "/contatos", label: "Contatos", icon: "contatos" },
    ],
  },
  { items: [{ href: "/perfil", label: "Perfil", icon: "perfil" }] },
];

export function Logo() {
  return (
    <div className="flex items-center gap-2.5 px-3 py-1">
      <div className="flex size-[30px] items-center justify-center rounded-[7px] bg-primaria text-[17px] font-bold text-inverso">
        G
      </div>
      <span className="whitespace-nowrap text-lg font-bold text-primaria">Gerar Orçamento</span>
    </div>
  );
}

/** Itens do menu. O item ativo depende da URL, por isso fica dentro de <Suspense>. */
export function NavItems({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Suspense fallback={<NavList path={null} onNavigate={onNavigate} />}>
      <NavWithPath onNavigate={onNavigate} />
    </Suspense>
  );
}

function NavWithPath({ onNavigate }: { onNavigate?: () => void }) {
  return <NavList path={usePathname()} onNavigate={onNavigate} />;
}

function NavList({ path, onNavigate }: { path: string | null; onNavigate?: () => void }) {
  return (
    <nav className="flex min-h-0 w-full flex-col gap-4 overflow-y-auto" aria-label="Menu principal">
      {NAV.map((group) => (
        <div key={group.items[0].href} className="flex flex-col gap-1">
          {group.title && (
            <p className="px-3 pb-1 text-[11px] font-normal uppercase tracking-wider text-texto-2">{group.title}</p>
          )}
          {group.items.map((item) => {
            const active = path !== null && (item.href === "/" ? path === "/" : path.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={clsx(
                  "flex h-11 items-center gap-3 rounded-[10px] px-3 text-[15px] transition-colors",
                  active
                    ? "bg-primaria-suave font-semibold text-primaria"
                    : "font-medium text-texto-2 hover:bg-sutil",
                )}
              >
                <span
                  className="icone-mask size-5"
                  style={{ maskImage: `url(/icons/${item.icon}.svg)` }}
                  aria-hidden
                />
                {item.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-6 border-r border-borda bg-cartao px-3 py-5 lg:flex">
      <Logo />
      <NavItems />
    </aside>
  );
}
