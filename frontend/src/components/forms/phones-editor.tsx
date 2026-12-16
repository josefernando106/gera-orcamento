"use client";

import { Plus, Trash2 } from "lucide-react";
import { useId } from "react";
import { cn } from "@/lib/cn";
import { maskFone } from "@/lib/format";
import type { PhoneInput } from "@/lib/types";
import { controlClass } from "@/components/ui/field";

const ROTULOS = ["Compradora", "Comprador", "Financeiro", "Loja", "Proprietário", "Recepção"];

interface Props {
  value: PhoneInput[];
  onChange: (v: PhoneInput[]) => void;
}

/** Vários telefones por cliente. O telefone não é único: o mesmo número pode estar em mais de um cliente. */
export function PhonesEditor({ value, onChange }: Props) {
  const listId = useId();

  const patch = (i: number, p: Partial<PhoneInput>) => onChange(value.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const setPrincipal = (i: number) => onChange(value.map((x, j) => ({ ...x, principal: j === i })));
  const remove = (i: number) => {
    const next = value.filter((_, j) => j !== i);
    if (next.length && !next.some((x) => x.principal)) next[0] = { ...next[0], principal: true };
    onChange(next);
  };
  const add = () =>
    onChange([...value, { rotulo: null, numero: "", whatsapp: true, principal: value.length === 0 }]);

  return (
    <section className="rounded-xl border border-borda bg-fundo p-3.5" aria-label="Telefones">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[13px] font-semibold text-texto">Telefones · {value.length}</h3>
        <p className="text-xs text-texto-3">Pode ter vários. Cada um recebe um rótulo.</p>
      </div>
      <datalist id={listId}>
        {ROTULOS.map((r) => (
          <option key={r} value={r} />
        ))}
      </datalist>
      <div className="flex flex-col gap-2">
        {value.map((p, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <input
              list={listId}
              aria-label={`Rótulo do telefone ${i + 1}`}
              placeholder="Rótulo"
              className={cn(controlClass, "h-10 w-[140px] px-3 text-sm")}
              value={p.rotulo ?? ""}
              onChange={(e) => patch(i, { rotulo: e.target.value || null })}
            />
            <input
              inputMode="tel"
              aria-label={`Número do telefone ${i + 1}`}
              placeholder="(00) 00000-0000"
              className={cn(controlClass, "h-10 min-w-[150px] flex-1 px-3 text-sm")}
              value={p.numero}
              onChange={(e) => patch(i, { numero: maskFone(e.target.value) })}
            />
            <label
              className={cn(
                "flex h-10 cursor-pointer items-center gap-1.5 rounded-[10px] px-2.5 text-xs font-semibold",
                p.whatsapp ? "bg-aprovado-bg text-aprovado" : "bg-sutil text-texto-3",
              )}
            >
              <input
                type="checkbox"
                className="size-3.5 accent-[#23774d]"
                checked={p.whatsapp}
                onChange={(e) => patch(i, { whatsapp: e.target.checked })}
              />
              WhatsApp
            </label>
            <button
              type="button"
              onClick={() => setPrincipal(i)}
              aria-pressed={p.principal}
              className={cn(
                "h-10 rounded-[10px] px-2.5 text-xs font-semibold",
                p.principal
                  ? "bg-primaria-suave text-primaria"
                  : "border border-borda-forte bg-cartao text-texto-2 hover:bg-sutil",
              )}
            >
              {p.principal ? "Principal" : "Tornar principal"}
            </button>
            <button
              type="button"
              onClick={() => remove(i)}
              aria-label={`Remover telefone ${i + 1}`}
              className="flex size-10 items-center justify-center rounded-[10px] text-cancelado hover:bg-cancelado-bg"
            >
              <Trash2 className="size-[18px]" />
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={add}
        className="mt-2.5 inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-primaria-suave px-3 text-sm font-semibold text-primaria hover:bg-primaria-suave/70"
      >
        <Plus className="size-4" /> Adicionar telefone
      </button>
    </section>
  );
}
