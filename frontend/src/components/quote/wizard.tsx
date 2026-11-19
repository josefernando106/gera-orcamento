"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Header, PageBody } from "@/components/shell/header";
import { useOutbox } from "@/components/sync-agent";
import { STATUS_LABEL } from "@/components/ui/badges";
import { Card, EmptyState, Loading } from "@/components/ui/card";
import { ConfirmDelete } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { ApiError, api, openPdf, qs } from "@/lib/api";
import { numero as fmtNumero } from "@/lib/format";
import { dequeue, dropWizard, enqueue, getOutbox, loadWizard, pushOne, saveWizard } from "@/lib/outbox";
import { keys, useQuote } from "@/lib/queries";
import type { LastOrder, Product, Quote, Status } from "@/lib/types";
import { emptyState, fromQuote, itemFromProduct, podeSalvar, somenteLeitura, toOutbox, type WState } from "./state";
import { StepIndustryClient } from "./step-industry-client";
import { StepItems } from "./step-items";
import { StepReview } from "./step-review";
import { Stepper } from "./stepper";

export function QuoteWizard({ id }: { id: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const outbox = useOutbox();
  const pendente = outbox.some((e) => e.id === id);

  // 1) Estado local (rascunho deste aparelho) tem prioridade; senão vem do servidor.
  //    Este componente só renderiza no navegador (ver page.tsx), então pode ler o localStorage aqui.
  const [state, setState] = useState<WState | null>(() => {
    const local = loadWizard<WState>(id);
    const pend = getOutbox().some((e) => e.id === id);
    // Estado local já sincronizado e sem mudanças: o servidor é a fonte da verdade.
    if (local && local.v === 1 && (local.dirty || pend || !local.onServer)) return local;
    if (local) dropWizard(id);
    return null;
  });
  const [usaServidor] = useState(() => state === null);

  const server = useQuote(usaServidor ? id : null);
  const naoExiste = server.error instanceof ApiError && server.error.status === 404;
  const base = useMemo(
    () => (server.data ? fromQuote(server.data) : naoExiste ? emptyState(id) : null),
    [server.data, naoExiste, id],
  );
  const current = state ?? base;

  // 2) Autosave local a cada mudança.
  const latest = useRef<WState | null>(null);
  const discarded = useRef(false);
  useEffect(() => {
    latest.current = current;
    if (current && current.dirty && !discarded.current) saveWizard(id, current);
  }, [current, id]);

  // 3) Ao sair da tela com um orçamento montado e não salvo, ele entra na fila de envio.
  useEffect(() => {
    return () => {
      const st = latest.current;
      // Só rascunhos: orçamento emitido nunca é regravado automaticamente.
      if (!discarded.current && st && st.dirty && st.status === "rascunho" && podeSalvar(st)) {
        enqueue(toOutbox(st));
      }
    };
  }, []);

  const update = useCallback(
    (patch: Partial<WState> | ((s: WState) => Partial<WState>)) => {
      setState((s) => {
        const cur = s ?? base;
        return cur ? { ...cur, ...(typeof patch === "function" ? patch(cur) : patch), dirty: true } : s;
      });
    },
    [base],
  );

  const [continuing, setContinuing] = useState(false);
  const [saving, setSaving] = useState<"pdf" | "draft" | "status" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!current && server.isLoading) {
    return (
      <>
        <Header title="Orçamento" />
        <Loading />
      </>
    );
  }
  if (!current) {
    return (
      <>
        <Header title="Orçamento" />
        <PageBody>
          <Card>
            <EmptyState
              title="Não foi possível abrir o orçamento"
              text={server.error?.message ?? "Verifique sua conexão e tente novamente."}
            />
          </Card>
        </PageBody>
      </>
    );
  }

  const st = current;
  const ro = somenteLeitura(st);
  const maxStep: 1 | 2 | 3 = !st.industry || !st.client ? 1 : st.items.length ? 3 : 2;
  const titulo =
    (st.numero ? `Orçamento ${fmtNumero(st.numero)}` : "Novo orçamento") +
    (st.step > 1 && st.client ? ` · ${st.client.nome}` : "");

  // ---------------------------------------------------------------- ações
  function escolherIndustria(ind: { id: string; nome: string }) {
    if (st.industry?.id === ind.id) return;
    if (st.items.length && !window.confirm("Trocar a indústria remove os itens já adicionados. Continuar?")) return;
    update({ industry: ind, items: [], lastOrder: null, lastOrderChecked: false });
  }

  function escolherCliente(c: { id: string; nome: string }) {
    if (st.client?.id === c.id) return;
    update((s) => ({ client: c, lastOrderChecked: s.items.length > 0 }));
  }

  async function irParaItens() {
    if (!st.industry || !st.client) return;
    if (st.items.length || st.lastOrderChecked) return update({ step: 2 });
    setContinuing(true);
    try {
      const last = await api.get<LastOrder | null>(
        `/clients/${st.client.id}/last-order${qs({ industry_id: st.industry.id, exclude: st.id })}`,
      );
      if (last && last.items.length) {
        update({
          step: 2,
          lastOrderChecked: true,
          items: last.items.map((p) => itemFromProduct(p, Number(p.quantidade))),
          lastOrder: { numero: last.numero, emissao: last.emissao, count: last.items.length },
        });
      } else {
        update({ step: 2, lastOrderChecked: true });
      }
    } catch {
      update({ step: 2, lastOrderChecked: true }); // offline: segue sem pré-carregar
    } finally {
      setContinuing(false);
    }
  }

  function cancelar() {
    discarded.current = true;
    dropWizard(id);
    if (!st.onServer) dequeue(id);
    router.push("/orcamentos");
  }

  function aplicarSalvo(q: Quote) {
    discarded.current = false;
    dropWizard(id);
    qc.setQueryData(keys.quote(id), q);
    qc.invalidateQueries({ queryKey: ["quotes"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    setState({ ...fromQuote(q), step: st.step, dirty: false });
  }

  async function salvar(status?: Status): Promise<Quote | null> {
    enqueue(toOutbox(st, status));
    setState((s) => ({ ...(s ?? st), status: status ?? st.status, dirty: false }));
    try {
      const q = await pushOne(id);
      if (q) aplicarSalvo(q);
      return q;
    } catch (e) {
      if (e instanceof ApiError && e.offline) {
        saveWizard(id, { ...st, status: status ?? st.status, dirty: false });
        return null;
      }
      throw e;
    }
  }

  async function salvarRascunho() {
    setSaving("draft");
    try {
      const q = await salvar();
      if (q) {
        discarded.current = true; // já salvo no servidor; não reenfileirar ao sair
        toast(st.status === "rascunho" ? "Rascunho salvo." : "Alterações salvas.");
        router.push("/orcamentos");
      } else {
        toast("Sem conexão: salvo neste aparelho e enviado quando a internet voltar.");
        discarded.current = true; // já está na fila
        router.push("/orcamentos");
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : "Não foi possível salvar.", "erro");
    } finally {
      setSaving(null);
    }
  }

  async function baixarPdf() {
    setSaving("pdf");
    try {
      await openPdf(id);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Não foi possível abrir o PDF.", "erro");
    } finally {
      setSaving(null);
    }
  }

  async function gerarPdf() {
    if (ro || (st.onServer && !st.dirty && st.status !== "rascunho")) return baixarPdf(); // nada a salvar
    if (!navigator.onLine) {
      toast("Gerar PDF precisa de internet. O orçamento ficou salvo neste aparelho.", "erro");
      enqueue(toOutbox(st));
      return;
    }
    setSaving("pdf");
    try {
      const q = await salvar(st.status === "rascunho" ? "enviado" : undefined);
      if (!q) {
        toast("Sem conexão com o servidor. O orçamento ficou salvo neste aparelho.", "erro");
        return;
      }
      await openPdf(id);
      toast(`Orçamento ${fmtNumero(q.numero)} gerado.`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Não foi possível gerar o PDF.", "erro");
    } finally {
      setSaving(null);
    }
  }

  async function mudarStatus(status: Status) {
    setSaving("status");
    try {
      if (st.dirty) {
        const q = await salvar(status);
        if (!q) throw new Error("Sem conexão.");
      } else {
        aplicarSalvo(await api.patch<Quote>(`/quotes/${id}/status`, { status }));
      }
      toast(`Status alterado para ${STATUS_LABEL[status]}.`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Não foi possível alterar o status.", "erro");
    } finally {
      setSaving(null);
    }
  }

  async function excluir() {
    setDeleting(true);
    try {
      await api.del(`/quotes/${id}`);
      discarded.current = true;
      dropWizard(id);
      dequeue(id);
      qc.invalidateQueries({ queryKey: ["quotes"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      toast("Rascunho excluído.");
      router.push("/orcamentos");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Não foi possível excluir.", "erro");
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  }

  return (
    <>
      <Header title={titulo} />
      <PageBody className="flex flex-col gap-5">
        {!ro && (
          <Stepper step={st.step} maxStep={maxStep} onGo={(n) => (n === 2 ? irParaItens() : update({ step: n }))} />
        )}
        {!ro && st.step === 1 && (
          <StepIndustryClient
            state={st}
            onIndustry={escolherIndustria}
            onClient={escolherCliente}
            onContinue={irParaItens}
            onCancel={cancelar}
            continuing={continuing}
          />
        )}
        {!ro && st.step === 2 && (
          <StepItems
            state={st}
            onAdd={(p: Product) => update((s) => ({ items: [...s.items, itemFromProduct(p)] }))}
            onQty={(pid, q) =>
              update((s) => ({ items: s.items.map((i) => (i.product_id === pid ? { ...i, quantidade: q } : i)) }))
            }
            onRemove={(pid) => update((s) => ({ items: s.items.filter((i) => i.product_id !== pid) }))}
            onUndoLastOrder={() => update({ items: [], lastOrder: null })}
            onContinue={() => update({ step: 3, lastOrder: null })}
          />
        )}
        {(ro || st.step === 3) && (
          <StepReview
            state={st}
            readOnly={ro}
            onChange={update}
            onEditItems={() => update({ step: 2 })}
            onPdf={gerarPdf}
            onDraft={salvarRascunho}
            onStatus={mudarStatus}
            onDelete={() => setConfirmDelete(true)}
            saving={saving}
            pendente={pendente}
          />
        )}
      </PageBody>
      <ConfirmDelete
        open={confirmDelete}
        title="Excluir rascunho?"
        message={`O orçamento ${st.numero ? fmtNumero(st.numero) : ""} será excluído. Esta ação não pode ser desfeita.`}
        confirmLabel="Excluir"
        loading={deleting}
        onConfirm={excluir}
        onClose={() => setConfirmDelete(false)}
      />
    </>
  );
}
