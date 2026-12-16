"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Send } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Header } from "@/components/shell/header";
import { Button } from "@/components/ui/button";
import { EmptyState, Loading } from "@/components/ui/card";
import { SearchInput } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { ClientPanel, localFone } from "@/components/whatsapp/client-panel";
import { ConnectWhatsapp, DisconnectWhatsapp } from "@/components/whatsapp/connect";
import { QuoteBuilder, type BuilderHandle } from "@/components/whatsapp/quote-builder";
import { api, qs } from "@/lib/api";
import { cn } from "@/lib/cn";
import { iniciais } from "@/lib/format";
import { useChatMessages, useChats, useDebounced, useWhatsappStatus } from "@/lib/queries";
import type { Client, WhatsappChat } from "@/lib/types";

function hora(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const hoje = new Date();
  if (d.toDateString() === hoje.toDateString()) return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const ontem = new Date(hoje);
  ontem.setDate(hoje.getDate() - 1);
  if (d.toDateString() === ontem.toDateString()) return "Ontem";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

const card = "flex min-h-0 flex-col overflow-hidden rounded-xl border border-borda bg-cartao";

/** Mesmo número, comparando os 8 últimos dígitos (ignora DDI e nono dígito). */
const mesmoNumero = (a: string | null, b: string) => Boolean(a) && /^\d{8,}$/.test(b) && a!.slice(-8) === b.slice(-8);

export default function WhatsappPage() {
  // useSearchParams precisa de <Suspense>.
  return (
    <Suspense fallback={<Header title="WhatsApp" />}>
      <Whatsapp />
    </Suspense>
  );
}

function Whatsapp() {
  const { data: status, isLoading: carregandoStatus, error: erroStatus, refetch } = useWhatsappStatus();
  const [busca, setBusca] = useState("");
  const [naoLidas, setNaoLidas] = useState(false);
  const q = useDebounced(busca);
  const connected = status?.status === "connected";
  const { data: chats, isLoading, error } = useChats(q, naoLidas, connected);
  // Vindo da tela de Contatos: /whatsapp?numero=...&nome=...
  const params = useSearchParams();
  const numero = params.get("numero");
  const [selId, setSelId] = useState<string | null>(numero);
  const builder = useRef<BuilderHandle>(null);

  // A conversa selecionada é sempre lida da lista atual (assim o vínculo com o cliente se atualiza sozinho).
  const aberta = chats?.find((c) => c.id === selId) ?? (selId ? chats?.find((c) => mesmoNumero(c.telefone, selId)) : undefined);
  // Contato sem conversa na lista: abre uma conversa nova com o número dele.
  const nova = Boolean(connected && chats && !aberta && numero && selId === numero);
  const { data: clientes } = useQuery({
    queryKey: ["clients", "by-phone", numero],
    enabled: nova,
    queryFn: () => api.get<Client[]>(`/clients/by-phone${qs({ numero })}`),
  });
  const sel: WhatsappChat | null =
    aberta ??
    (nova
      ? {
          id: numero!,
          nome: params.get("nome") || localFone(numero),
          telefone: numero,
          nao_lidas: 0,
          ultima_mensagem: null,
          ultima_em: null,
          ultima_direcao: null,
          client: clientes?.[0] ? { id: clientes[0].id, nome: clientes[0].nome } : null,
        }
      : null);
  const totalNaoLidas = chats?.reduce((s, c) => s + (c.nao_lidas ? 1 : 0), 0) ?? 0;

  if (carregandoStatus) {
    return (
      <>
        <Header title="WhatsApp" />
        <Loading />
      </>
    );
  }

  if (!status?.configured || !connected) {
    return (
      <>
        <Header title="WhatsApp" />
        <div className="p-4 lg:p-8">
          <div className={card}>
            {status?.configured ? (
              <ConnectWhatsapp connection={status} />
            ) : (
              <>
                <EmptyState
                  title="WhatsApp indisponível no momento"
                  text={erroStatus ? erroStatus.message : "Fale com o suporte para liberar o WhatsApp."}
                />
                <Button className="mx-auto mb-8" onClick={() => refetch()}>
                  Tentar de novo
                </Button>
              </>
            )}
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <Header title="WhatsApp" />
      <div className="grid h-[calc(100dvh-64px)] flex-none grid-rows-1 gap-4 overflow-hidden p-4 lg:h-[calc(100dvh-76px)] lg:grid-cols-[300px_minmax(0,1fr)_360px]">
        {/* Conversas */}
        <section className={cn(card, sel ? "hidden lg:flex" : "flex")} aria-label="Conversas">
          <div className="flex flex-col gap-2.5 p-3">
            <SearchInput
              className="[&_input]:h-10 [&_input]:text-sm"
              placeholder="Buscar conversa ou telefone"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              aria-label="Buscar conversa"
            />
            <div className="flex gap-1.5">
              <Chip active={!naoLidas} onClick={() => setNaoLidas(false)}>
                Todas
              </Chip>
              <Chip active={naoLidas} onClick={() => setNaoLidas(true)}>
                Não lidas{totalNaoLidas ? ` · ${totalNaoLidas}` : ""}
              </Chip>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {isLoading ? (
              <Loading />
            ) : error ? (
              <EmptyState title="Não foi possível carregar" text={error.message} />
            ) : !chats?.length ? (
              <EmptyState title="Nenhuma conversa" text={q ? "Tente outro nome ou telefone." : "As conversas do WhatsApp aparecem aqui."} />
            ) : (
              <ul>
                {chats.map((c) => (
                  <ChatRow key={c.id} chat={c} active={c.id === sel?.id} onClick={() => setSelId(c.id)} />
                ))}
              </ul>
            )}
          </div>
          <DisconnectWhatsapp numero={status.numero} />
        </section>

        {/* Conversa */}
        <section className={cn(card, sel ? "flex" : "hidden lg:flex")} aria-label="Conversa">
          {sel ? (
            <ChatWindow key={sel.id} chat={sel} onBack={() => setSelId(null)} />
          ) : (
            <EmptyState title="Selecione uma conversa" text="Escolha um contato à esquerda para ler e responder." />
          )}
        </section>

        {/* Cliente + orçamento */}
        <aside className={cn(card, sel ? "flex" : "hidden lg:flex")} aria-label="Cliente e orçamento">
          {sel ? (
            <>
              <div className="min-h-0 flex-1 overflow-y-auto">
                <ClientPanel chat={sel} onRepeat={(ind, items) => builder.current?.load(ind, items)} />
              </div>
              <QuoteBuilder ref={builder} key={sel.client?.id ?? sel.id} client={sel.client} to={sel.id} />
            </>
          ) : (
            <EmptyState title="Dados do cliente" text="Ao abrir uma conversa, o cliente, as últimas compras e o orçamento aparecem aqui." />
          )}
        </aside>
      </div>
    </>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "rounded-full px-3 py-1 text-xs font-semibold transition-colors",
        active ? "bg-primaria text-inverso" : "bg-sutil text-texto-2 hover:bg-primaria-suave",
      )}
    >
      {children}
    </button>
  );
}

