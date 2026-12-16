"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { ClientFormModal } from "@/components/forms/client-form";
import { Header, PageBody } from "@/components/shell/header";
import { SituacaoBadge } from "@/components/ui/badges";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, Loading, Td, Th, trClass } from "@/components/ui/card";
import { SearchInput } from "@/components/ui/field";
import { Avatar } from "@/components/ui/image-picker";
import { iniciais } from "@/lib/format";
import { useClients, useDebounced } from "@/lib/queries";
import type { Client } from "@/lib/types";

export default function ClientesPage() {
  const [busca, setBusca] = useState("");
  const q = useDebounced(busca);
  const { data, isLoading, error } = useClients(q);
  const [modal, setModal] = useState<{ open: boolean; client: Client | null; key: number }>({
    open: false,
    client: null,
    key: 0,
  });
  const abrir = (client: Client | null) => setModal((m) => ({ open: true, client, key: m.key + 1 }));

  return (
    <>
      <Header title="Clientes" />
      <PageBody className="flex flex-col gap-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput
            className="sm:w-[725px] sm:max-w-[60%]"
            placeholder="Buscar por nome ou CNPJ"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            aria-label="Buscar clientes"
          />
          <Button icon={<Plus className="size-[18px]" />} onClick={() => abrir(null)}>
            Cadastrar cliente
          </Button>
        </div>
        <Card className="overflow-hidden">
          {isLoading ? (
            <Loading />
          ) : error ? (
            <EmptyState title="Não foi possível carregar" text={error.message} />
          ) : !data?.length ? (
            q ? (
              <EmptyState title="Nenhum cliente encontrado" text="Tente outro nome ou CNPJ." />
            ) : (
              <EmptyState
                title="Nenhum cliente cadastrado"
                text="Cadastre seus clientes. Só o nome é obrigatório; o resto pode ser completado depois."
                action={
                  <Button icon={<Plus className="size-[18px]" />} onClick={() => abrir(null)}>
                    Cadastrar primeiro cliente
                  </Button>
                }
              />
            )
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] border-collapse">
                <thead>
                  <tr>
                    <Th>Cliente</Th>
                    <Th>CNPJ</Th>
                    <Th>Cidade/UF</Th>
                    <Th>Telefone</Th>
                    <Th>Origem</Th>
                    <Th>Situação</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((c) => (
                    <tr key={c.id} className={`${trClass} cursor-pointer hover:bg-primaria-suave/50`} onClick={() => abrir(c)}>
                      <Td className="py-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar path={c.foto_path} text={iniciais(c.nome)} />
                          <span className="font-semibold">{c.nome}</span>
                        </div>
                      </Td>
                      <Td>{c.cnpj ?? "—"}</Td>
                      <Td>{c.cidade ? `${c.cidade}${c.uf ? `/${c.uf}` : ""}` : "—"}</Td>
                      <Td>
                        {c.telefone ?? "—"}
                        {c.telefones.length > 1 && (
                          <span className="ml-1.5 text-xs text-texto-3">+{c.telefones.length - 1}</span>
                        )}
                      </Td>
                      <Td className="text-texto-2">{c.origem === "whatsapp" ? "WhatsApp" : "Manual"}</Td>
                      <Td>
                        <SituacaoBadge completo={c.completo} />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </PageBody>
      <ClientFormModal
        key={modal.key}
        open={modal.open}
        client={modal.client}
        onClose={() => setModal((m) => ({ ...m, open: false }))}
      />
    </>
  );
}
