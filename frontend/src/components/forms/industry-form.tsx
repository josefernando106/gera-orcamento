"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { ImagePicker } from "@/components/ui/image-picker";
import { ConfirmDelete, Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { maskCEP, maskCNPJ, maskFone, maskUF } from "@/lib/format";
import type { Industry, IndustryInput } from "@/lib/types";

const EMPTY: IndustryInput = {
  razao_social: "",
  nome_fantasia: null,
  cnpj: null,
  inscricao_estadual: null,
  cep: null,
  uf: null,
  endereco: null,
  bairro: null,
  cidade: null,
  contato_nome: null,
  contato_fone: null,
  contato_email: null,
  logo_path: null,
};

function toInput(i: Industry | null): IndustryInput {
  if (!i) return EMPTY;
  const { id: _id, produtos: _p, ...rest } = i;
  return rest;
}

interface Props {
  open: boolean;
  industry: Industry | null;
  onClose: () => void;
  onSaved?: (i: Industry) => void;
}

export function IndustryFormModal({ open, industry, onClose, onSaved }: Props) {
  const [form, setForm] = useState<IndustryInput>(() => toInput(industry));
  const [confirm, setConfirm] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const qc = useQueryClient();
  const toast = useToast();
  const editing = Boolean(industry);

  const set = <K extends keyof IndustryInput>(k: K, v: IndustryInput[K]) => setForm((f) => ({ ...f, [k]: v }));
  const txt = (k: keyof IndustryInput, mask?: (v: string) => string) => ({
    value: (form[k] as string | null) ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      set(k, (mask ? mask(e.target.value) : e.target.value) || null),
  });

  const save = useMutation({
    mutationFn: (body: IndustryInput) =>
      editing ? api.put<Industry>(`/industries/${industry!.id}`, body) : api.post<Industry>("/industries", body),
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ["industries"] });
      toast(editing ? "Indústria atualizada." : "Indústria cadastrada. Agora cadastre os produtos dela.");
      onSaved?.(saved);
      onClose();
    },
    onError: (e: Error) => setErro(e.message),
  });

  const del = useMutation({
    mutationFn: () => api.del(`/industries/${industry!.id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["industries"] });
      qc.invalidateQueries({ queryKey: ["products"] });
      toast("Indústria excluída.");
      setConfirm(false);
      onClose();
    },
    onError: (e: Error) => toast(e.message, "erro"),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!form.razao_social.trim()) {
      setErro("Informe a razão social.");
      return;
    }
    setErro(null);
    save.mutate(form);
  }

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={editing ? "Editar indústria" : "Cadastrar indústria"}
        subtitle="A razão social e o logo aparecem no topo do orçamento e do PDF."
        footer={
          <>
            {editing && (
              <Button
                variant="ghost"
                className="mr-auto text-cancelado hover:bg-cancelado-bg"
                icon={<Trash2 className="size-[18px]" />}
                onClick={() => setConfirm(true)}
              >
                Excluir indústria
              </Button>
            )}
            <Button variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" form="industry-form" loading={save.isPending}>
              Salvar indústria
            </Button>
          </>
        }
      >
        <form id="industry-form" onSubmit={submit} className="flex flex-col gap-4">
          <ImagePicker
            path={form.logo_path}
            onChange={(p) => set("logo_path", p)}
            pasta="industrias"
            title="Logo da indústria"
            description="PNG ou JPG. Aparece no PDF do orçamento."
            buttonLabel="Enviar logo"
          />
          <h3 className="text-base font-bold">Dados da empresa</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField
              label="Razão social *"
              value={form.razao_social}
              onChange={(e) => set("razao_social", e.target.value)}
              required
            />
            <TextField label="Nome fantasia" placeholder="Como aparece no orçamento" {...txt("nome_fantasia")} />
            <TextField label="CNPJ" placeholder="00.000.000/0000-00" inputMode="numeric" {...txt("cnpj", maskCNPJ)} />
            <TextField label="Inscrição Estadual" {...txt("inscricao_estadual")} />
            <TextField label="CEP" placeholder="00000-000" inputMode="numeric" {...txt("cep", maskCEP)} />
            <TextField label="Estado" placeholder="UF" {...txt("uf", maskUF)} />
          </div>
          <TextField label="Endereço" {...txt("endereco")} />
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField label="Bairro" {...txt("bairro")} />
            <TextField label="Cidade" {...txt("cidade")} />
          </div>
          <h3 className="text-base font-bold">Contato</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField label="Nome do contato" {...txt("contato_nome")} />
            <TextField label="Telefone" inputMode="tel" {...txt("contato_fone", maskFone)} />
          </div>
          <TextField label="E-mail" type="email" {...txt("contato_email")} />
          {erro && <p className="rounded-lg bg-cancelado-bg px-3 py-2 text-sm text-cancelado">{erro}</p>}
        </form>
      </Modal>
      <ConfirmDelete
        open={confirm}
        title="Excluir indústria?"
        message={
          <>
            <b>{industry?.nome_fantasia || industry?.razao_social}</b> e todo o catálogo dela ({industry?.produtos ?? 0}{" "}
            produtos) serão removidos. Orçamentos já gerados continuam salvos.
          </>
        }
        confirmLabel="Excluir indústria"
        loading={del.isPending}
        onConfirm={() => del.mutate()}
        onClose={() => setConfirm(false)}
      />
    </>
  );
}