function ChatRow({ chat, active, onClick }: { chat: WhatsappChat; active: boolean; onClick: () => void }) {
  const novo = !chat.client;
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        aria-current={active ? "true" : undefined}
        className={cn(
          "flex w-full items-center gap-2.5 border-l-[3px] px-3 py-3 text-left transition-colors",
          active ? "border-l-primaria bg-primaria-suave" : "border-l-transparent hover:bg-sutil",
        )}
      >
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-bold",
            novo ? "bg-alerta-bg text-alerta" : "bg-primaria-suave text-primaria",
          )}
        >
          {novo ? "?" : iniciais(chat.nome)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="flex min-w-0 flex-1 items-center gap-1.5">
              <span className="truncate text-[13px] font-semibold text-texto">{chat.nome}</span>
              {chat.client && (
                <span className="max-w-[45%] shrink-0 truncate rounded-full bg-primaria-suave px-2 text-[10px] font-semibold text-primaria">
                  {chat.client.nome}
                </span>
              )}
            </span>
            <span className={cn("text-[11px]", chat.nao_lidas ? "text-destaque" : "text-texto-3")}>{hora(chat.ultima_em)}</span>
          </span>
          <span className="flex items-center gap-2">
            <span className={cn("min-w-0 flex-1 truncate text-xs", chat.nao_lidas ? "font-medium text-texto" : "text-texto-2")}>
              {chat.ultima_mensagem ?? ""}
            </span>
            {chat.nao_lidas > 0 && (
              <span className="flex size-[18px] items-center justify-center rounded-full bg-destaque text-[10px] font-bold text-inverso">
                {chat.nao_lidas}
              </span>
            )}
          </span>
        </span>
      </button>
    </li>
  );
}

