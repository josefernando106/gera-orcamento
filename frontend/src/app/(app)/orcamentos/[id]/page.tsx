"use client";

import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { Suspense } from "react";
import { Header } from "@/components/shell/header";
import { Loading } from "@/components/ui/card";

// Só no navegador: o assistente lê o rascunho salvo neste aparelho (localStorage).
const QuoteWizard = dynamic(() => import("@/components/quote/wizard").then((m) => m.QuoteWizard), {
  ssr: false,
  loading: () => <Carregando />,
});

function Carregando() {
  return (
    <>
      <Header title="Orçamento" />
      <Loading />
    </>
  );
}

function WizardDaUrl() {
  const { id } = useParams<{ id: string }>();
  // key: reinicia o assistente ao trocar de orçamento sem desmontar a rota.
  return <QuoteWizard key={id} id={id} />;
}

export default function OrcamentoPage() {
  return (
    <Suspense fallback={<Carregando />}>
      <WizardDaUrl />
    </Suspense>
  );
}
