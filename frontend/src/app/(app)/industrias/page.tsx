"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { IndustryFormModal } from "@/components/forms/industry-form";
import { Header, PageBody } from "@/components/shell/header";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, Loading, Td, Th, trClass } from "@/components/ui/card";
import { SearchInput } from "@/components/ui/field";
import { Avatar } from "@/components/ui/image-picker";
import { useDebounced, useIndustries } from "@/lib/queries";
import type { Industry } from "@/lib/types";

export default function IndustriasPage() {
  const [busca, setBusca] = useState("");
  const q = useDebounced(busca);
  const { data, isLoading, error } = useIndustries(q);
  const [modal, setModal] = useState<{ open: boolean; industry: Industry | null; key: number }>({
    open: false,
    industry: null,
    key: 0,
  });
  const abrir = (industry: Industry | null) => setModal((m) => ({ open: true, industry, key: m.key + 1 }));

  return (
    <>
      <Header title="Indústrias" />
      <PageBody className="flex flex-col gap-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput
            className="sm:w-[725px] sm:max-w-[60%]"
            placeholder="Buscar por nome ou CNPJ"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            aria-label="Buscar indústrias"
          />
          <Button icon={<Plus className="size-[18px]" />} onClick={() => abrir(null)}>
            Cadastrar indústria
          </Button>
        </div>
        <Card className="overflow-hidden">
          {isLoading ? (
            <Loading />
          ) : error ? (
            <EmptyState title="Não foi possível carregar" text={error.message} />
          ) : !data?.length ? (
            q ? (
              <EmptyState title="Nenhuma indústria encontrada" text="Tente outro nome ou CNPJ." />
            ) : (
              <EmptyState
                title="Nenhuma indústria cadastrada"
                text="Cadastre as indústrias que você representa. O catálogo de produtos e o cabeçalho do PDF vêm delas."
                action={
                  <Button icon={<Plus className="size-[18px]" />} onClick={() => abrir(null)}>
                    Cadastrar primeira indústria
                  </Button>
                }
              />
            )
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] border-collapse">
                <thead>
                  <tr>
                    <Th>Indústria</Th>
                    <Th>CNPJ</Th>
                    <Th>Cidade/UF</Th>
                    <Th>Contato</Th>
                    <Th>Telefone</Th>
                    <Th>E-mail</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((i) => {
                    const nome = i.nome_fantasia || i.razao_social;
                    return (
                      <tr key={i.id} className={`${trClass} cursor-pointer hover:bg-primaria-suave/50`} onClick={() => abrir(i)}>
                        <Td className="py-2.5">
                          <div className="flex items-center gap-2.5">
                            <Avatar path={i.logo_path} text={nome[0]?.toUpperCase() ?? "?"} square />
                            <div className="min-w-0">
                              <p className="truncate font-semibold">{nome}</p>
                              <p className="truncate text-xs text-texto-2">{i.razao_social}</p>
                            </div>
                          </div>
                        </Td>
                        <Td>{i.cnpj ?? "—"}</Td>
                        <Td>{i.cidade ? `${i.cidade}${i.uf ? `/${i.uf}` : ""}` : "—"}</Td>
                        <Td>{i.contato_nome ?? "—"}</Td>
                        <Td>{i.contato_fone ?? "—"}</Td>
                        <Td>{i.contato_email ?? "—"}</Td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </PageBody>
      <IndustryFormModal
        key={modal.key}
        open={modal.open}
        industry={modal.industry}
        onClose={() => setModal((m) => ({ ...m, open: false }))}
      />
    </>
  );
}
