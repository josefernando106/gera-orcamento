"use client";

import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase/client";

const BUCKET = "imagens";
const MAX = 2 * 1024 * 1024;

/** Envia PNG/JPG para <uid>/<pasta>/<uuid>.<ext> (a policy do bucket exige esse prefixo). */
export async function uploadImage(file: File, pasta: "industrias" | "clientes"): Promise<string> {
  if (!["image/png", "image/jpeg"].includes(file.type)) throw new Error("Envie uma imagem PNG ou JPG.");
  if (file.size > MAX) throw new Error("A imagem precisa ter no máximo 2 MB.");
  const sb = supabase();
  const { data: userData } = await sb.auth.getUser();
  const uid = userData.user?.id;
  if (!uid) throw new Error("Faça login novamente.");
  const ext = file.type === "image/png" ? "png" : "jpg";
  const path = `${uid}/${pasta}/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb.storage.from(BUCKET).upload(path, file, { contentType: file.type });
  if (error) throw new Error("Não foi possível enviar a imagem.");
  return path;
}

export function useImageUrl(path: string | null | undefined) {
  return useQuery({
    queryKey: ["img", path],
    enabled: Boolean(path),
    staleTime: 50 * 60_000,
    queryFn: async () => {
      const { data } = await supabase().storage.from(BUCKET).createSignedUrl(path!, 3600);
      return data?.signedUrl ?? null;
    },
  });
}
