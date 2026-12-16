"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { useState } from "react";
import { ClientFormModal } from "@/components/forms/client-form";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/field";
import { Avatar } from "@/components/ui/image-picker";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { brl, dataBR, iniciais, maskFone } from "@/lib/format";
import { useClient, useClientQuotes, useClients, useDebounced } from "@/lib/queries";
import type { Client, ClientInput, LastOrder, Product, QuoteSummary, WhatsappChat } from "@/lib/types";

/** 5567999990006 -> (67) 99999-0006 */
export function localFone(digits: string | null): string {
  if (!digits) return "";
  const d = digits.startsWith("55") && digits.length >= 12 ? digits.slice(2) : digits;
  return maskFone(d);
}

const join = (...p: (string | null | undefined)[]) => p.filter(Boolean).join(" · ");
const soDigitos = (s: string) => s.replace(/\D/g, "");

interface Props {
  chat: WhatsappChat;
  onRepeat: (industryId: string, items: { product: Product; quantidade: number }[]) => void;
}

export function ClientPanel({ chat, onRepeat }: Props) {
  return chat.client ? (
    <Registered chat={chat} clientId={chat.client.id} onRepeat={onRepeat} />
  ) : (
    <Unregistered chat={chat} />
  );
}

function Registered({ chat, clientId, onRepeat }: { chat: WhatsappChat; clientId: string; onRepeat: Props["onRepeat"] }) {
  const { data: client } = useClient(clientId);
  const { data: compras } = useClientQuotes(clientId);
  const [editing, setEditing] = useState(0);
  const toast = useToast();

  const repeat = useMutation({
    mutationFn: async (q: QuoteSummary) => ({ q, order: await api.get<LastOrder>(`/quotes/${q.id}/repeat`) }),
    onSuccess: ({ q, order }) => {
      if (!q.industry_id) return;
      if (!order.items.length) return toast("Os produtos desse orçamento não existem mais no catálogo.", "erro");
      onRepeat(q.industry_id, order.items.map((p) => ({ product: p, quantidade: Number(p.quantidade) })));
      toast(`Orçamento nº ${order.numero} carregado. Ajuste o que mudou.`);
    },
    onError: (e: Error) => toast(e.message, "erro"),
  });

  if (!client) return <p className="p-4 text-sm text-texto-2">Carregando cliente…</p>;
  const meuTail = chat.telefone?.slice(-8);

  return (
    <div className="flex flex-col gap-3.5 p-4">
      <div className="flex items-center gap-3">
        <Avatar path={client.foto_path} text={iniciais(client.nome)} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-bold text-texto">{client.nome}</p>
          <p className="truncate text-xs text-texto-2">
            {join(client.cnpj ? `CNPJ ${client.cnpj}` : null, client.cidade, client.uf) || "Cadastro incompleto"}
          </p>
        </div>
        <button
          type="button"
          aria-label="Editar cliente"
          onClick={() => setEditing((k) => k + 1)}
          className="flex size-8 items-center justify-center rounded-lg bg-sutil text-texto-2 hover:bg-primaria-suave"
        >
          <Pencil className="size-4" />
        </button>
      </div>

      <section aria-label="Telefones">
        <h3 className="mb-1.5 text-xs font-semibold text-texto-3">Telefones · {client.telefones.length}</h3>
        <ul className="flex flex-col gap-1">
          {client.telefones.map((p) => (
            <li key={p.id} className="flex items-center gap-2 text-[13px]">
              <span className="font-medium text-texto">{p.numero}</span>
              <span className="text-xs text-texto-3">{p.rotulo}</span>
              <span className="flex-1" />
              {meuTail && soDigitos(p.numero).slice(-8) === meuTail && (
                <span className="rounded-full bg-primaria-suave px-2 py-0.5 text-[11px] font-semibold text-primaria">
                  Esta conversa
                </span>
              )}
            </li>
          ))}
          {!client.telefones.length && <li className="text-xs text-texto-3">Nenhum telefone cadastrado.</li>}
        </ul>
      </section>

      <section aria-label="Últimas compras">
        <h3 className="mb-1.5 text-xs font-semibold text-texto-3">Últimas compras</h3>
        {!compras?.length ? (
          <p className="text-xs text-texto-3">Ainda não há orçamentos para este cliente.</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {compras.map((q) => (
              <li key={q.id} className="flex items-center gap-2 rounded-[10px] bg-sutil px-2.5 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-texto">
                    #{q.numero} · {q.industria_nome}
                  </span>
                  <span className="text-[11px] text-texto-2">{dataBR(q.emissao)}</span>
                </span>
                <span className="text-xs font-semibold text-texto">{brl(q.total)}</span>
                <button
                  type="button"
                  disabled={repeat.isPending || !q.industry_id}
                  onClick={() => repeat.mutate(q)}
                  className="text-xs font-semibold text-primaria hover:underline disabled:opacity-50"
                >
                  Repetir
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ClientFormModal key={editing} open={editing > 0} client={client} onClose={() => setEditing(0)} />
    </div>
  );
}

function Unregistered({ chat }: { chat: WhatsappChat }) {
  const [novo, setNovo] = useState(0);
  const [vincular, setVincular] = useState(false);
  const fone = localFone(chat.telefone);
  const nomeEhTelefone = chat.nome === chat.telefone || soDigitos(chat.nome).length >= 8;

  const initial: Partial<ClientInput> = {
    nome: nomeEhTelefone ? "" : chat.nome,
    telefones: fone ? [{ rotulo: null, numero: fone, whatsapp: true, principal: true }] : [],
  };

  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex items-center gap-3">
        <div className="flex size-11 items-center justify-center rounded-full bg-alerta-bg text-lg font-bold text-alerta">?</div>
        <div>
          <p className="text-[15px] font-bold text-texto">Número não cadastrado</p>
          <p className="text-xs text-texto-2">{fone || chat.nome}</p>
        </div>
      </div>
      <div className="rounded-[10px] bg-sutil p-3 text-[13px] text-texto">
        <p className="mb-1 text-[11px] font-semibold text-texto-3">Dados trazidos do WhatsApp</p>
        {!nomeEhTelefone && <p>Nome: {chat.nome}</p>}
        <p>Telefone: {fone || "—"}</p>
      </div>
      <Button full onClick={() => setNovo((k) => k + 1)}>
        Cadastrar como novo cliente
      </Button>
      <Button full variant="secondary" onClick={() => setVincular(true)}>
        Vincular a cliente existente
      </Button>
      <p className="text-xs leading-[17px] text-texto-2">
        Vincular adiciona este número como mais um telefone do cliente. Um cliente pode ter vários telefones.
      </p>

      <ClientFormModal key={`n${novo}`} open={novo > 0} client={null} initial={initial} onClose={() => setNovo(0)} />
      {vincular && <LinkModal fone={fone} onClose={() => setVincular(false)} />}
    </div>
  );
}

function LinkModal({ fone, onClose }: { fone: string; onClose: () => void }) {
  const [busca, setBusca] = useState("");
  const q = useDebounced(busca);
  const { data, isLoading } = useClients(q);
  const qc = useQueryClient();
  const toast = useToast();

  const link = useMutation({
    mutationFn: (c: Client) => {
      const { id: _id, origem: _o, completo: _c, telefones, ...rest } = c;
      const atuais = telefones.map(({ rotulo, numero, whatsapp, principal }) => ({ rotulo, numero, whatsapp, principal }));
      const body: ClientInput = {
        ...rest,
        telefones: [...atuais, { rotulo: null, numero: fone, whatsapp: true, principal: atuais.length === 0 }],
      };
      return api.put<Client>(`/clients/${c.id}`, body);
    },
    onSuccess: (c) => {
      qc.invalidateQueries({ queryKey: ["clients"] });
      qc.invalidateQueries({ queryKey: ["client"] });
      qc.invalidateQueries({ queryKey: ["whatsapp", "chats"] });
      toast(`Número vinculado a ${c.nome}.`);
      onClose();
    },
    onError: (e: Error) => toast(e.message, "erro"),
  });

  return (
    <Modal open onClose={onClose} title="Vincular a cliente existente" subtitle={`O número ${fone} será adicionado aos telefones do cliente escolhido.`} width="max-w-[560px]">
      <SearchInput placeholder="Buscar por nome, CNPJ ou telefone" value={busca} onChange={(e) => setBusca(e.target.value)} autoFocus aria-label="Buscar cliente" />
      <ul className="mt-3 flex max-h-72 flex-col gap-1 overflow-y-auto">
        {isLoading && <li className="py-3 text-center text-sm text-texto-2">Carregando…</li>}
        {!isLoading && !data?.length && <li className="py-3 text-center text-sm text-texto-2">Nenhum cliente encontrado.</li>}
        {data?.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              disabled={link.isPending}
              onClick={() => link.mutate(c)}
              className="flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left hover:bg-primaria-suave disabled:opacity-60"
            >
              <Avatar path={c.foto_path} text={iniciais(c.nome)} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-texto">{c.nome}</span>
                <span className="text-xs text-texto-2">{join(c.cnpj, c.cidade, c.uf) || c.telefone || "—"}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
