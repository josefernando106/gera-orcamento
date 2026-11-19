"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { clsx } from "clsx";
import { Save } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { brl, decimalInput, parseDecimal } from "@/lib/format";
import type { EmbTipo, Industry, Product, ProductInput, VendaTipo } from "@/lib/types";

const EMB_TIPOS: { value: EmbTipo; label: string }[] = [
  { value: "CX", label: "Caixa (CX)" },
  { value: "FD", label: "Fardo (FD)" },
  { value: "PCT", label: "Pacote (PCT)" },
  { value: "DP", label: "Display (DP)" },
  { value: "UN", label: "Unidade (UN)" },
];

interface FormState {
  industry_id: string;
  codigo: string;
  descricao: string;
  venda_tipo: VendaTipo;
  emb_tipo: EmbTipo;
  unidades: string;
  multiplo: string;
  preco: string;
  ipi: string;
  st: string;
}

function initial(product: Product | null, industryId: string): FormState {
  return {
    industry_id: product?.industry_id ?? industryId,
    codigo: product?.codigo ?? "",
    descricao: product?.descricao ?? "",
    venda_tipo: product?.venda_tipo ?? "embalagem",
    emb_tipo: (product?.emb_tipo as EmbTipo) ?? "CX",
    unidades: product?.unidades_por_emb ? String(product.unidades_por_emb) : "",
    multiplo: product?.multiplo ? decimalInput(product.multiplo, 3) : "1",
    preco: product ? decimalInput(product.preco) : "",
    ipi: product ? decimalInput(product.ipi) : "0",
    st: product ? decimalInput(product.st) : "0",
  };
}

interface Props {
  open: boolean;
  product: Product | null;
  industryId: string;
  industries: Industry[];
  onClose: () => void;
}

