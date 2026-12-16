"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Search, Trash2 } from "lucide-react";
import { forwardRef, useEffect, useId, useImperativeHandle, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { SelectField, controlClass } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { ajustarQuantidade, itemTotal, passo, totais } from "@/lib/calc";
import { cn } from "@/lib/cn";
import { brl } from "@/lib/format";
import { useDebounced, useIndustries, useProducts } from "@/lib/queries";
import type { Product, Quote, QuoteInput } from "@/lib/types";

interface BItem {
  product: Product;
  quantidade: number;
}

export interface BuilderHandle {
  /** Troca a indústria e carrega os itens (usado por "Repetir" nas últimas compras). */
  load: (industryId: string, items: { product: Product; quantidade: number }[]) => void;
}

interface Props {
  client: { id: string; nome: string } | null;
  /** Id da conversa (ou número) para onde o orçamento é enviado. */
  to: string;
}

export const QuoteBuilder = forwardRef<BuilderHandle, Props>(function QuoteBuilder({ client, to }, ref) {
  const qc = useQueryClient();
  const toast = useToast();
  const { data: industries } = useIndustries();
  const [picked, setIndustryId] = useState<string>("");
  // Indústria padrão: a primeira da lista, até a pessoa escolher outra.
  const industryId = picked || industries?.[0]?.id || "";
  const [items, setItems] = useState<BItem[]>([]);
  const quoteId = useRef<string>(crypto.randomUUID());
  const disabled = !client;

  useImperativeHandle(ref, () => ({
    load: (ind, list) => {
      setIndustryId(ind);
      setItems(list);
    },
  }));

  const t = totais(
    items.map((i) => ({
      quantidade: i.quantidade,
      preco: Number(i.product.preco),
      ipi: Number(i.product.ipi),
      st: Number(i.product.st),
    })),
    0,
    0,
  );

  function add(p: Product) {
    setItems((xs) =>
      xs.some((x) => x.product.id === p.id)
        ? xs
        : [...xs, { product: p, quantidade: passo(p.venda_tipo, p.multiplo) }],
    );
  }

  const payload = (status: "rascunho" | "enviado"): QuoteInput => ({
    industry_id: industryId,
    client_id: client!.id,
    status,
    desconto_pct: "0",
    frete: "0",
    condicao_pagamento: null,
    transportadora: null,
    transportadora_fone: null,
    observacao: null,
    items: items.map((i) => ({ product_id: i.product.id, quantidade: String(i.quantidade) })),
  });

  const reset = () => {
    setItems([]);
    quoteId.current = crypto.randomUUID();
    qc.invalidateQueries({ queryKey: ["quotes"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const draft = useMutation({
    mutationFn: () => api.put<Quote>(`/quotes/${quoteId.current}`, payload("rascunho")),
    onSuccess: (q) => {
      toast(`Rascunho nº ${q.numero} salvo.`);
      reset();
    },
    onError: (e: Error) => toast(e.message, "erro"),
  });

  const send = useMutation({
    mutationFn: async () => {
      const q = await api.put<Quote>(`/quotes/${quoteId.current}`, payload("rascunho"));
      await api.post("/whatsapp/send-quote", { to, quote_id: q.id });
      return q;
    },
    onSuccess: (q) => {
      toast(`Orçamento nº ${q.numero} enviado no chat.`);
      qc.invalidateQueries({ queryKey: ["whatsapp"] });
      reset();
    },
    onError: (e: Error) => toast(e.message, "erro"),
  });

  const busy = draft.isPending || send.isPending;
  const canSubmit = !disabled && items.length > 0 && Boolean(industryId) && !busy;

  return (
    <section className={cn("flex flex-col gap-2.5 border-t border-borda p-4", disabled && "opacity-50")} aria-label="Montar orçamento">
      <h2 className="text-sm font-bold text-texto">Montar orçamento</h2>

      <SelectField
        aria-label="Indústria"
        value={industryId}
        disabled={disabled}
        onChange={(e) => {
          if (items.length && !window.confirm("Trocar de indústria limpa os itens do orçamento. Continuar?")) return;
          setItems([]);
          setIndustryId(e.target.value);
        }}
      >
        {!industries?.length && <option value="">Nenhuma indústria cadastrada</option>}
        {industries?.map((i) => (
          <option key={i.id} value={i.id}>
            {i.nome_fantasia || i.razao_social}
          </option>
        ))}
      </SelectField>

      <ProductSelect industryId={industryId || null} disabled={disabled} chosen={items.map((i) => i.product.id)} onPick={add} />

      {disabled ? (
        <p className="text-xs text-texto-2">Cadastre ou vincule o cliente para montar o orçamento.</p>
      ) : (
        <>
          {items.length > 0 && (
            <ul className="flex max-h-44 flex-col gap-1.5 overflow-y-auto" aria-label="Itens do orçamento">
              {items.map((it) => {
                const step = passo(it.product.venda_tipo, it.product.multiplo);
                return (
                  <li key={it.product.id} className="flex items-center gap-2 text-xs">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-texto">{it.product.descricao}</span>
                      <span className="text-texto-3">
                        {it.product.codigo} · {it.product.emb_label}
                      </span>
                    </span>
                    <input
                      type="number"
                      min={step}
                      step={step}
                      aria-label={`Quantidade de ${it.product.descricao}`}
                      className="h-8 w-16 rounded-lg border border-borda-forte bg-cartao px-2 text-center text-xs font-semibold text-texto outline-none focus:border-primaria"
                      value={it.quantidade}
                      onChange={(e) =>
                        setItems((xs) =>
                          xs.map((x) => (x.product.id === it.product.id ? { ...x, quantidade: Number(e.target.value) } : x)),
                        )
                      }
                      onBlur={() =>
                        setItems((xs) =>
                          xs.map((x) =>
                            x.product.id === it.product.id ? { ...x, quantidade: ajustarQuantidade(x.quantidade, step) } : x,
                          ),
                        )
                      }
                    />
                    <span className="w-[72px] text-right font-semibold text-texto">
                      {brl(itemTotal({ quantidade: it.quantidade, preco: Number(it.product.preco) }))}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remover ${it.product.descricao}`}
                      className="rounded-lg p-1 text-cancelado hover:bg-cancelado-bg"
                      onClick={() => setItems((xs) => xs.filter((x) => x.product.id !== it.product.id))}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="flex items-baseline justify-between">
            <span className="text-xs text-texto-2">
              Total · {items.length} {items.length === 1 ? "item" : "itens"}
            </span>
            <span className="text-lg font-bold text-primaria">{brl(t.total)}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" disabled={!canSubmit} loading={draft.isPending} onClick={() => draft.mutate()}>
              Salvar rascunho
            </Button>
            <Button
              className="bg-destaque hover:bg-destaque/90 disabled:bg-destaque/50"
              disabled={!canSubmit}
              loading={send.isPending}
              onClick={() => send.mutate()}
            >
              Enviar no chat
            </Button>
          </div>
        </>
      )}
    </section>
  );
});

/** Select de produtos com busca: abre a lista da indústria escolhida e adiciona ao clicar. */
function ProductSelect({
  industryId,
  disabled,
  chosen,
  onPick,
}: {
  industryId: string | null;
  disabled: boolean;
  chosen: string[];
  onPick: (p: Product) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const { data, isLoading } = useProducts(open ? industryId : null, dq, 1, 8);
  const box = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  return (
    <div ref={box} className="relative">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-texto-3" aria-hidden />
      <input
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label="Selecionar produto para adicionar"
        placeholder="Selecionar produto para adicionar"
        disabled={disabled || !industryId}
        className={cn(controlClass, "h-11 pl-10 pr-10 text-sm")}
        value={q}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
      />
      <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-texto-2" aria-hidden />
      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute inset-x-0 bottom-full z-30 mb-1 max-h-64 overflow-y-auto rounded-xl border border-borda bg-cartao py-1 shadow-lg"
        >
          {isLoading && <li className="px-3 py-2 text-xs text-texto-2">Carregando…</li>}
          {!isLoading && !data?.items.length && <li className="px-3 py-2 text-xs text-texto-2">Nenhum produto encontrado.</li>}
          {data?.items.map((p) => {
            const added = chosen.includes(p.id);
            return (
              <li key={p.id} role="option" aria-selected={added}>
                <button
                  type="button"
                  disabled={added}
                  onClick={() => {
                    onPick(p);
                    setQ("");
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-primaria-suave disabled:opacity-50"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-texto">{p.descricao}</span>
                    <span className="text-xs text-texto-3">
                      {p.codigo} · {p.emb_label}
                    </span>
                  </span>
                  <span className="text-xs font-semibold text-texto">{added ? "Adicionado" : brl(p.preco)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
