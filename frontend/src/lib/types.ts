// Tipos espelhando a API (backend/src/cota_api/schemas.py). Decimais chegam como string.

export type Status = "rascunho" | "enviado" | "aprovado" | "cancelado";
export type VendaTipo = "embalagem" | "peso";
export type EmbTipo = "CX" | "FD" | "PCT" | "DP" | "UN";

export interface Profile {
  id: string;
  login: string | null;
  nome: string | null;
  vendedor: string | null;
  empresa_razao_social: string | null;
  empresa_endereco: string | null;
  empresa_cidade: string | null;
  empresa_uf: string | null;
  empresa_cep: string | null;
  empresa_fone: string | null;
  empresa_email: string | null;
}

export interface IndustryInput {
  razao_social: string;
  nome_fantasia: string | null;
  cnpj: string | null;
  inscricao_estadual: string | null;
  cep: string | null;
  uf: string | null;
  endereco: string | null;
  bairro: string | null;
  cidade: string | null;
  contato_nome: string | null;
  contato_fone: string | null;
  contato_email: string | null;
  logo_path: string | null;
}

export interface Industry extends IndustryInput {
  id: string;
  produtos: number;
}

export interface PhoneInput {
  rotulo: string | null;
  numero: string;
  whatsapp: boolean;
  principal: boolean;
}

export interface Phone extends PhoneInput {
  id: string;
}

export interface ClientInput {
  nome: string;
  /** Espelho do telefone principal (o servidor preenche a partir de `telefones`). */
  telefone: string | null;
  telefones: PhoneInput[];
  contato: string | null;
  cnpj: string | null;
  inscricao_estadual: string | null;
  email: string | null;
  cep: string | null;
  uf: string | null;
  endereco: string | null;
  bairro: string | null;
  cidade: string | null;
  foto_path: string | null;
}

export interface Client extends ClientInput {
  id: string;
  origem: "manual" | "whatsapp";
  completo: boolean;
  telefones: Phone[];
}

export interface WhatsappContactList {
  total: number;
  contatos: WhatsappContact[];
}

export interface WhatsappContact {
  numero: string;
  nome: string | null;
  observacao: string | null;
  clientes: { id: string; nome: string }[];
}

export interface WhatsappConnection {
  configured: boolean;
  status: "disconnected" | "connecting" | "connected";
  qr_code: string | null;
  numero: string | null;
}

export interface WhatsappChat {
  id: string;
  nome: string;
  telefone: string | null;
  nao_lidas: number;
  ultima_mensagem: string | null;
  ultima_em: string | null;
  ultima_direcao: "in" | "out" | null;
  client: { id: string; nome: string } | null;
}

export interface WhatsappMessage {
  id: string;
  direcao: "in" | "out";
  texto: string;
  tipo: string;
  em: string | null;
  status: string | null;
}

export interface ProductInput {
  industry_id: string;
  codigo: string;
  descricao: string;
  venda_tipo: VendaTipo;
  emb_tipo: EmbTipo | null;
  unidades_por_emb: number | null;
  multiplo: string | null;
  preco: string;
  ipi: string;
  st: string;
}

export interface Product {
  id: string;
  industry_id: string;
  codigo: string;
  descricao: string;
  venda_tipo: VendaTipo;
  emb_tipo: EmbTipo | null;
  unidades_por_emb: number | null;
  multiplo: string | null;
  preco: string;
  ipi: string;
  st: string;
  emb_label: string;
}

export interface ProductPage {
  items: Product[];
  total: number;
  page: number;
  page_size: number;
}

export interface QuoteItem {
  id: string;
  posicao: number;
  product_id: string | null;
  codigo: string;
  descricao: string;
  venda_tipo: VendaTipo;
  emb_tipo: string | null;
  unidades_por_emb: number | null;
  multiplo: string | null;
  emb_label: string;
  quantidade: string;
  preco: string;
  ipi: string;
  st: string;
  total: string;
}

export interface QuoteSummary {
  id: string;
  numero: number;
  status: Status;
  emissao: string;
  industry_id: string | null;
  client_id: string | null;
  cliente_nome: string;
  industria_nome: string;
  total: string;
  updated_at: string;
}

export interface Quote extends QuoteSummary {
  industry_snapshot: Record<string, string | null>;
  client_snapshot: Record<string, string | null>;
  representante_snapshot: Record<string, string | null>;
  desconto_pct: string;
  frete: string;
  condicao_pagamento: string | null;
  transportadora: string | null;
  transportadora_fone: string | null;
  observacao: string | null;
  qtd_produtos: string;
  subtotal: string;
  ipi_total: string;
  st_total: string;
  desconto_total: string;
  items: QuoteItem[];
}

export interface QuoteInput {
  industry_id: string;
  client_id: string;
  status?: Status;
  desconto_pct: string;
  frete: string;
  condicao_pagamento: string | null;
  transportadora: string | null;
  transportadora_fone: string | null;
  observacao: string | null;
  items: { product_id: string; quantidade: string }[];
}

export interface LastOrder {
  quote_id: string;
  numero: number;
  emissao: string;
  items: (Product & { quantidade: string })[];
}

export interface Dashboard {
  orcamentos_mes: number;
  valor_total_mes: string;
  pendentes_envio: number;
  ultimos: QuoteSummary[];
}
