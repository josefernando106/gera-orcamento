"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Header } from "@/components/shell/header";
import { emptyState } from "@/components/quote/state";
import { Loading } from "@/components/ui/card";
import { saveWizard } from "@/lib/outbox";

/** Gera o id do orçamento no aparelho (permite salvar offline) e abre o assistente. */
export default function NovoOrcamentoPage() {
  const router = useRouter();
  useEffect(() => {
    const id = crypto.randomUUID();
    saveWizard(id, emptyState(id)); // começa como rascunho local (não existe no servidor ainda)
    router.replace(`/orcamentos/${id}`);
  }, [router]);
  return (
    <>
      <Header title="Novo orçamento" />
      <Loading />
    </>
  );
}
