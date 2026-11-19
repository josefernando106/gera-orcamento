"use client";

import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { StatusBadge, SyncStatus } from "@/components/ui/badges";
import { Td, Th, trClass } from "@/components/ui/card";
import { brl, dataBR, numero } from "@/lib/format";
import type { OutboxEntry } from "@/lib/outbox";
import type { QuoteSummary, Status } from "@/lib/types";

export interface QuoteRow {
  id: string;
  numero: number | null;
  cliente: string;
  industria: string;
  data: string;
  total: number;
  status: Status;
  pendente: boolean;
  erro?: string;
}

/** Junta os orçamentos do servidor com os que ainda estão só neste aparelho. */
export function useQuoteRows(server: QuoteSummary[] | undefined, outbox: OutboxEntry[]): QuoteRow[] {
  return useMemo(() => {
    const local = new Map(outbox.map((e) => [e.id, e]));
    const rows: QuoteRow[] = (server ?? []).map((q) => {
      const pend = local.get(q.id);
      local.delete(q.id);
      return {
        id: q.id,
        numero: q.numero,
        cliente: pend?.meta.cliente_nome ?? q.cliente_nome,
        industria: pend?.meta.industria_nome ?? q.industria_nome,
        data: pend ? pend.savedAt.slice(0, 10) : q.emissao,
        total: pend ? pend.meta.total : Number(q.total),
        status: pend?.meta.status ?? q.status,
        pendente: Boolean(pend),
        erro: pend?.error,
      };
    });
    const onlyLocal: QuoteRow[] = [...local.values()].map((e) => ({
      id: e.id,
      numero: e.meta.numero ?? null,
      cliente: e.meta.cliente_nome,
      industria: e.meta.industria_nome,
      data: e.savedAt.slice(0, 10),
      total: e.meta.total,
      status: e.meta.status,
      pendente: true,
      erro: e.error,
    }));
    return [...onlyLocal, ...rows];
  }, [server, outbox]);
}

export function QuoteTable({ rows, valorLabel = "Valor" }: { rows: QuoteRow[]; valorLabel?: string }) {
  const router = useRouter();
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[860px] border-collapse">
        <thead>
          <tr>
            <Th className="w-[90px]">Nº</Th>
            <Th>Cliente</Th>
            <Th>Indústria</Th>
            <Th>Data</Th>
            <Th align="right">{valorLabel}</Th>
            <Th>Status</Th>
            <Th>Sincronia</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.id}
              className={`${trClass} cursor-pointer hover:bg-primaria-suave/50`}
              onClick={() => router.push(`/orcamentos/${r.id}`)}
            >
              <Td className="font-bold">{r.numero ? numero(r.numero) : "—"}</Td>
              <Td>{r.cliente}</Td>
              <Td>{r.industria}</Td>
              <Td>{dataBR(r.data)}</Td>
              <Td align="right" className="tabular-nums">
                {brl(r.total)}
              </Td>
              <Td>
                <StatusBadge status={r.status} />
              </Td>
              <Td>
                {r.erro ? (
                  <span className="text-xs font-semibold text-cancelado" title={r.erro}>
                    Erro ao enviar
                  </span>
                ) : (
                  <SyncStatus pendente={r.pendente} />
                )}
              </Td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
