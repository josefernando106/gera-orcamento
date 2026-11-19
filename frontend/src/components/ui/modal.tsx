"use client";

import { clsx } from "clsx";
import { Trash2, X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { Button } from "./button";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
}

export function Modal({ open, onClose, title, subtitle, children, footer, width = "max-w-[836px]" }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    if (!open && dlg.open) dlg.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={clsx(
        "m-auto max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] overflow-hidden rounded-2xl bg-cartao p-0 text-texto shadow-[0_24px_60px_rgba(22,32,42,0.25)] backdrop:bg-[#16202a]/50",
        width,
      )}
    >
      {open && (
        <div className="flex max-h-[calc(100dvh-32px)] flex-col">
          <div className="flex items-start justify-between gap-4 px-5 pt-5 sm:px-6">
            <div>
              <h2 className="text-xl font-bold">{title}</h2>
              {subtitle && <p className="mt-1 text-[13px] text-texto-2">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="-mr-1 rounded-lg p-1.5 text-texto-2 hover:bg-sutil"
            >
              <X className="size-5" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">{children}</div>
          {footer && (
            <div className="flex flex-wrap justify-end gap-3 border-t border-borda px-5 py-4 sm:px-6">
              {footer}
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}

interface ConfirmProps {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

/** Confirmação de exclusão (ícone vermelho, Cancelar + Excluir). */
export function ConfirmDelete({ open, title, message, confirmLabel, loading, onConfirm, onClose }: ConfirmProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    if (!open && dlg.open) dlg.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[calc(100vw-32px)] max-w-[440px] rounded-2xl bg-cartao p-6 text-texto shadow-[0_24px_60px_rgba(22,32,42,0.25)] backdrop:bg-[#16202a]/50"
    >
      {open && (
        <>
          <div className="flex size-12 items-center justify-center rounded-full bg-cancelado-bg text-cancelado">
            <Trash2 className="size-[22px]" />
          </div>
          <h2 className="mt-3 text-lg font-bold">{title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-texto-2">{message}</p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Button variant="secondary" onClick={onClose} disabled={loading}>
              Cancelar
            </Button>
            <Button variant="danger" icon={<Trash2 className="size-[18px]" />} loading={loading} onClick={onConfirm}>
              {confirmLabel}
            </Button>
          </div>
        </>
      )}
    </dialog>
  );
}
