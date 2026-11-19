"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Header, PageBody } from "@/components/shell/header";
import { Button } from "@/components/ui/button";
import { Card, Loading } from "@/components/ui/card";
import { TextField } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { maskCEP, maskFone, maskUF } from "@/lib/format";
import { keys, useProfile } from "@/lib/queries";
import { supabase } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";

type Rep = Omit<Profile, "id" | "login">;

function DadosAcesso({ profile }: { profile: Profile }) {
  const [login, setLogin] = useState(profile.login ?? "");
  const [email, setEmail] = useState("");
  const [emailAtual, setEmailAtual] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const toast = useToast();
  const qc = useQueryClient();

  useEffect(() => {
    supabase()
      .auth.getUser()
      .then(({ data }) => {
        setEmail(data.user?.email ?? "");
        setEmailAtual(data.user?.email ?? "");
      });
  }, []);

  const save = useMutation({
    mutationFn: async () => {
      if (login.trim() !== (profile.login ?? "")) {
        await api.patch<Profile>("/me", { login: login.trim() || null });
      }
      if (email.trim() && email.trim() !== emailAtual) {
        const { data, error } = await supabase().auth.updateUser({ email: email.trim() });
        if (error) throw new Error("Não foi possível alterar o e-mail.");
        return data.user?.new_email ? "confirmar" : "ok";
      }
      return "ok";
    },
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: keys.profile });
      toast(r === "confirmar" ? "Enviamos um link de confirmação para o novo e-mail." : "Dados salvos.");
    },
    onError: (e: Error) => setErro(e.message),
  });

  return (
    <Card className="p-5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setErro(null);
          save.mutate();
        }}
      >
        <h2 className="mb-4 text-base font-bold">Dados de acesso</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Login"
            value={login}
            onChange={(e) => setLogin(e.target.value.toLowerCase())}
            hint="Letras minúsculas, números, ponto, hífen ou _."
          />
          <TextField label="E-mail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        {erro && <p className="mt-3 text-sm text-cancelado">{erro}</p>}
        <Button type="submit" className="mt-4" loading={save.isPending}>
          Salvar dados
        </Button>
      </form>
    </Card>
  );
}

function AlterarSenha() {
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [conf, setConf] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    if (nova.length < 8) return setErro("A nova senha precisa ter pelo menos 8 caracteres.");
    if (nova !== conf) return setErro("A confirmação não confere com a nova senha.");
    setLoading(true);
    const sb = supabase();
    const { data } = await sb.auth.getUser();
    const email = data.user?.email;
    // Confere a senha atual antes de trocar.
    const check = email ? await sb.auth.signInWithPassword({ email, password: atual }) : { error: true };
    if (check.error) {
      setLoading(false);
      return setErro("Senha atual incorreta.");
    }
    const { error } = await sb.auth.updateUser({ password: nova });
    setLoading(false);
    if (error) return setErro("Não foi possível alterar a senha.");
    setAtual("");
    setNova("");
    setConf("");
    toast("Senha alterada.");
  }

  return (
    <Card className="p-5">
      <form onSubmit={submit}>
        <h2 className="mb-4 text-base font-bold">Alterar senha</h2>
        <div className="flex flex-col gap-4">
          <TextField label="Senha atual" type="password" autoComplete="current-password" value={atual} onChange={(e) => setAtual(e.target.value)} required />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Nova senha" type="password" autoComplete="new-password" value={nova} onChange={(e) => setNova(e.target.value)} required />
            <TextField label="Confirmar nova senha" type="password" autoComplete="new-password" value={conf} onChange={(e) => setConf(e.target.value)} required />
          </div>
        </div>
        {erro && <p className="mt-3 text-sm text-cancelado">{erro}</p>}
        <Button type="submit" variant="secondary" className="mt-4" loading={loading}>
          Alterar senha
        </Button>
      </form>
    </Card>
  );
}

function DadosRepresentante({ profile }: { profile: Profile }) {
  const [f, setF] = useState<Rep>(() => {
    const { id: _id, login: _l, ...rest } = profile;
    return rest;
  });
  const toast = useToast();
  const qc = useQueryClient();
  const txt = (k: keyof Rep, mask?: (v: string) => string) => ({
    value: f[k] ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setF((s) => ({ ...s, [k]: (mask ? mask(e.target.value) : e.target.value) || null })),
  });
  const save = useMutation({
    mutationFn: () => api.patch<Profile>("/me", f),
    onSuccess: (p) => {
      qc.setQueryData(keys.profile, p);
      toast("Dados do representante salvos.");
    },
    onError: (e: Error) => toast(e.message, "erro"),
  });

  return (
    <Card className="p-5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <h2 className="text-base font-bold">Dados do representante</h2>
        <p className="mb-4 mt-1 text-[13px] text-texto-2">Aparecem no cabeçalho do PDF de todos os orçamentos.</p>
        <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
          <TextField label="Seu nome" {...txt("nome")} />
          <TextField label="Sigla do vendedor" placeholder="Ex.: CS" {...txt("vendedor", (v) => v.toUpperCase().slice(0, 10))} />
        </div>
        <div className="mt-4 flex flex-col gap-4">
          <TextField label="Razão social da representação" {...txt("empresa_razao_social")} />
          <TextField label="Endereço" {...txt("empresa_endereco")} />
          <div className="grid gap-4 sm:grid-cols-[1fr_90px_140px]">
            <TextField label="Cidade" {...txt("empresa_cidade")} />
            <TextField label="UF" {...txt("empresa_uf", maskUF)} />
            <TextField label="CEP" inputMode="numeric" {...txt("empresa_cep", maskCEP)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Telefone" inputMode="tel" {...txt("empresa_fone", maskFone)} />
            <TextField label="E-mail" type="email" {...txt("empresa_email")} />
          </div>
        </div>
        <Button type="submit" className="mt-4" loading={save.isPending}>
          Salvar representante
        </Button>
      </form>
    </Card>
  );
}

export default function PerfilPage() {
  const { data: profile, isLoading } = useProfile();
  return (
    <>
      <Header title="Perfil" />
      <PageBody>
        {isLoading || !profile ? (
          <Loading />
        ) : (
          <div className="flex max-w-[696px] flex-col gap-5">
            <DadosAcesso profile={profile} />
            <AlterarSenha />
            <DadosRepresentante profile={profile} />
          </div>
        )}
      </PageBody>
    </>
  );
}
