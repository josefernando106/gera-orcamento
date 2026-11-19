/**
 * Prévia dos totais no navegador (mesmas regras de backend/src/cota_api/calc.py).
 * Os valores oficiais são sempre os que o servidor devolve ao salvar.
 * Contas em centavos inteiros para não acumular erro de ponto flutuante.
 */
import type { VendaTipo } from "@/lib/types";

const cents = (v: number) => Math.round(v * 100);
const round2 = (v: number) => Math.round(v * 100) / 100;

export interface CalcItem {
  quantidade: number;
  preco: number;
  ipi: number;
  st: number;
}

export function itemTotal(i: Pick<CalcItem, "quantidade" | "preco">): number {
  return cents(i.quantidade * i.preco) / 100;
}

export function totais(itens: CalcItem[], descontoPct: number, frete: number) {
  const subtotalC = itens.reduce((s, i) => s + cents(i.quantidade * i.preco), 0);
  const ipi = round2(itens.reduce((s, i) => s + (cents(i.quantidade * i.preco) * i.ipi) / 100, 0) / 100);
  const st = round2(itens.reduce((s, i) => s + (cents(i.quantidade * i.preco) * i.st) / 100, 0) / 100);
  const subtotal = subtotalC / 100;
  const desconto = round2((subtotal * descontoPct) / 100);
  const freteR = round2(frete);
  return {
    qtdProdutos: itens.reduce((s, i) => s + i.quantidade, 0),
    subtotal,
    ipi,
    st,
    desconto,
    frete: freteR,
    total: round2(subtotal + ipi + st - desconto + freteR),
  };
}

/** Passo da quantidade: 1 embalagem, ou o múltiplo de kg do produto. */
export function passo(vendaTipo: VendaTipo, multiplo: string | number | null): number {
  if (vendaTipo === "embalagem") return 1;
  const m = Number(multiplo ?? 1);
  return m > 0 ? m : 1;
}

/** Ajusta a quantidade digitada para o múltiplo válido mais próximo (mínimo 1 passo). */
export function ajustarQuantidade(valor: number, step: number): number {
  if (!Number.isFinite(valor) || valor <= 0) return step;
  const n = Math.max(1, Math.round(valor / step));
  return Number((n * step).toFixed(3));
}

/** Descrição da quantidade: "30 cx (180 un)", "15 kg", "5 un". */
export function descricaoQtd(
  vendaTipo: VendaTipo,
  embTipo: string | null,
  unidades: number | null,
  quantidade: number,
): string {
  const q = quantidade.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
  if (vendaTipo === "peso") return `${q} kg`;
  if (!embTipo || embTipo === "UN" || !unidades || unidades === 1) return `${q} un`;
  return `${q} ${embTipo.toLowerCase()} (${(quantidade * unidades).toLocaleString("pt-BR")} un)`;
}
