"use client";

import { CircleCheck, CloudOff, FileDown, Pencil, Save, Trash2 } from "lucide-react";
import { STATUS_LABEL } from "@/components/ui/badges";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { itemTotal } from "@/lib/calc";
import { brl, qtd } from "@/lib/format";
import type { Status } from "@/lib/types";
import { calcState, podeSalvar, type WState } from "./state";

const CONDICOES = ["À vista", "7 dias", "14 dias", "21 dias", "28 dias", "28 / 35 / 42 dias", "30 / 60 / 90 dias"];

interface Props {
  state: WState;
  onChange: (patch: Partial<WState>) => void;
  onEditItems: () => void;
  onPdf: () => void;
  onDraft: () => void;
  onStatus: (s: Status) => void;
  onDelete: () => void;
  saving: "pdf" | "draft" | "status" | null;
  pendente: boolean;
  /** Orçamento já emitido: campos travados, só PDF e status. */
  readOnly?: boolean;
}

function Linha({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-3 text-sm">
      <span className="text-texto-2">{label}</span>
      <span className={strong ? "font-bold" : "font-medium tabular-nums"}>{value}</span>
    </div>
  );
}

export function StepReview({
  state,
  onChange,
  onEditItems,
  onPdf,
  onDraft,
  onStatus,
  onDelete,
  saving,
  pendente,
  readOnly = false,
}: Props) {
  const t = calcState(state);
  const draft = state.status === "rascunho";
  const pronto = readOnly || podeSalvar(state);

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_340px]">
      <div className="flex flex-col gap-5">
        <Card className="p-5">
          <h2 className="mb-3 text-base font-bold">Condições comerciais</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={<span className="font-medium text-texto-2">Desconto (%)</span>}
              inputMode="decimal"
              value={state.desconto}
              disabled={readOnly}
              onChange={(e) => onChange({ desconto: e.target.value.replace(/[^\d.,]/g, "") })}
            />
            <TextField
              label={<span className="font-medium text-texto-2">Frete (R$)</span>}
              inputMode="decimal"
              value={state.frete}
              disabled={readOnly}
              onChange={(e) => onChange({ frete: e.target.value.replace(/[^\d.,]/g, "") })}
            />
            <div>
              <TextField
                label={<span className="font-medium text-texto-2">Condição de pagamento</span>}
                list="condicoes"
                placeholder="Ex.: 28 / 35 / 42 dias"
                value={state.condicao}
              disabled={readOnly}
                onChange={(e) => onChange({ condicao: e.target.value })}
              />
              <datalist id="condicoes">
                {CONDICOES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div className="grid grid-cols-[1fr_150px] gap-2">
              <TextField
                label={<span className="font-medium text-texto-2">Transportadora</span>}
                placeholder="Nome da transportadora"
                value={state.transportadora}
              disabled={readOnly}
                onChange={(e) => onChange({ transportadora: e.target.value })}
              />
              <TextField
                label={<span className="font-medium text-texto-2">Fone</span>}
                inputMode="tel"
                value={state.transportadoraFone}
              disabled={readOnly}
                onChange={(e) => onChange({ transportadoraFone: e.target.value })}
              />
            </div>
          </div>
          <TextAreaField
            className="mt-4"
            label={<span className="font-medium text-texto-2">Observação</span>}
            placeholder="Opcional — ex.: FRETE CIF / PRAZO 28/35/42 DDF"
            value={state.observacao}
              disabled={readOnly}
            onChange={(e) => onChange({ observacao: e.target.value })}
            rows={2}
          />
        </Card>

        <Card className="p-5">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-base font-bold">Itens do orçamento</h2>
            {!readOnly && (
              <Button variant="ghost" size="sm" icon={<Pencil className="size-4" />} onClick={onEditItems}>
                Editar itens
              </Button>
            )}
          </div>
          <ul>
            {state.items.map((i) => (
              <li key={i.product_id} className="flex items-center justify-between gap-3 border-b border-borda py-2 last:border-b-0">
                <div className="min-w-0">
                  <p className="truncate text-[15px]">{i.descricao}</p>
                  <p className="text-xs text-texto-2">
                    {i.codigo} · {i.emb_label} · {qtd(i.quantidade)}
                    {i.venda_tipo === "peso" ? " kg" : ""} × {brl(i.preco)}
                  </p>
                </div>
                <p className="shrink-0 text-[15px] font-semibold tabular-nums">
                  {brl(itemTotal({ quantidade: i.quantidade, preco: Number(i.preco) }))}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card className="p-5 lg:sticky lg:top-[100px]">
        <h2 className="mb-3 text-base font-bold">Totais</h2>
        <div className="flex flex-col gap-2.5">
          <Linha label="Subtotal" value={brl(t.subtotal)} />
          <Linha label="IPI" value={brl(t.ipi)} />
          <Linha label="ST" value={brl(t.st)} />
          <Linha label={`Desconto (${qtd(Number(state.desconto.replace(",", ".")) || 0)}%)`} value={`− ${brl(t.desconto)}`} />
          <Linha label="Frete" value={brl(t.frete)} />
        </div>
        <div className="mt-3 flex items-baseline justify-between border-t border-borda pt-3">
          <span className="text-base font-bold">Total Geral</span>
          <span className="text-[22px] font-bold text-primaria tabular-nums">{brl(t.total)}</span>
        </div>

        {readOnly && (
          <p className="mt-3 rounded-lg bg-sutil px-3 py-2 text-xs text-texto-2">
            Orçamento já emitido: os valores ficam como foram gerados, mesmo que o catálogo mude.
          </p>
        )}
        {state.onServer && !draft && (
          <SelectField
            className="mt-4"
            label="Status"
            value={state.status}
            disabled={saving === "status"}
            onChange={(e) => onStatus(e.target.value as Status)}
          >
            {(["enviado", "aprovado", "cancelado"] as Status[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </SelectField>
        )}

        <Button
          size="lg"
          full
          className="mt-4"
          icon={<FileDown className="size-5" />}
          loading={saving === "pdf"}
          disabled={saving !== null || !pronto}
          onClick={onPdf}
        >
          {readOnly ? "Baixar PDF" : "Gerar PDF"}
        </Button>
        {!readOnly && (
          <Button
            variant="secondary"
            full
            className="mt-2.5"
            icon={<Save className="size-[18px]" />}
            loading={saving === "draft"}
            disabled={saving !== null || !pronto}
            onClick={onDraft}
          >
            Salvar rascunho
          </Button>
        )}
        {!readOnly && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-texto-2">
          {pendente ? (
            <>
              <CloudOff className="size-4 text-alerta" aria-hidden /> Aguardando conexão para enviar
            </>
          ) : (
            <>
              <CircleCheck className="size-4 text-destaque" aria-hidden /> Salvo automaticamente neste aparelho
            </>
          )}
        </p>
        )}
        {state.onServer && draft && (
          <Button
            variant="ghost"
            size="sm"
            className="mt-3 text-cancelado hover:bg-cancelado-bg"
            icon={<Trash2 className="size-4" />}
            onClick={onDelete}
          >
            Excluir rascunho
          </Button>
        )}
      </Card>
    </div>
  );
}