export function ProductFormModal({ open, product, industryId, industries, onClose }: Props) {
  const [f, setF] = useState<FormState>(() => initial(product, industryId));
  const [erro, setErro] = useState<string | null>(null);
  const codigoRef = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();
  const toast = useToast();
  const editing = Boolean(product);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));
  const industria = industries.find((i) => i.id === f.industry_id);
  const nomeIndustria = industria?.nome_fantasia || industria?.razao_social || "indústria";
  const porPeso = f.venda_tipo === "peso";

  const save = useMutation({
    mutationFn: ({ body }: { body: ProductInput; outro: boolean }) =>
      editing ? api.put<Product>(`/products/${product!.id}`, body) : api.post<Product>("/products", body),
    onSuccess: (_saved, { outro }) => {
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["industries"] });
      if (outro) {
        toast("Produto salvo. Cadastre o próximo.");
        setF((s) => ({ ...initial(null, s.industry_id), venda_tipo: s.venda_tipo, emb_tipo: s.emb_tipo, unidades: s.unidades, multiplo: s.multiplo }));
        codigoRef.current?.focus();
      } else {
        toast(editing ? "Produto atualizado." : "Produto cadastrado.");
        onClose();
      }
    },
    onError: (e: Error) => setErro(e.message),
  });

  function submit(e: FormEvent | null, outro = false) {
    e?.preventDefault();
    const faltando = [
      !f.codigo.trim() && "código",
      !f.descricao.trim() && "descrição",
      !porPeso && f.emb_tipo !== "UN" && !(Number(f.unidades) > 0) && "unidades por embalagem",
      porPeso && !(Number(parseDecimal(f.multiplo)) > 0) && "múltiplo de venda",
      !f.preco.trim() && "preço",
    ].filter(Boolean);
    if (faltando.length) {
      setErro(`Preencha: ${faltando.join(", ")}.`);
      return;
    }
    setErro(null);
    const body: ProductInput = {
      industry_id: f.industry_id,
      codigo: f.codigo.trim(),
      descricao: f.descricao.trim(),
      venda_tipo: f.venda_tipo,
      emb_tipo: porPeso ? null : f.emb_tipo,
      unidades_por_emb: porPeso ? null : f.emb_tipo === "UN" ? 1 : Number(f.unidades),
      multiplo: porPeso ? parseDecimal(f.multiplo) : null,
      preco: parseDecimal(f.preco),
      ipi: parseDecimal(f.ipi),
      st: parseDecimal(f.st),
    };
    save.mutate({ body, outro });
  }

  const embPreview = porPeso ? "KG" : f.emb_tipo === "UN" ? "UN" : `${f.emb_tipo} ${f.unidades || "?"}`;
  const precoPreview = f.preco ? brl(parseDecimal(f.preco)) : "Preço";

  return (
    <Modal
      open={open}
      onClose={onClose}
      width="max-w-[600px]"
      title={editing ? "Editar produto" : "Cadastrar produto"}
      subtitle={`O produto fica no catálogo da ${nomeIndustria} e pode ser usado em qualquer orçamento dessa indústria.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          {!editing && (
            <Button variant="secondary" onClick={() => submit(null, true)} disabled={save.isPending}>
              Salvar e cadastrar outro
            </Button>
          )}
          <Button type="submit" form="product-form" icon={<Save className="size-[18px]" />} loading={save.isPending}>
            Salvar produto
          </Button>
        </>
      }
    >
      <form id="product-form" onSubmit={(e) => submit(e)} className="flex flex-col gap-4">
        <SelectField label="Indústria" value={f.industry_id} onChange={(e) => set("industry_id", e.target.value)}>
          {industries.map((i) => (
            <option key={i.id} value={i.id}>
              {i.nome_fantasia || i.razao_social}
            </option>
          ))}
        </SelectField>
        <div className="grid gap-3 sm:grid-cols-[150px_1fr]">
          <TextField
            ref={codigoRef}
            label="Código *"
            placeholder="Ex.: 1501"
            value={f.codigo}
            onChange={(e) => set("codigo", e.target.value.toUpperCase())}
            autoFocus
          />
          <TextField
            label="Descrição do produto *"
            placeholder="Ex.: Água Sanitária Búfalo 2L"
            value={f.descricao}
            onChange={(e) => set("descricao", e.target.value)}
          />
        </div>

        <div>
          <p className="mb-1.5 text-[13px] font-semibold">Como esse produto é vendido? *</p>
          <div className="grid grid-cols-2 gap-1 rounded-[10px] bg-sutil p-1" role="radiogroup">
            {(
              [
                ["embalagem", "Por embalagem (caixa, fardo…)"],
                ["peso", "Por peso (kg)"],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={f.venda_tipo === v}
                onClick={() => set("venda_tipo", v)}
                className={clsx(
                  "h-10 rounded-lg text-sm transition",
                  f.venda_tipo === v
                    ? "bg-cartao font-semibold text-primaria shadow-sm"
                    : "font-medium text-texto-2 hover:text-texto",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {porPeso ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField label="Unidade" value="kg" disabled>
              <option value="kg">Quilo (kg)</option>
            </SelectField>
            <TextField
              label="Vende em múltiplos de (kg) *"
              inputMode="decimal"
              value={f.multiplo}
              onChange={(e) => set("multiplo", e.target.value)}
            />
          </div>
        ) : (
          <div className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <SelectField label="Tipo de embalagem *" value={f.emb_tipo} onChange={(e) => set("emb_tipo", e.target.value as EmbTipo)}>
              {EMB_TIPOS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </SelectField>
            <TextField
              label="Unidades por embalagem *"
              inputMode="numeric"
              placeholder="12"
              disabled={f.emb_tipo === "UN"}
              value={f.emb_tipo === "UN" ? "1" : f.unidades}
              onChange={(e) => set("unidades", e.target.value.replace(/\D/g, ""))}
            />
            <div className="flex gap-1.5 pb-1">
              {["6", "12", "24"].map((n) => (
                <button
                  key={n}
                  type="button"
                  disabled={f.emb_tipo === "UN"}
                  onClick={() => set("unidades", n)}
                  className={clsx(
                    "h-10 min-w-10 rounded-full border px-3 text-sm font-semibold transition disabled:opacity-40",
                    f.unidades === n && f.emb_tipo !== "UN"
                      ? "border-primaria bg-primaria text-inverso"
                      : "border-borda-forte bg-cartao text-texto hover:bg-sutil",
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <TextField
            label={porPeso ? "Preço por kg (R$) *" : "Preço por embalagem (R$) *"}
            inputMode="decimal"
            placeholder="0,00"
            value={f.preco}
            onChange={(e) => set("preco", e.target.value)}
          />
          <TextField label="% IPI" inputMode="decimal" value={f.ipi} onChange={(e) => set("ipi", e.target.value)} />
          <TextField label="% ST" inputMode="decimal" value={f.st} onChange={(e) => set("st", e.target.value)} />
        </div>

        <div className="rounded-[10px] bg-sutil px-3 py-2.5 text-xs leading-relaxed">
          <p className="font-semibold text-texto-2">Como aparece no orçamento / PDF</p>
          <p className="text-[13px] text-texto">
            {f.codigo || "Código"} · {f.descricao || "Descrição"} · Emb. {embPreview} · {precoPreview}
            {porPeso ? " por kg" : f.emb_tipo === "UN" ? " por unidade" : ` por ${f.emb_tipo.toLowerCase()}`}
          </p>
          <p className="text-texto-2">
            {porPeso
              ? `No orçamento a quantidade é em kg e anda de ${f.multiplo || 1} em ${f.multiplo || 1}.`
              : f.emb_tipo === "UN"
                ? "No orçamento a quantidade é contada em unidades."
                : `No orçamento a quantidade é contada em ${f.emb_tipo.toLowerCase()} e o sistema mostra o total de unidades (ex.: 2 ${f.emb_tipo.toLowerCase()} = ${2 * (Number(f.unidades) || 0)} un).`}
          </p>
        </div>
        {erro && <p className="rounded-lg bg-cancelado-bg px-3 py-2 text-sm text-cancelado">{erro}</p>}
      </form>
    </Modal>
  );
}
