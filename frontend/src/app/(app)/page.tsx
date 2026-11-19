"use client";

import Link from "next/link";
import { QuoteTable, useQuoteRows } from "@/components/quote-table";
import { Header, PageBody } from "@/components/shell/header";
import { useOutbox } from "@/components/sync-agent";
import { ButtonLink } from "@/components/ui/button";
import { Card, EmptyState, Loading } from "@/components/ui/card";
import { brl } from "@/lib/format";
import { useDashboard } from "@/lib/queries";

function Kpi({ label, value }: { label: string; value: string | number }) {
  return (
    <Card className="flex flex-col gap-1 p-3.5">
      <p className="text-[13px] font-medium text-texto-2">{label}</p>
      <p className="text-2xl font-bold tracking-[-0.02em] text-primaria tabular-nums">{value}</p>
    </Card>
  );
}

export default function InicioPage() {
  const { data, isLoading, error } = useDashboard();
  const outbox = useOutbox();
  const rows = useQuoteRows(data?.ultimos, outbox).slice(0, 5 + outbox.length);
  const pendentesLocais = outbox.filter((e) => !data?.ultimos.some((q) => q.id === e.id)).length;

  return (
    <>
      <Header title="Início" />
      <PageBody className="flex flex-col gap-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <Kpi label="Orçamentos do mês" value={data?.orcamentos_mes ?? "—"} />
          <Kpi label="Valor total" value={data ? brl(data.valor_total_mes) : "—"} />
          <Kpi label="Pendentes de envio" value={data ? data.pendentes_envio + pendentesLocais : "—"} />
        </div>
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3">
            <h2 className="text-base font-bold">Últimos orçamentos</h2>
            <Link href="/orcamentos" className="flex min-h-11 items-center text-sm font-semibold text-primaria">
              Ver todos
            </Link>
          </div>
          {isLoading ? (
            <Loading />
          ) : error ? (
            <EmptyState title="Não foi possível carregar" text={error.message} />
          ) : rows.length === 0 ? (
            <EmptyState
              title="Nenhum orçamento ainda"
              text="Comece cadastrando suas indústrias, produtos e clientes, depois lance o primeiro orçamento."
              action={<ButtonLink href="/orcamentos/novo">Lançar Orçamento</ButtonLink>}
            />
          ) : (
            <QuoteTable rows={rows} />
          )}
        </Card>
      </PageBody>
    </>
  );
}
