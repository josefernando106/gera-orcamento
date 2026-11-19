const brlFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const numFmt = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function brl(v: string | number | null | undefined): string {
  return brlFmt.format(Number(v ?? 0)).replace(/ /g, " ");
}

export function num2(v: string | number | null | undefined): string {
  return numFmt.format(Number(v ?? 0));
}

/** Quantidade sem zeros desnecessários: "30", "12,5". */
export function qtd(v: string | number): string {
  return Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
}

export function dataBR(iso: string | null | undefined): string {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

export function numero(n: number): string {
  return String(n).padStart(4, "0");
}

export function iniciais(nome: string | null | undefined): string {
  const partes = (nome ?? "").trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return "?";
  const first = partes[0][0];
  const last = partes.length > 1 ? partes[partes.length - 1][0] : (partes[0][1] ?? "");
  return (first + last).toUpperCase();
}

/** Converte "1.234,56" ou "1234.56" para "1234.56" (string decimal para a API). */
export function parseDecimal(v: string): string {
  const s = v.trim();
  if (!s) return "0";
  const normalized = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s;
  const n = Number(normalized);
  return Number.isFinite(n) ? String(n) : "0";
}

/** Exibe decimal da API ("33.39") como "33,39" num campo de texto. */
export function decimalInput(v: string | number | null | undefined, casas = 2): string {
  if (v === null || v === undefined || v === "") return "";
  return Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: casas, useGrouping: false });
}

// ---------------------------------------------------------------------------
// Máscaras
// ---------------------------------------------------------------------------
const digits = (v: string) => v.replace(/\D/g, "");

export function maskCNPJ(v: string): string {
  const d = digits(v).slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

export function maskCEP(v: string): string {
  return digits(v).slice(0, 8).replace(/^(\d{5})(\d)/, "$1-$2");
}

export function maskFone(v: string): string {
  const d = digits(v).slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function maskUF(v: string): string {
  return v.replace(/[^a-zA-Z]/g, "").slice(0, 2).toUpperCase();
}
