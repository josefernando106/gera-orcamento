"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { whatsappStatusKey } from "@/lib/queries";
import type { WhatsappConnection } from "@/lib/types";

/** Primeira conexão: um botão, o QR code e três passos. */
export function ConnectWhatsapp({ connection }: { connection: WhatsappConnection }) {
  const qc = useQueryClient();
  const toast = useToast();
  const connect = useMutation({
    mutationFn: () => api.post<WhatsappConnection>("/whatsapp/connect", {}),
    onSuccess: (data) => qc.setQueryData(whatsappStatusKey, data),
    onError: (e: Error) => toast(e.message, "erro"),
  });
  const connecting = connection.status === "connecting";

  return (
    <div className="flex flex-col items-center gap-4 px-4 py-10 text-center">
      <h2 className="text-lg font-bold text-texto">Conecte seu WhatsApp</h2>
      {connecting ? (
        <>
          <ol className="max-w-sm list-decimal pl-5 text-left text-sm leading-6 text-texto-2">
            <li>Abra o WhatsApp no seu celular.</li>
            <li>
              Toque em <strong>Aparelhos conectados</strong> e depois em <strong>Conectar um aparelho</strong>.
            </li>
            <li>Aponte a câmera para o código abaixo.</li>
          </ol>
          {connection.qr_code ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={connection.qr_code} alt="QR code para conectar o WhatsApp" className="size-64 rounded-xl bg-white p-2" />
          ) : (
            <p className="text-sm text-texto-2">Gerando o código…</p>
          )}
          <p className="text-xs text-texto-3">O código muda sozinho. Esta tela avança quando a conexão terminar.</p>
        </>
      ) : (
        <>
          <p className="max-w-sm text-sm text-texto-2">
            Use o seu celular para ler e responder suas conversas e enviar orçamentos por aqui.
          </p>
          <Button onClick={() => connect.mutate()} loading={connect.isPending}>
            Conectar WhatsApp
          </Button>
        </>
      )}
    </div>
  );
}

export function DisconnectWhatsapp({ numero }: { numero: string | null }) {
  const qc = useQueryClient();
  const toast = useToast();
  const disconnect = useMutation({
    mutationFn: () => api.post<WhatsappConnection>("/whatsapp/disconnect", {}),
    onSuccess: (data) => {
      qc.removeQueries({ queryKey: ["whatsapp", "chats"] });
      qc.removeQueries({ queryKey: ["whatsapp", "messages"] });
      qc.setQueryData(whatsappStatusKey, data);
    },
    onError: (e: Error) => toast(e.message, "erro"),
  });

  return (
    <div className="flex items-center justify-between gap-2 border-t border-borda px-3 py-2 text-xs text-texto-2">
      <span className="truncate">Conectado{numero ? `: +${numero}` : ""}</span>
      <button
        type="button"
        disabled={disconnect.isPending}
        onClick={() => window.confirm("Desconectar seu WhatsApp deste sistema?") && disconnect.mutate()}
        className="font-semibold text-cancelado hover:underline"
      >
        Desconectar
      </button>
    </div>
  );
}
