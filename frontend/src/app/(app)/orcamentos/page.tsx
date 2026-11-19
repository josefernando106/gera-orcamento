"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { QuoteTable, useQuoteRows } from "@/components/quote-table";
import { Header, PageBody } from "@/components/shell/header";
import { useOutbox } from "@/components/sync-agent";
import { STATUS_LABEL } from "@/components/ui/badges";
import { ButtonLink } from "@/components/ui/button";
import { Card, EmptyState, Loading } from "@/components/ui/card";
import { SearchInput, SelectField } from "@/components/ui/field";
import { useDebounced, useIndustries, useQuotes } from "@/lib/queries";
import type { Status } from "@/lib/types";

export default function OrcamentosPage() {
  const [busca, setBusca] = useState("");
  const [industria, setIndustria] = useState("");
  const [status, setStatus] = useState("");
  const q = useDebounced(busca);
  const { data, isLoading, error } = useQuotes({ q, industry_id: industria, status });
  const { data: industrias } = useIndustries();
  const outbox = useOutbox();

  const filtrando = Boolean(q || industria || status);
  // Pendentes locais entram na lista só quando não há filtro (o filtro roda no servidor).
  const rows = useQuoteRows(data, filtrando ? outbox.filter((e) => data?.some((d) => d.id === e.id)) : outbox);

  return (
    <>
      <Header title="Orçamentos" />
      <PageBody className="flex flex-col gap-5">
        <div className="flex justify-end">
          <ButtonLink href="/orcamentos/novo" icon={<Plus className="size-[18px]" />}>
            Lançar Orçamento
          </ButtonLink>
        </div>
        <div className="flex flex-col gap-3 md:flex-row">
          <SearchInput
            className="flex-1"
            placeholder="Buscar por cliente ou número"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            aria-label="Buscar orçamentos"
          />
          <SelectField
            className="md:w-[220px]"
            value={industria}
            onChange={(e) => setIndustria(e.target.value)}
            aria-label="Filtrar por indústria"
          >
            <option value="">Todas as indústrias</option>
            {industrias?.map((i) => (
              <option key={i.id} value={i.id}>
                {i.nome_fantasia || i.razao_social}
              </option>
            ))}
          </SelectField>
          <SelectField
            className="md:w-[200px]"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label="Filtrar por status"
          >
            <option value="">Todos os status</option>
            {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </SelectField>
        </div>
        <Card className="overflow-hidden">
          {isLoading ? (
            <Loading />
          ) : error ? (
            <EmptyState title="Não foi possível carregar" text={error.message} />
          ) : rows.length === 0 ? (
            <EmptyState
              title={filtrando ? "Nenhum orçamento encontrado" : "Nenhum orçamento ainda"}
              text={filtrando ? "Tente outra busca ou limpe os filtros." : "Clique em “Lançar Orçamento” para começar."}
            />
          ) : (
            <QuoteTable rows={rows} valorLabel="Valor total" />
          )}
        </Card>
      </PageBody>
    </>
  );
}
