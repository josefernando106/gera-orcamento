import { passo, totais } from "@/lib/calc";
import { parseDecimal } from "@/lib/format";
import type { OutboxEntry } from "@/lib/outbox";
import type { Product, Quote, QuoteInput, Status, VendaTipo } from "@/lib/types";

export interface WItem {
  product_id: string;
  codigo: string;
  descricao: string;
  venda_tipo: VendaTipo;
  emb_tipo: string | null;
  unidades_por_emb: number | null;
  multiplo: string | null;
  emb_label: string;
  preco: string;
  ipi: string;
  st: string;
  quantidade: number;
}

export interface WState {
  v: 1;
  id: string;
  step: 1 | 2 | 3;
  numero: number | null;
  status: Status;
  onServer: boolean;
  dirty: boolean;
  industry: { id: string; nome: string } | null;
  client: { id: string; nome: string } | null;
  items: WItem[];
  desconto: string;
  frete: string;
  condicao: string;
  transportadora: string;
  transportadoraFone: string;
  observacao: string;
  lastOrderChecked: boolean;
  lastOrder: { numero: number; emissao: string; count: number } | null;
}

export function emptyState(id: string): WState {
  return {
    v: 1,
    id,
    step: 1,
    numero: null,
    status: "rascunho",
    onServer: false,
    dirty: false,
    industry: null,
    client: null,
    items: [],
    desconto: "0",
    frete: "0",
    condicao: "",
    transportadora: "",
    transportadoraFone: "",
    observacao: "",
    lastOrderChecked: false,
    lastOrder: null,
  };
}

const s = (v: string | null | undefined) => v ?? "";
const dec = (v: string) => Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 2, useGrouping: false });

/** Orçamento já emitido (enviado/aprovado/cancelado): só PDF e status, nada é regravado. */
export function somenteLeitura(st: WState) {
  return st.onServer && st.status !== "rascunho";
}

export function fromQuote(q: Quote): WState {
  const emitido = q.status !== "rascunho";
  // Emitido: mostra exatamente o que foi gravado, mesmo que indústria, cliente ou produto
  // tenham sido excluídos depois. Rascunho: segue o catálogo atual.
  const itens = emitido ? q.items : q.items.filter((i) => i.product_id);
  const ref = (id: string | null, nome: string) => (id ? { id, nome } : emitido ? { id: "", nome } : null);
  const industry = ref(q.industry_id, q.industria_nome);
  const client = ref(q.client_id, q.cliente_nome);
  return {
    ...emptyState(q.id),
    step: !emitido && (!industry || !client) ? 1 : 3,
    numero: q.numero,
    status: q.status,
    onServer: true,
    industry,
    client,
    items: itens.map((i) => ({
      product_id: i.product_id ?? `item:${i.id}`,
      codigo: i.codigo,
      descricao: i.descricao,
      venda_tipo: i.venda_tipo,
      emb_tipo: i.emb_tipo,
      unidades_por_emb: i.unidades_por_emb,
      multiplo: i.multiplo,
      emb_label: i.emb_label,
      preco: i.preco,
      ipi: i.ipi,
      st: i.st,
      quantidade: Number(i.quantidade),
    })),
    desconto: dec(q.desconto_pct),
    frete: dec(q.frete),
    condicao: s(q.condicao_pagamento),
    transportadora: s(q.transportadora),
    transportadoraFone: s(q.transportadora_fone),
    observacao: s(q.observacao),
    lastOrderChecked: true,
  };
}

export function itemFromProduct(p: Product, quantidade?: number): WItem {
  return {
    product_id: p.id,
    codigo: p.codigo,
    descricao: p.descricao,
    venda_tipo: p.venda_tipo,
    emb_tipo: p.emb_tipo,
    unidades_por_emb: p.unidades_por_emb,
    multiplo: p.multiplo,
    emb_label: p.emb_label,
    preco: p.preco,
    ipi: p.ipi,
    st: p.st,
    quantidade: quantidade ?? passo(p.venda_tipo, p.multiplo),
  };
}

export function calcState(st: WState) {
  return totais(
    st.items.map((i) => ({
      quantidade: i.quantidade,
      preco: Number(i.preco),
      ipi: Number(i.ipi),
      st: Number(i.st),
    })),
    Number(parseDecimal(st.desconto)),
    Number(parseDecimal(st.frete)),
  );
}

export function toPayload(st: WState, status?: Status): QuoteInput {
  return {
    industry_id: st.industry!.id,
    client_id: st.client!.id,
    status: status ?? st.status,
    desconto_pct: parseDecimal(st.desconto),
    frete: parseDecimal(st.frete),
    condicao_pagamento: st.condicao.trim() || null,
    transportadora: st.transportadora.trim() || null,
    transportadora_fone: st.transportadoraFone.trim() || null,
    observacao: st.observacao.trim() || null,
    items: st.items.map((i) => ({ product_id: i.product_id, quantidade: String(i.quantidade) })),
  };
}

export function toOutbox(st: WState, status?: Status): Omit<OutboxEntry, "savedAt" | "error"> {
  return {
    id: st.id,
    payload: toPayload(st, status),
    meta: {
      cliente_nome: st.client?.nome ?? "—",
      industria_nome: st.industry?.nome ?? "—",
      total: calcState(st).total,
      status: status ?? st.status,
      numero: st.numero ?? undefined,
    },
  };
}

export function podeSalvar(st: WState) {
  return Boolean(st.industry?.id && st.client?.id && st.items.length > 0 && !somenteLeitura(st));
}
