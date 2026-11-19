/**
 * Salvamento local + sincronização.
 *
 * - `wizard:<id>`: estado completo do orçamento em edição, salvo a cada mudança
 *   ("Salvo automaticamente neste aparelho"). Permite retomar de onde parou.
 * - `outbox`: orçamentos salvos pelo usuário que ainda não chegaram ao servidor
 *   (coluna Sincronia = Pendente). O id é gerado no aparelho, então reenviar é seguro.
 */
import { ApiError, api } from "@/lib/api";
import type { Quote, QuoteInput, Status } from "@/lib/types";

const PREFIX = "cota:v1:";
const OUTBOX = `${PREFIX}outbox`;

export interface OutboxEntry {
  id: string;
  payload: QuoteInput;
  savedAt: string;
  meta: { cliente_nome: string; industria_nome: string; total: number; status: Status; numero?: number };
  error?: string;
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* armazenamento indisponível (modo privado, cota cheia) */
  }
}

function remove(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* idem */
  }
}

// ---------------------------------------------------------------------------
// Assinatura (para a UI reagir às mudanças da fila)
// ---------------------------------------------------------------------------
const listeners = new Set<() => void>();
let snapshot: OutboxEntry[] | null = null;

function emit() {
  snapshot = null;
  listeners.forEach((l) => l());
}

export function subscribeOutbox(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === OUTBOX) emit();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

const EMPTY: OutboxEntry[] = [];
export function getOutbox(): OutboxEntry[] {
  if (typeof window === "undefined") return EMPTY;
  snapshot ??= read<OutboxEntry[]>(OUTBOX, []);
  return snapshot;
}
export const getOutboxServer = () => EMPTY;

export function enqueue(entry: Omit<OutboxEntry, "savedAt" | "error">) {
  const list = read<OutboxEntry[]>(OUTBOX, []).filter((e) => e.id !== entry.id);
  list.push({ ...entry, savedAt: new Date().toISOString() });
  write(OUTBOX, list);
  emit();
}

export function dequeue(id: string) {
  write(OUTBOX, read<OutboxEntry[]>(OUTBOX, []).filter((e) => e.id !== id));
  emit();
}

function markError(id: string, error: string) {
  write(
    OUTBOX,
    read<OutboxEntry[]>(OUTBOX, []).map((e) => (e.id === id ? { ...e, error } : e)),
  );
  emit();
}

export function clearOutbox() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIX))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    /* idem */
  }
  emit();
}

/** Envia um orçamento da fila. Retorna o orçamento salvo, ou null se ficou pendente (offline). */
export async function pushOne(id: string): Promise<Quote | null> {
  const entry = read<OutboxEntry[]>(OUTBOX, []).find((e) => e.id === id);
  if (!entry) return null;
  try {
    const saved = await api.put<Quote>(`/quotes/${id}`, entry.payload);
    dequeue(id);
    return saved;
  } catch (err) {
    if (err instanceof ApiError && !err.offline && err.status !== 401) {
      markError(id, err.message);
    }
    throw err;
  }
}

let flushing = false;
/** Tenta enviar toda a fila. Para no primeiro erro de conexão. */
export async function flushOutbox(): Promise<number> {
  if (flushing) return 0;
  flushing = true;
  let sent = 0;
  try {
    for (const entry of read<OutboxEntry[]>(OUTBOX, [])) {
      if (entry.error) continue; // precisa de ação do usuário
      try {
        await pushOne(entry.id);
        sent++;
      } catch (err) {
        if (err instanceof ApiError && (err.offline || err.status === 401)) break;
      }
    }
  } finally {
    flushing = false;
  }
  return sent;
}

/**
 * Os dados locais pertencem a um usuário. Se outra pessoa entrar neste aparelho,
 * os rascunhos e pendências do anterior são descartados (nunca enviados na conta errada).
 */
export function ensureOwner(userId: string) {
  const key = `${PREFIX}owner`;
  let atual: string | null = null;
  try {
    atual = localStorage.getItem(key);
  } catch {
    return;
  }
  if (atual !== userId) {
    clearOutbox();
    try {
      localStorage.setItem(key, userId);
    } catch {
      /* idem */
    }
  }
}

// ---------------------------------------------------------------------------
// Estado do assistente (orçamento em edição)
// ---------------------------------------------------------------------------
export function loadWizard<T>(id: string): T | null {
  return read<T | null>(`${PREFIX}wizard:${id}`, null);
}

export function saveWizard(id: string, state: unknown) {
  write(`${PREFIX}wizard:${id}`, state);
}

export function dropWizard(id: string) {
  remove(`${PREFIX}wizard:${id}`);
}
