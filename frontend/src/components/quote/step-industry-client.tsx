"use client";

import { clsx } from "clsx";
import { Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { ClientFormModal } from "@/components/forms/client-form";
import { Button } from "@/components/ui/button";
import { Card, Loading } from "@/components/ui/card";
import { SearchInput } from "@/components/ui/field";
import { useClients, useDebounced, useIndustries } from "@/lib/queries";
import type { WState } from "./state";

function RadioCard({
  selected,
  onSelect,
  title,
  subtitle,
}: {
  selected: boolean;
  onSelect: () => void;
  title: string;
  subtitle: ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={clsx(
        "flex w-full items-center gap-3.5 rounded-[10px] border px-3.5 py-2.5 text-left transition",
        selected ? "border-2 border-primaria bg-primaria-suave" : "border-borda bg-cartao hover:bg-sutil",
      )}
    >
      <span
        className={clsx(
          "flex size-[22px] shrink-0 items-center justify-center rounded-full border-2",
          selected ? "border-primaria" : "border-borda-forte",
        )}
        aria-hidden
      >
        {selected && <span className="size-2.5 rounded-full bg-primaria" />}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[15px] font-semibold text-texto">{title}</span>
        <span className="block truncate text-xs text-texto-2">{subtitle}</span>
      </span>
    </button>
  );
}

const join = (...xs: (string | number | null | undefined)[]) => xs.filter((x) => x !== null && x !== undefined && x !== "").join(" · ");

interface Props {
  state: WState;
  onIndustry: (i: { id: string; nome: string }) => void;
  onClient: (c: { id: string; nome: string }) => void;
  onContinue: () => void;
  onCancel: () => void;
  continuing: boolean;
}

export function StepIndustryClient({ state, onIndustry, onClient, onContinue, onCancel, continuing }: Props) {
  const [buscaInd, setBuscaInd] = useState("");
  const [buscaCli, setBuscaCli] = useState("");
  const { data: industrias, isLoading: li } = useIndustries(useDebounced(buscaInd));
  const { data: clientes, isLoading: lc } = useClients(useDebounced(buscaCli));
  const [novoCliente, setNovoCliente] = useState(0);

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_340px]">
      <div className="flex flex-col gap-5">
        <Card className="p-5">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-bold">Indústria</h2>
            <p className="text-[13px] text-texto-2">Mostra só os produtos da indústria escolhida</p>
          </div>
          <SearchInput
            placeholder="Buscar indústria por nome ou CNPJ"
            value={buscaInd}
            onChange={(e) => setBuscaInd(e.target.value)}
            aria-label="Buscar indústria"
          />
          <div className="mt-3 flex max-h-[300px] flex-col gap-2.5 overflow-y-auto" role="radiogroup" aria-label="Indústria">
            {li ? (
              <Loading />
            ) : !industrias?.length ? (
              <p className="py-4 text-center text-sm text-texto-2">
                Nenhuma indústria encontrada. Cadastre em <b>Indústrias</b>.
              </p>
            ) : (
              industrias.map((i) => {
                const nome = i.nome_fantasia || i.razao_social;
                return (
                  <RadioCard
                    key={i.id}
                    selected={state.industry?.id === i.id}
                    onSelect={() => onIndustry({ id: i.id, nome })}
                    title={nome}
                    subtitle={join(
                      `${i.produtos} produtos`,
                      i.cnpj,
                      i.cidade ? `${i.cidade}${i.uf ? `/${i.uf}` : ""}` : null,
                    )}
                  />
                );
              })
            )}
          </div>
        </Card>

        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-base font-bold">Cliente</h2>
            <Button variant="ghost" size="sm" icon={<Plus className="size-4" />} onClick={() => setNovoCliente((k) => k + 1)}>
              Cadastrar novo cliente
            </Button>
          </div>
          <SearchInput
            placeholder="Buscar cliente por nome ou CNPJ"
            value={buscaCli}
            onChange={(e) => setBuscaCli(e.target.value)}
            aria-label="Buscar cliente"
          />
          <div className="mt-3 flex max-h-[330px] flex-col gap-2.5 overflow-y-auto" role="radiogroup" aria-label="Cliente">
            {lc ? (
              <Loading />
            ) : !clientes?.length ? (
              <p className="py-4 text-center text-sm text-texto-2">Nenhum cliente encontrado.</p>
            ) : (
              clientes.map((c) => (
                <RadioCard
                  key={c.id}
                  selected={state.client?.id === c.id}
                  onSelect={() => onClient({ id: c.id, nome: c.nome })}
                  title={c.nome}
                  subtitle={join(c.cnpj, c.cidade, c.uf) || c.telefone || "Cadastro incompleto"}
                />
              ))
            )}
          </div>
        </Card>
      </div>

      <Card className="p-5 lg:sticky lg:top-[100px]">
        <h2 className="mb-3 text-base font-bold">Resumo</h2>
        <dl className="flex flex-col gap-2.5 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-texto-2">Indústria</dt>
            <dd className="truncate text-right">{state.industry?.nome ?? "—"}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-texto-2">Cliente</dt>
            <dd className="truncate text-right">{state.client?.nome ?? "—"}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-texto-2">Qtd. de produtos</dt>
            <dd>{state.items.length || "—"}</dd>
          </div>
        </dl>
        <Button
          size="lg"
          full
          className="mt-5"
          disabled={!state.industry || !state.client}
          loading={continuing}
          onClick={onContinue}
        >
          Continuar
        </Button>
        <Button variant="secondary" full className="mt-2.5" onClick={onCancel}>
          Cancelar
        </Button>
      </Card>

      {novoCliente > 0 && (
        <ClientFormModal
          key={novoCliente}
          open
          client={null}
          onClose={() => setNovoCliente(0)}
          onSaved={(c) => onClient({ id: c.id, nome: c.nome })}
        />
      )}
    </div>
  );
}
