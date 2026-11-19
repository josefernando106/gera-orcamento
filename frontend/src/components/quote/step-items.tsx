"use client";

import { clsx } from "clsx";
import { CircleCheck, Copy, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, Loading } from "@/components/ui/card";
import { SearchInput } from "@/components/ui/field";
import { ajustarQuantidade, descricaoQtd, itemTotal, passo } from "@/lib/calc";
import { brl, dataBR, qtd } from "@/lib/format";
import { useDebounced, useProducts } from "@/lib/queries";
import type { Product } from "@/lib/types";
import { calcState, type WItem, type WState } from "./state";

function QtyInput({ item, onChange }: { item: WItem; onChange: (q: number) => void }) {
  const step = passo(item.venda_tipo, item.multiplo);
  const [text, setText] = useState(qtd(item.quantidade));
  const commit = () => {
    const n = ajustarQuantidade(Number(text.replace(",", ".")), step);
    setText(qtd(n));
    if (n !== item.quantidade) onChange(n);
  };
  return (
    <input
      type="text"
      inputMode={step === 1 ? "numeric" : "decimal"}
      value={text}
      onChange={(e) => setText(e.target.value.replace(/[^\d.,]/g, ""))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
      onFocus={(e) => e.target.select()}
      aria-label={`Quantidade de ${item.descricao}${item.venda_tipo === "peso" ? ` (kg, múltiplos de ${qtd(step)})` : ""}`}
      title={item.venda_tipo === "peso" ? `Múltiplos de ${qtd(step)} kg` : undefined}
      className="h-10 w-[52px] shrink-0 rounded-lg border border-borda-forte bg-cartao text-center text-[15px] font-semibold outline-none focus:border-primaria focus:ring-2 focus:ring-primaria/15"
    />
  );
}

interface Props {
  state: WState;
  onAdd: (p: Product) => void;
  onQty: (productId: string, q: number) => void;
  onRemove: (productId: string) => void;
  onUndoLastOrder: () => void;
  onContinue: () => void;
}

export function StepItems({ state, onAdd, onQty, onRemove, onUndoLastOrder, onContinue }: Props) {
  const [busca, setBusca] = useState("");
  const [size, setSize] = useState(60);
  const q = useDebounced(busca);
  const { data, isLoading, isFetching } = useProducts(state.industry?.id ?? null, q, 1, size);
  const added = new Set(state.items.map((i) => i.product_id));
  const t = calcState(state);

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[1fr_430px]">
      <Card className="flex min-h-0 flex-col p-4">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-bold">Catálogo {state.industry?.nome}</h2>
          <p className="text-[13px] text-texto-2">{data ? `${data.total} produtos` : ""}</p>
        </div>
        <SearchInput
          placeholder="Buscar produto por nome ou código"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          aria-label="Buscar produto"
        />
        <div className="mt-3 flex items-center justify-between rounded-t-lg bg-[#f2f4f7] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#475467]">
          <span>Produto</span>
          <span className="mr-[140px] hidden sm:inline">Preço</span>
        </div>
        {isLoading ? (
          <Loading />
        ) : !data?.items.length ? (
          <p className="py-10 text-center text-sm text-texto-2">
            {q ? "Nenhum produto encontrado." : "Esta indústria ainda não tem produtos. Cadastre em Produtos."}
          </p>
        ) : (
          <ul className="flex flex-col">
            {data.items.map((p) => {
              const isAdded = added.has(p.id);
              return (
                <li
                  key={p.id}
                  className={clsx(
                    "flex items-center gap-3 border-b border-borda px-3.5 py-2.5 last:border-b-0",
                    isAdded && "border-l-4 border-l-destaque bg-destaque-suave pl-2.5",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p className={clsx("truncate text-[15px]", isAdded ? "font-semibold" : "font-medium")}>
                      {p.descricao}
                    </p>
                    <p className="text-xs text-texto-2">
                      {p.codigo} · {p.venda_tipo === "peso" ? `KG (de ${qtd(p.multiplo ?? 1)} em ${qtd(p.multiplo ?? 1)})` : p.emb_label}
                    </p>
                  </div>
                  <p className="w-[86px] shrink-0 text-right text-[15px] tabular-nums">
                    {brl(p.preco)}
                    {p.venda_tipo === "peso" && <span className="block text-[11px] text-texto-2">por kg</span>}
                  </p>
                  {isAdded ? (
                    <span className="inline-flex h-9 w-[118px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-destaque bg-cartao text-sm font-medium text-destaque">
                      <CircleCheck className="size-4" aria-hidden /> Adicionado
                    </span>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      className="w-[118px]"
                      icon={<Plus className="size-4" />}
                      onClick={() => onAdd(p)}
                    >
                      Adicionar
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {data && data.total > data.items.length && (
          <Button variant="ghost" className="mt-2 self-center" loading={isFetching} onClick={() => setSize((s) => s + 60)}>
            Mostrar mais produtos ({data.total - data.items.length})
          </Button>
        )}
      </Card>

      <Card className="flex flex-col p-4 xl:sticky xl:top-[100px]">
        <div className="mb-3 flex items-center gap-2">
          <h2 className="text-base font-bold">Itens do orçamento</h2>
          <span className="rounded-full bg-primaria px-2 py-0.5 text-xs font-bold text-inverso">{state.items.length}</span>
        </div>

        {state.lastOrder && (
          <div className="mb-3 flex items-center gap-2.5 rounded-[10px] bg-destaque-suave px-3 py-2.5 text-xs text-[#17613f]">
            <Copy className="size-4 shrink-0" aria-hidden />
            <p className="flex-1">
              Último pedido ({dataBR(state.lastOrder.emissao).slice(0, 5)}) carregado: {state.lastOrder.count} itens. Ajuste o
              que mudou.
            </p>
            <button type="button" onClick={onUndoLastOrder} className="font-semibold text-primaria hover:underline">
              Desfazer
            </button>
          </div>
        )}

        {state.items.length === 0 ? (
          <p className="py-10 text-center text-sm text-texto-2">Adicione produtos do catálogo ao lado.</p>
        ) : (
          <ul className="flex max-h-[min(52dvh,460px)] flex-col overflow-y-auto pr-1">
            {state.items.map((i) => (
              <li key={i.product_id} className="flex items-center gap-2.5 border-b border-borda py-2.5 last:border-b-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{i.descricao}</p>
                  <p className="truncate text-xs text-texto-2">
                    {i.codigo} · {descricaoQtd(i.venda_tipo, i.emb_tipo, i.unidades_por_emb, i.quantidade)} × {brl(i.preco)}
                  </p>
                </div>
                <QtyInput key={i.quantidade} item={i} onChange={(n) => onQty(i.product_id, n)} />
                <p className="w-[92px] shrink-0 text-right text-sm font-bold tabular-nums">{brl(itemTotal({ quantidade: i.quantidade, preco: Number(i.preco) }))}</p>
                <button
                  type="button"
                  onClick={() => onRemove(i.product_id)}
                  className="rounded-lg p-1.5 text-cancelado hover:bg-cancelado-bg"
                  aria-label={`Remover ${i.descricao}`}
                >
                  <Trash2 className="size-[18px]" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-3 border-t border-borda pt-3">
          <div className="flex justify-between text-sm">
            <span className="text-texto-2">Qtd. de produtos</span>
            <span className="font-semibold tabular-nums">{qtd(t.qtdProdutos)}</span>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-base font-bold">Total</span>
            <span className="text-[22px] font-bold text-primaria tabular-nums">{brl(t.subtotal + t.ipi + t.st)}</span>
          </div>
          <Button size="lg" full className="mt-3" disabled={!state.items.length} onClick={onContinue}>
            Continuar para revisão
          </Button>
        </div>
      </Card>
    </div>
  );
}
