"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { PhonesEditor } from "@/components/forms/phones-editor";
import { ImagePicker } from "@/components/ui/image-picker";
import { ConfirmDelete, Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { buscarCep } from "@/lib/cep";
import { maskCEP, maskCNPJ, maskUF } from "@/lib/format";
import type { Client, ClientInput } from "@/lib/types";

const EMPTY: ClientInput = {
  nome: "",
  telefone: null,
  telefones: [],
  contato: null,
  cnpj: null,
  inscricao_estadual: null,
  email: null,
  cep: null,
  uf: null,
  endereco: null,
  bairro: null,
  cidade: null,
  foto_path: null,
};

function toInput(c: Client | null, initial?: Partial<ClientInput>): ClientInput {
  if (!c) {
    const base = { ...EMPTY, ...initial };
    // Cliente novo já abre com uma linha de telefone para preencher.
    return base.telefones.length
      ? base
      : { ...base, telefones: [{ rotulo: null, numero: "", whatsapp: true, principal: true }] };
  }
  const { id: _id, origem: _o, completo: _c, telefones, ...rest } = c;
  return {
    ...rest,
    telefones: telefones.map(({ rotulo, numero, whatsapp, principal }) => ({ rotulo, numero, whatsapp, principal })),
  };
}

interface Props {
  open: boolean;
  client: Client | null;
  onClose: () => void;
  onSaved?: (c: Client) => void;
  /** Valores iniciais de um cliente novo (ex.: nome e telefone vindos do WhatsApp). */
  initial?: Partial<ClientInput>;
}

export function ClientFormModal({ open, client, onClose, onSaved, initial }: Props) {
  const [form, setForm] = useState<ClientInput>(() => toInput(client, initial));
  const [confirm, setConfirm] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const qc = useQueryClient();
  const toast = useToast();
  const editing = Boolean(client);

  const set = <K extends keyof ClientInput>(k: K, v: ClientInput[K]) => setForm((f) => ({ ...f, [k]: v }));
  const txt = (k: Exclude<keyof ClientInput, "nome" | "telefones">, mask?: (v: string) => string) => ({
    value: form[k] ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      set(k, (mask ? mask(e.target.value) : e.target.value) || null),
  });

  const [avisoCep, setAvisoCep] = useState<string | null>(null);

  // Preenche o endereço assim que o CEP fica completo.
  async function mudarCep(valor: string) {
    const cep = maskCEP(valor);
    set("cep", cep || null);
    setAvisoCep(null);
    if (cep.replace(/\D/g, "").length !== 8 || cep === form.cep) return;
    setAvisoCep("Buscando endereço…");
    try {
      const e = await buscarCep(cep);
      // Ignora a resposta se o CEP foi alterado enquanto buscava.
      setForm((f) => {
        if (!e || f.cep !== cep) return f;
        // CEP geral de cidade não tem rua nem bairro: mantém o que já foi digitado.
        return {
          ...f,
          endereco: e.endereco || f.endereco,
          bairro: e.bairro || f.bairro,
          cidade: e.cidade || f.cidade,
          uf: e.uf || f.uf,
        };
      });
      setAvisoCep(e ? null : "CEP não encontrado. Preencha o endereço abaixo.");
    } catch {
      setAvisoCep("Não foi possível buscar o CEP. Preencha o endereço abaixo.");
    }
  }

  const save = useMutation({
    mutationFn: (body: ClientInput) =>
      editing ? api.put<Client>(`/clients/${client!.id}`, body) : api.post<Client>("/clients", body),
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ["clients"] });
      qc.invalidateQueries({ queryKey: ["client"] });
      qc.invalidateQueries({ queryKey: ["whatsapp", "chats"] });
      toast(editing ? "Cliente atualizado." : "Cliente cadastrado.");
      onSaved?.(saved);
      onClose();
    },
    onError: (e: Error) => setErro(e.message),
  });

  const del = useMutation({
    mutationFn: () => api.del(`/clients/${client!.id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["clients"] });
      toast("Cliente excluído.");
      setConfirm(false);
      onClose();
    },
    onError: (e: Error) => toast(e.message, "erro"),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!form.nome.trim()) {
      setErro("Informe o nome do cliente.");
      return;
    }
    setErro(null);
    save.mutate({ ...form, telefones: form.telefones.filter((p) => p.numero.replace(/\D/g, "")) });
  }

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={editing ? "Editar cliente" : "Cadastrar cliente"}
        subtitle="Esses dados aparecem no bloco do cliente do orçamento e do PDF. Só o nome é obrigatório."
        footer={
          <>
            {editing && (
              <Button
                variant="ghost"
                className="mr-auto text-cancelado hover:bg-cancelado-bg"
                icon={<Trash2 className="size-[18px]" />}
                onClick={() => setConfirm(true)}
              >
                Excluir cliente
              </Button>
            )}
            <Button variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" form="client-form" loading={save.isPending}>
              Salvar Cliente
            </Button>
          </>
        }
      >
        <form id="client-form" onSubmit={submit} className="flex flex-col gap-4">
          <ImagePicker
            path={form.foto_path}
            onChange={(p) => set("foto_path", p)}
            pasta="clientes"
            title="Foto do cliente"
            description="PNG ou JPG. Aparece na lista de clientes."
            buttonLabel="Enviar foto"
          />
          <TextField
            label="Nome do cliente *"
            value={form.nome}
            onChange={(e) => set("nome", e.target.value)}
            required
            autoFocus
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Contato" {...txt("contato")} />
            <TextField label="CNPJ" placeholder="00.000.000/0000-00" inputMode="numeric" {...txt("cnpj", maskCNPJ)} />
          </div>
          <PhonesEditor value={form.telefones} onChange={(t) => set("telefones", t)} />
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField label="E-mail" type="email" className="sm:col-span-2" {...txt("email")} />
            <TextField label="Inscrição Estadual" {...txt("inscricao_estadual")} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField
              label="CEP"
              placeholder="00000-000"
              inputMode="numeric"
              value={form.cep ?? ""}
              onChange={(e) => mudarCep(e.target.value)}
              hint={avisoCep}
            />
            <TextField label="Estado" placeholder="UF" {...txt("uf", maskUF)} />
          </div>
          <TextField label="Endereço" {...txt("endereco")} />
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField label="Bairro" {...txt("bairro")} />
            <TextField label="Cidade" {...txt("cidade")} />
          </div>
          {erro && <p className="rounded-lg bg-cancelado-bg px-3 py-2 text-sm text-cancelado">{erro}</p>}
        </form>
      </Modal>
      <ConfirmDelete
        open={confirm}
        title="Excluir cliente?"
        message={
          <>
            <b>{client?.nome}</b> será removido da sua lista. Orçamentos já gerados para ele continuam salvos.
          </>
        }
        confirmLabel="Excluir cliente"
        loading={del.isPending}
        onConfirm={() => del.mutate()}
        onClose={() => setConfirm(false)}
      />
    </>
  );
}