function ChatWindow({ chat, onBack }: { chat: WhatsappChat; onBack: () => void }) {
  const { data: msgs, isLoading, error } = useChatMessages(chat.id);
  const [texto, setTexto] = useState("");
  const caixa = useRef<HTMLDivElement>(null);
  const qc = useQueryClient();
  const toast = useToast();

  useEffect(() => {
    const el = caixa.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs?.length]);

  const send = useMutation({
    mutationFn: (text: string) => api.post("/whatsapp/messages", { to: chat.id, text }),
    onSuccess: () => {
      setTexto("");
      qc.invalidateQueries({ queryKey: ["whatsapp"] });
    },
    onError: (e: Error) => toast(e.message, "erro"),
  });

  function submit(e?: FormEvent) {
    e?.preventDefault();
    const t = texto.trim();
    if (t && !send.isPending) send.mutate(t);
  }
  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) submit(e);
  }

  return (
    <>
      <div className="flex items-center gap-3 border-b border-borda px-4 py-3">
        <button type="button" onClick={onBack} aria-label="Voltar às conversas" className="-ml-1 rounded-lg p-1.5 text-texto lg:hidden">
          <ArrowLeft className="size-5" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-bold text-texto">{chat.nome}</p>
          <p className="truncate text-xs text-texto-2">{localFone(chat.telefone) || chat.id}</p>
        </div>
        <span
          className={cn(
            "max-w-[45%] truncate rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
            chat.client ? "bg-aprovado-bg text-aprovado" : "bg-alerta-bg text-alerta",
          )}
        >
          {chat.client ? chat.client.nome : "Não cadastrado"}
        </span>
      </div>

      <div ref={caixa} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain bg-fundo p-4" aria-live="polite">
        {isLoading ? (
          <Loading />
        ) : error ? (
          <p className="text-center text-sm text-cancelado">{error.message}</p>
        ) : !msgs?.length ? (
          <p className="m-auto text-sm text-texto-2">Nenhuma mensagem ainda.</p>
        ) : (
          msgs.map((m) => (
            <div key={m.id} className={cn("flex", m.direcao === "out" ? "justify-end" : "justify-start")}>
              <div
                className={cn(
                  "max-w-[80%] whitespace-pre-wrap break-words rounded-2xl px-3.5 pb-1.5 pt-2.5 text-[13px] leading-[19px] text-texto",
                  m.direcao === "out" ? "bg-primaria-suave" : "border border-borda bg-cartao",
                )}
              >
                {m.texto}
                <span className="mt-1 block text-[10px] text-texto-3">
                  {hora(m.em)}
                  {m.direcao === "out" && m.status ? ` · ${m.status === "queued" ? "enviando" : m.status}` : ""}
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      <form onSubmit={submit} className="flex items-end gap-2.5 border-t border-borda p-3">
        <textarea
          rows={1}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={onKey}
          placeholder="Digite uma mensagem"
          aria-label="Mensagem"
          className="max-h-32 min-h-10 flex-1 resize-none rounded-[10px] border border-borda-forte bg-cartao px-3 py-2.5 text-sm text-texto outline-none placeholder:text-texto-3 focus:border-primaria focus:ring-2 focus:ring-primaria/15"
        />
        <Button type="submit" icon={<Send className="size-4" />} loading={send.isPending} disabled={!texto.trim()}>
          Enviar
        </Button>
      </form>
    </>
  );
}
