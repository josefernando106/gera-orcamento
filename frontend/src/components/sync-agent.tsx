"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";
import { ensureOwner, flushOutbox, getOutbox, getOutboxServer, subscribeOutbox } from "@/lib/outbox";
import { supabase } from "@/lib/supabase/client";

export function useOutbox() {
  return useSyncExternalStore(subscribeOutbox, getOutbox, getOutboxServer);
}

/** Envia a fila local ao abrir o app, quando a conexão volta e a cada minuto. */
export function SyncAgent() {
  const qc = useQueryClient();
  useEffect(() => {
    let alive = true;
    const run = async () => {
      const { data } = await supabase().auth.getSession();
      if (!data.session) return;
      ensureOwner(data.session.user.id);
      if (!navigator.onLine) return;
      const sent = await flushOutbox();
      if (alive && sent > 0) {
        qc.invalidateQueries({ queryKey: ["quotes"] });
        qc.invalidateQueries({ queryKey: ["dashboard"] });
      }
    };
    run();
    window.addEventListener("online", run);
    const t = setInterval(run, 60_000);
    return () => {
      alive = false;
      window.removeEventListener("online", run);
      clearInterval(t);
    };
  }, [qc]);
  return null;
}
