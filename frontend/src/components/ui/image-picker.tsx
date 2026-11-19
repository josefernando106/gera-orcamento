"use client";

import { clsx } from "clsx";
import { Camera } from "lucide-react";
import { useRef, useState } from "react";
import { uploadImage, useImageUrl } from "@/lib/storage";
import { Button } from "./button";

interface Props {
  path: string | null;
  onChange: (path: string | null) => void;
  pasta: "industrias" | "clientes";
  title: string;
  description: string;
  buttonLabel: string;
}

/** Bloco tracejado do design: miniatura + título + "Enviar foto/logo". */
export function ImagePicker({ path, onChange, pasta, title, description, buttonLabel }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { data: url } = useImageUrl(path);

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      onChange(await uploadImage(file, pasta));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha no envio.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-4 rounded-xl border border-dashed border-borda-forte bg-sutil/60 p-3.5">
      <div
        className={clsx(
          "flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-primaria-suave text-primaria",
        )}
      >
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- URL assinada temporária do Storage
          <img src={url} alt="" className="size-full object-contain" />
        ) : (
          <Camera className="size-5" aria-hidden />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold">{title}</p>
        <p className={clsx("text-[13px]", error ? "text-cancelado" : "text-texto-2")}>{error ?? description}</p>
      </div>
      <div className="flex gap-2">
        {path && (
          <Button variant="ghost" onClick={() => onChange(null)} disabled={busy}>
            Remover
          </Button>
        )}
        <Button variant="secondary" loading={busy} onClick={() => input.current?.click()}>
          {buttonLabel}
        </Button>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg"
        className="hidden"
        onChange={(e) => pick(e.target.files?.[0])}
      />
    </div>
  );
}

/** Avatar redondo com foto (se houver) ou iniciais. */
export function Avatar({
  path,
  text,
  square,
}: {
  path?: string | null;
  text: string;
  square?: boolean;
}) {
  const { data: url } = useImageUrl(path);
  return (
    <div
      className={clsx(
        "flex size-10 shrink-0 items-center justify-center overflow-hidden bg-primaria-suave text-sm font-bold text-primaria",
        square ? "rounded-[10px]" : "rounded-full",
      )}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- URL assinada temporária do Storage
        <img src={url} alt="" className="size-full object-cover" />
      ) : (
        text
      )}
    </div>
  );
}
