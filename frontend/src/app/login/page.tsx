"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Logo } from "@/components/shell/sidebar";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { ensureOwner } from "@/lib/outbox";
import { supabase } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function entrar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setLoading(true);
    const { data, error } = await supabase().auth.signInWithPassword({ email: email.trim(), password: senha });
    setLoading(false);
    if (error) {
      setErro(
        error.message.toLowerCase().includes("invalid")
          ? "E-mail ou senha incorretos."
          : "Não foi possível entrar. Verifique sua conexão.",
      );
      return;
    }
    if (data.user) ensureOwner(data.user.id);
    router.replace("/");
    router.refresh();
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-fundo px-4 py-10">
      <div className="w-full max-w-[400px]">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <form onSubmit={entrar} className="rounded-2xl border border-borda bg-cartao p-6 sm:p-8">
          <h1 className="text-2xl font-bold">Entrar</h1>
          <p className="mt-1 text-sm text-texto-2">Orçamentos para representantes comerciais.</p>
          <div className="mt-6 flex flex-col gap-4">
            <TextField
              label="E-mail"
              type="email"
              autoComplete="email"
              placeholder="voce@empresa.com.br"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <TextField
              label="Senha"
              type="password"
              autoComplete="current-password"
              placeholder="Sua senha"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              required
            />
            {erro && (
              <p role="alert" className="rounded-lg bg-cancelado-bg px-3 py-2 text-sm text-cancelado">
                {erro}
              </p>
            )}
            <Button type="submit" size="lg" full loading={loading}>
              Entrar
            </Button>
          </div>
          <p className="mt-5 text-center text-xs text-texto-3">O primeiro acesso precisa de internet.</p>
        </form>
      </div>
    </div>
  );
}
