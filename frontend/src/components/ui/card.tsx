import { cn } from "@/lib/cn";
import type { HTMLAttributes, ReactNode } from "react";

export function Card({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-xl border border-borda bg-cartao", className)} {...rest} />;
}

export function CardTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-base font-bold text-texto">{children}</h2>
      {right}
    </div>
  );
}

/** Tabela no padrão do design: cabeçalho cinza em caixa alta, linhas zebradas. */
export function Th({ className, children, align = "left" }: { className?: string; children?: ReactNode; align?: "left" | "right" | "center" }) {
  return (
    <th
      className={cn(
        "whitespace-nowrap bg-[#f2f4f7] px-3.5 py-2.5 text-xs font-semibold uppercase tracking-[0.04em] text-[#475467]",
        align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left",
        className,
      )}
    >
      {children}
    </th>
  );
}

export function Td({ className, children, align = "left" }: { className?: string; children?: ReactNode; align?: "left" | "right" | "center" }) {
  return (
    <td
      className={cn(
        "border-t border-borda px-3.5 py-3 text-sm text-texto",
        align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left",
        className,
      )}
    >
      {children}
    </td>
  );
}

export const trClass = "even:bg-[#fafbfc]";

export function EmptyState({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      <p className="text-base font-bold text-texto">{title}</p>
      {text && <p className="max-w-md text-sm text-texto-2">{text}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Loading({ text = "Carregando…" }: { text?: string }) {
  return <p className="px-6 py-10 text-center text-sm text-texto-2">{text}</p>;
}
