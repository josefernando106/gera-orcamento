import { clsx } from "clsx";
import type { Status } from "@/lib/types";

const statusStyle: Record<Status, { label: string; cls: string }> = {
  rascunho: { label: "Rascunho", cls: "bg-rascunho-bg text-rascunho" },
  enviado: { label: "Enviado", cls: "bg-enviado-bg text-enviado" },
  aprovado: { label: "Aprovado", cls: "bg-aprovado-bg text-aprovado" },
  cancelado: { label: "Cancelado", cls: "bg-cancelado-bg text-cancelado" },
};

export const STATUS_LABEL: Record<Status, string> = {
  rascunho: "Rascunho",
  enviado: "Enviado",
  aprovado: "Aprovado",
  cancelado: "Cancelado",
};

export function Pill({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <span
      className={clsx(
        "inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-semibold",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: Status }) {
  const s = statusStyle[status];
  return <Pill className={s.cls}>{s.label}</Pill>;
}

export function SituacaoBadge({ completo }: { completo: boolean }) {
  return completo ? (
    <Pill className="bg-aprovado-bg text-aprovado">Completo</Pill>
  ) : (
    <Pill className="bg-alerta-bg text-alerta">Incompleto</Pill>
  );
}

/** Coluna "Sincronia": ícone do Figma + "Pendente", ou "Sincronizado". */
export function SyncStatus({ pendente }: { pendente: boolean }) {
  if (!pendente) return <span className="text-sm text-texto-2">Sincronizado</span>;
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-alerta">
      <span
        className="icone-mask size-3.5"
        style={{ maskImage: "url(/icons/sync-pendente.svg)" }}
        aria-hidden
      />
      Pendente
    </span>
  );
}
