"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { ProductFormModal } from "@/components/forms/product-form";
import { Header, PageBody } from "@/components/shell/header";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, EmptyState, Loading, Td, Th, trClass } from "@/components/ui/card";
import { SearchInput, SelectField } from "@/components/ui/field";
import { ConfirmDelete } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { brl, num2, qtd } from "@/lib/format";
import { useDebounced, useIndustries, useProducts } from "@/lib/queries";
import type { Product } from "@/lib/types";

const PAGE = 20;
const KEY = "cota:v1:produtos:industria";

export default function ProdutosPage() {
  const { data: industrias, isLoading: loadingInd } = useIndustries();
  // Indústria escolhida: a última vista neste aparelho, ou a primeira da lista.
  const [escolhida, setEscolhida] = useState<string>(() => {
    try {
      return localStorage.getItem(KEY) ?? "";
    } catch {
      return "";
    }
  });
  const industryId =
    industrias?.find((i) => i.id === escolhida)?.id ?? industrias?.[0]?.id ?? "";
  const [busca, setBusca] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(busca);
  const { data, isLoading } = useProducts(industryId || null, q, page, PAGE);
  const [modal, setModal] = useState<{ open: boolean; product: Product | null; key: number }>({
    open: false,
    product: null,
    key: 0,
  });
  const [excluir, setExcluir] = useState<Product | null>(null);
  const qc = useQueryClient();
  const toast = useToast();

  const industria = industrias?.find((i) => i.id === industryId);
  const nome = industria?.nome_fantasia || industria?.razao_social || "";
  const abrir = (product: Product | null) => setModal((m) => ({ open: true, product, key: m.key + 1 }));

  const del = useMutation({
    mutationFn: (p: Product) => api.del(`/products/${p.id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["industries"] });
      toast("Produto excluído.");
      setExcluir(null);
    },
    onError: (e: Error) => toast(e.message, "erro"),
  });

  if (!loadingInd && !industrias?.length) {
    return (
      <>
        <Header title="Produtos" />
        <PageBody>
          <Card>
            <EmptyState
              title="Cadastre uma indústria primeiro"
              text="Todo produto pertence a uma indústria. Cadastre a indústria e depois o catálogo dela."
              action={<ButtonLink href="/industrias">Ir para Indústrias</ButtonLink>}
            />
          </Card>
        </PageBody>
      </>
    );
  }

  const total = data?.total ?? 0;
  const ini = total ? (page - 1) * PAGE + 1 : 0;
  const fim = Math.min(page * PAGE, total);

  return (
    <>
      <Header title="Produtos" />
      <PageBody className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <SelectField
            label={<span className="font-normal text-texto-2">Indústria</span>}
            className="lg:w-[260px]"
            value={industryId}
            onChange={(e) => {
              setEscolhida(e.target.value);
              setPage(1);
              try {
                localStorage.setItem(KEY, e.target.value);
              } catch {
                /* sem storage */
              }
            }}
          >
            {industrias?.map((i) => (
              <option key={i.id} value={i.id}>
                {i.nome_fantasia || i.razao_social}
              </option>
            ))}
          </SelectField>
          <SearchInput
            className="flex-1"
            placeholder="Buscar produto por nome ou código"
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value);
              setPage(1);
            }}
            aria-label="Buscar produtos"
          />
          <Button icon={<Plus className="size-[18px]" />} onClick={() => abrir(null)} disabled={!industryId}>
            Cadastrar produto
          </Button>
        </div>

        <p className="text-base font-bold">
          Catálogo {nome} <span className="text-sm font-normal text-texto-2">· {industria?.produtos ?? 0} produtos</span>
        </p>

        <Card className="overflow-hidden">
          {isLoading || !industryId ? (
            <Loading />
          ) : !data?.items.length ? (
            q ? (
              <EmptyState title="Nenhum produto encontrado" text="Tente outro nome ou código." />
            ) : (
              <EmptyState
                title={`${nome} ainda não tem produtos`}
                text="Cadastre o catálogo dessa indústria para usar nos orçamentos."
                action={
                  <Button icon={<Plus className="size-[18px]" />} onClick={() => abrir(null)}>
                    Cadastrar primeiro produto
                  </Button>
                }
              />
            )
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] border-collapse">
                  <thead>
                    <tr>
                      <Th className="w-[100px]">Código</Th>
                      <Th>Produto</Th>
                      <Th align="center">Emb.</Th>
                      <Th align="right">Preço unit.</Th>
                      <Th align="center">% IPI</Th>
                      <Th align="center">% ST</Th>
                      <Th className="w-[96px]" />
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((p) => (
                      <tr key={p.id} className={trClass}>
                        <Td className="font-semibold text-primaria">{p.codigo}</Td>
                        <Td>{p.descricao}</Td>
                        <Td align="center">{p.venda_tipo === "peso" ? `KG · ${qtd(p.multiplo ?? 1)} em ${qtd(p.multiplo ?? 1)}` : p.emb_label}</Td>
                        <Td align="right" className="font-semibold tabular-nums">
                          {brl(p.preco)}
                          {p.venda_tipo === "peso" && <span className="font-normal text-texto-2">/kg</span>}
                        </Td>
                        <Td align="center" className="text-texto-2">{num2(p.ipi).replace(",00", "")}</Td>
                        <Td align="center" className="text-texto-2">{num2(p.st).replace(",00", "")}</Td>
                        <Td>
                          <div className="flex justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => abrir(p)}
                              className="rounded-lg p-2 text-texto-2 hover:bg-sutil"
                              aria-label={`Editar ${p.descricao}`}
                            >
                              <Pencil className="size-[18px]" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setExcluir(p)}
                              className="rounded-lg p-2 text-cancelado hover:bg-cancelado-bg"
                              aria-label={`Excluir ${p.descricao}`}
                            >
                              <Trash2 className="size-[18px]" />
                            </button>
                          </div>
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-borda px-4 py-3">
                <p className="text-[13px] text-texto-2">
                  Mostrando {ini}–{fim} de {total}
                </p>
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                    Anterior
                  </Button>
                  <Button variant="secondary" size="sm" disabled={fim >= total} onClick={() => setPage((p) => p + 1)}>
                    Próxima
                  </Button>
                </div>
              </div>
            </>
          )}
        </Card>
      </PageBody>

      {industrias && (
        <ProductFormModal
          key={modal.key}
          open={modal.open}
          product={modal.product}
          industryId={industryId}
          industries={industrias}
          onClose={() => setModal((m) => ({ ...m, open: false }))}
        />
      )}
      <ConfirmDelete
        open={Boolean(excluir)}
        title="Excluir produto?"
        message={
          <>
            {excluir?.codigo} · {excluir?.descricao} será removido do catálogo da {nome}. Orçamentos já gerados não são
            alterados.
          </>
        }
        confirmLabel="Excluir produto"
        loading={del.isPending}
        onConfirm={() => excluir && del.mutate(excluir)}
        onClose={() => setExcluir(null)}
      />
    </>
  );
}
