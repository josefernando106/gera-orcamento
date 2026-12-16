"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle, Pencil, RefreshCw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Header, PageBody } from "@/components/shell/header";
import { EditContactModal } from "@/components/whatsapp/contact-modal";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, Loading, Td, Th, trClass } from "@/components/ui/card";
import { SearchInput } from "@/components/ui/field";
import { ConfirmDelete } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { localFone } from "@/components/whatsapp/client-panel";
import { api, qs } from "@/lib/api";
import { useDebounced, useWhatsappStatus } from "@/lib/queries";
import type { WhatsappContact, WhatsappContactList } from "@/lib/types";

export default function ContatosPage() {
  const [busca, setBusca] = useState("");
  const q = useDebounced(busca);
  const qc = useQueryClient();
  const toast = useToast();
  const { data: status } = useWhatsappStatus();
  const connected = status?.status === "connected";
  const [editando, setEditando] = useState<WhatsappContact | null>(null);
  const [apagando, setApagando] = useState<WhatsappContact | null>(null);

  const remove = useMutation({
    mutationFn: (c: WhatsappContact) => api.del(`/whatsapp/contacts/${c.numero}`),
    onSuccess: () => {
      toast("Contato apagado.");
      setApagando(null);
      qc.invalidateQueries({ queryKey: ["whatsapp", "contacts"] });
    },
    onError: (e: Error) => toast(e.message, "erro"),
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ["whatsapp", "contacts", q],
    queryFn: () => api.get<WhatsappContactList>(`/whatsapp/contacts${qs({ search: q })}`),
    placeholderData: keepPreviousData,
  });

  const sync = useMutation({
    mutationFn: () => api.post<{ salvos: number }>("/whatsapp/contacts/sync", {}),
    onSuccess: ({ salvos }) => {
      toast(salvos ? `${salvos} contatos salvos.` : "O WhatsApp ainda não enviou a agenda. Tente em alguns minutos.");
      qc.invalidateQueries({ queryKey: ["whatsapp", "contacts"] });
    },
    onError: (e: Error) => toast(e.message, "erro"),
  });

  return (
    <>
      <Header title="Contatos" />
      <PageBody className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput
            className="sm:w-[480px]"
            placeholder="Buscar por nome ou telefone"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            aria-label="Buscar contatos"
          />
          <Button
            icon={<RefreshCw className="size-[18px]" />}
            loading={sync.isPending}
            disabled={!connected}
            onClick={() => sync.mutate()}
          >
            Buscar contatos do WhatsApp
          </Button>
        </div>
        {status && !connected && (
          <p className="text-sm text-texto-2">
            Para buscar novos contatos,{" "}
            <Link href="/whatsapp" className="font-semibold text-primaria underline">
              conecte seu WhatsApp
            </Link>
            .
          </p>
        )}
        <Card className="overflow-hidden">
          {isLoading ? (
            <Loading />
          ) : error ? (
            <EmptyState title="Não foi possível carregar" text={error.message} />
          ) : !data?.contatos.length ? (
            q ? (
              <EmptyState title="Nenhum contato encontrado" text="Tente outro nome ou telefone." />
            ) : (
              <EmptyState title="Nenhum contato salvo" text="Toque em “Buscar contatos do WhatsApp” para salvar sua agenda." />
            )
          ) : (
            <>
              <div className="max-h-[calc(100dvh-270px)] overflow-auto">
                <table className="w-full border-collapse">
                  <thead className="sticky top-0 bg-cartao">
                    <tr>
                      <Th>Nome</Th>
                      <Th>Telefone</Th>
                      <Th align="center">Empresas</Th>
                      <Th align="center">Ações</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.contatos.map((c) => (
                      <tr key={c.numero} className={trClass}>
                        <Td className="py-3">
                          <span className="font-semibold">{c.nome ?? "Sem nome"}</span>
                          {c.observacao && <span className="block max-w-xs truncate text-xs text-texto-3">{c.observacao}</span>}
                        </Td>
                        <Td>{localFone(c.numero)}</Td>
                        <Td align="center" className="text-texto-2">{c.clientes.map((x) => x.nome).join(", ") || "—"}</Td>
                        <Td align="center">
                          <div className="flex justify-center gap-1">
                            <Link
                              href={`/whatsapp?${new URLSearchParams({ numero: c.numero, nome: c.nome ?? "" })}`}
                              title="Iniciar conversa"
                              aria-label="Iniciar conversa"
                              className="rounded-lg p-2 text-primaria hover:bg-primaria-suave"
                            >
                              <MessageCircle className="size-[18px]" />
                            </Link>
                            <button type="button" title="Editar" aria-label="Editar" onClick={() => setEditando(c)} className="rounded-lg p-2 text-texto-2 hover:bg-sutil">
                              <Pencil className="size-[18px]" />
                            </button>
                            <button type="button" title="Apagar" aria-label="Apagar" onClick={() => setApagando(c)} className="rounded-lg p-2 text-cancelado hover:bg-cancelado-bg">
                              <Trash2 className="size-[18px]" />
                            </button>
                          </div>
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="border-t border-borda px-4 py-2 text-xs text-texto-2">
                {data.total > data.contatos.length
                  ? `Mostrando ${data.contatos.length} de ${data.total}. Use a busca para achar os demais.`
                  : `${data.total} contato(s)`}
              </p>
            </>
          )}
        </Card>
      </PageBody>
      {editando && <EditContactModal key={editando.numero} contact={editando} onClose={() => setEditando(null)} />}
      <ConfirmDelete
        open={Boolean(apagando)}
        title="Apagar contato?"
        message={`${apagando?.nome ?? "Este contato"} sai desta lista. Ele continua no seu celular e nos clientes vinculados.`}
        confirmLabel="Apagar"
        loading={remove.isPending}
        onConfirm={() => apagando && remove.mutate(apagando)}
        onClose={() => setApagando(null)}
      />
    </>
  );
}
