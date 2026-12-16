"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { SearchInput, TextAreaField, TextField } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { useClients, useDebounced } from "@/lib/queries";
import type { WhatsappContact } from "@/lib/types";

export function EditContactModal({ contact, onClose }: { contact: WhatsappContact; onClose: () => void }) {
  const [nome, setNome] = useState(contact.nome ?? "");
  const [observacao, setObservacao] = useState(contact.observacao ?? "");
  const [empresas, setEmpresas] = useState(contact.clientes);
  const [busca, setBusca] = useState("");
  const q = useDebounced(busca);
  const { data: clientes } = useClients(q);
  const qc = useQueryClient();
  const toast = useToast();

  const save = useMutation({
    mutationFn: () =>
      api.put(`/whatsapp/contacts/${contact.numero}`, { nome, observacao, client_ids: empresas.map((e) => e.id) }),
    onSuccess: () => {
      for (const key of [["whatsapp"], ["clients"], ["client"]]) qc.invalidateQueries({ queryKey: key });
      toast("Contato salvo.");
      onClose();
    },
    onError: (e: Error) => toast(e.message, "erro"),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  const opcoes = (clientes ?? []).filter((c) => !empresas.some((e) => e.id === c.id));

  return (
    <Modal
      open
      onClose={onClose}
      title="Editar contato"
      width="max-w-[560px]"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="contato" loading={save.isPending}>
            Salvar
          </Button>
        </>
      }
    >
      <form id="contato" onSubmit={submit} className="flex flex-col gap-4">
        <TextField label="Nome" value={nome} maxLength={300} onChange={(e) => setNome(e.target.value)} />
        <TextAreaField label="Observação" value={observacao} maxLength={2000} onChange={(e) => setObservacao(e.target.value)} />
      </form>

      <h3 className="mb-1.5 mt-4 text-[13px] font-semibold text-texto">Empresas vinculadas</h3>
      <ul className="mb-2 flex flex-wrap gap-2">
        {empresas.map((e) => (
          <li key={e.id} className="flex items-center gap-1 rounded-full bg-primaria-suave py-1 pl-3 pr-1.5 text-xs font-semibold text-primaria">
            {e.nome}
            <button type="button" aria-label={`Desvincular ${e.nome}`} onClick={() => setEmpresas((l) => l.filter((x) => x.id !== e.id))}>
              <X className="size-3.5" />
            </button>
          </li>
        ))}
        {!empresas.length && <li className="text-xs text-texto-3">Nenhuma empresa vinculada.</li>}
      </ul>
      <SearchInput placeholder="Buscar empresa cadastrada" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar empresa" />
      <ul className="mt-2 flex max-h-40 flex-col overflow-y-auto">
        {opcoes.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => setEmpresas((l) => [...l, { id: c.id, nome: c.nome }])}
              className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-primaria-suave"
            >
              {c.nome}
            </button>
          </li>
        ))}
        {clientes && !opcoes.length && <li className="px-3 py-2 text-xs text-texto-3">Nenhuma outra empresa encontrada.</li>}
      </ul>
    </Modal>
  );
}
