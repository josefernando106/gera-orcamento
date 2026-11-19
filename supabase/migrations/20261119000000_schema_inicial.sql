-- Cota — schema inicial
-- Cada representante (auth.users) só enxerga os próprios dados (RLS por owner_id).
-- Chaves estrangeiras compostas (id, owner_id) garantem que um registro nunca
-- aponte para dados de outro representante.

-- ---------------------------------------------------------------------------
-- Utilitários
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Perfis (dados de acesso + cabeçalho do representante no PDF)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  login text unique check (login is null or login ~ '^[a-z0-9._-]{3,40}$'),
  nome text,
  vendedor text,                    -- sigla que aparece no PDF (ex.: "CS")
  empresa_razao_social text,
  empresa_endereco text,
  empresa_cidade text,
  empresa_uf text check (empresa_uf is null or empresa_uf ~ '^[A-Z]{2}$'),
  empresa_cep text,
  empresa_fone text,
  empresa_email text,
  next_quote_number integer not null default 1 check (next_quote_number > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Cria o perfil automaticamente quando um usuário se cadastra no Auth.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, nome)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'nome', split_part(new.email, '@', 1)));
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Indústrias representadas
-- ---------------------------------------------------------------------------
create table public.industries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  razao_social text not null check (length(trim(razao_social)) > 0),
  nome_fantasia text,
  cnpj text,
  inscricao_estadual text,
  cep text,
  uf text check (uf is null or uf ~ '^[A-Z]{2}$'),
  endereco text,
  bairro text,
  cidade text,
  contato_nome text,
  contato_fone text,
  contato_email text,
  logo_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);

create index industries_owner_idx on public.industries (owner_id);
create trigger industries_updated_at before update on public.industries
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Clientes
-- ---------------------------------------------------------------------------
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome text not null check (length(trim(nome)) > 0),
  telefone text,
  contato text,
  cnpj text,
  inscricao_estadual text,
  email text,
  cep text,
  uf text check (uf is null or uf ~ '^[A-Z]{2}$'),
  endereco text,
  bairro text,
  cidade text,
  origem text not null default 'manual' check (origem in ('manual', 'whatsapp')),
  foto_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);

create index clients_owner_idx on public.clients (owner_id);
create trigger clients_updated_at before update on public.clients
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Produtos (catálogo de cada indústria; sem controle de estoque)
-- ---------------------------------------------------------------------------
create table public.products (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  industry_id uuid not null,
  codigo text not null check (length(trim(codigo)) > 0),
  descricao text not null check (length(trim(descricao)) > 0),
  -- 'embalagem': quantidade em embalagens (CX/FD/PCT…) com N unidades cada.
  -- 'peso': quantidade em kg, sempre múltipla de `multiplo`.
  venda_tipo text not null check (venda_tipo in ('embalagem', 'peso')),
  emb_tipo text check (emb_tipo in ('CX', 'FD', 'PCT', 'DP', 'UN')),
  unidades_por_emb integer check (unidades_por_emb > 0),
  multiplo numeric(10, 3) check (multiplo > 0),
  preco numeric(12, 2) not null check (preco >= 0),
  ipi numeric(5, 2) not null default 0 check (ipi between 0 and 100),
  st numeric(5, 2) not null default 0 check (st between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_industry_fk foreign key (industry_id, owner_id)
    references public.industries (id, owner_id) on delete cascade,
  constraint products_codigo_unico unique (industry_id, codigo),
  unique (id, owner_id),
  constraint products_regra_embalagem check (
    (venda_tipo = 'embalagem' and emb_tipo is not null and unidades_por_emb is not null and multiplo is null)
    or (venda_tipo = 'peso' and multiplo is not null and emb_tipo is null and unidades_por_emb is null)
  )
);

create index products_owner_idx on public.products (owner_id);
create index products_industry_idx on public.products (industry_id, descricao);

create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Orçamentos
-- Os dados de indústria, cliente e itens são copiados (snapshot) no orçamento,
-- para que excluir/editar cadastros não altere orçamentos já gerados.
-- ---------------------------------------------------------------------------
create table public.quotes (
  id uuid primary key,              -- gerado no cliente (permite salvar offline e reenviar)
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  numero integer not null,
  status text not null default 'rascunho'
    check (status in ('rascunho', 'enviado', 'aprovado', 'cancelado')),
  emissao date not null default current_date,
  industry_id uuid,
  client_id uuid,
  industry_snapshot jsonb not null,
  client_snapshot jsonb not null,
  representante_snapshot jsonb not null default '{}'::jsonb,
  desconto_pct numeric(5, 2) not null default 0 check (desconto_pct between 0 and 100),
  frete numeric(12, 2) not null default 0 check (frete >= 0),
  condicao_pagamento text,
  transportadora text,
  transportadora_fone text,
  observacao text,
  qtd_produtos numeric(14, 3) not null default 0,
  subtotal numeric(14, 2) not null default 0,
  ipi_total numeric(14, 2) not null default 0,
  st_total numeric(14, 2) not null default 0,
  desconto_total numeric(14, 2) not null default 0,
  total numeric(14, 2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id),
  unique (owner_id, numero),
  constraint quotes_industry_fk foreign key (industry_id, owner_id)
    references public.industries (id, owner_id) on delete set null (industry_id),
  constraint quotes_client_fk foreign key (client_id, owner_id)
    references public.clients (id, owner_id) on delete set null (client_id)
);

create index quotes_owner_idx on public.quotes (owner_id, numero desc);
create index quotes_client_idx on public.quotes (client_id, industry_id, emissao desc);
create trigger quotes_updated_at before update on public.quotes
  for each row execute function public.set_updated_at();

create table public.quote_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  quote_id uuid not null,
  posicao integer not null,
  product_id uuid,
  codigo text not null,
  descricao text not null,
  venda_tipo text not null check (venda_tipo in ('embalagem', 'peso')),
  emb_tipo text,
  unidades_por_emb integer,
  multiplo numeric(10, 3),
  quantidade numeric(12, 3) not null check (quantidade > 0),
  preco numeric(12, 2) not null check (preco >= 0),
  ipi numeric(5, 2) not null default 0,
  st numeric(5, 2) not null default 0,
  total numeric(14, 2) not null,
  constraint quote_items_quote_fk foreign key (quote_id, owner_id)
    references public.quotes (id, owner_id) on delete cascade,
  constraint quote_items_product_fk foreign key (product_id, owner_id)
    references public.products (id, owner_id) on delete set null (product_id),
  unique (quote_id, posicao)
);

create index quote_items_quote_idx on public.quote_items (quote_id);
create index quote_items_owner_idx on public.quote_items (owner_id);
create index quote_items_product_idx on public.quote_items (product_id);

-- ---------------------------------------------------------------------------
-- RLS: cada representante acessa apenas as próprias linhas
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.industries enable row level security;
alter table public.clients enable row level security;
alter table public.products enable row level security;
alter table public.quotes enable row level security;
alter table public.quote_items enable row level security;

create policy "perfil: ler o próprio" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "perfil: atualizar o próprio" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

do $$
declare
  t text;
begin
  foreach t in array array['industries', 'clients', 'products', 'quotes', 'quote_items'] loop
    execute format(
      'create policy "dono: ler" on public.%I for select to authenticated using (owner_id = (select auth.uid()))', t);
    execute format(
      'create policy "dono: inserir" on public.%I for insert to authenticated with check (owner_id = (select auth.uid()))', t);
    execute format(
      'create policy "dono: atualizar" on public.%I for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))', t);
    execute format(
      'create policy "dono: excluir" on public.%I for delete to authenticated using (owner_id = (select auth.uid()))', t);
  end loop;
end;
$$;

-- Nada é acessível sem login.
revoke all on public.profiles, public.industries, public.clients, public.products,
  public.quotes, public.quote_items from anon;

-- ---------------------------------------------------------------------------
-- Storage: logos de indústrias e fotos de clientes
-- Caminho obrigatório: <auth.uid()>/<pasta>/<arquivo>
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('imagens', 'imagens', false, 2097152, array['image/png', 'image/jpeg'])
on conflict (id) do nothing;

create policy "imagens: ler as próprias" on storage.objects
  for select to authenticated
  using (bucket_id = 'imagens' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "imagens: enviar nas próprias pastas" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'imagens' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "imagens: atualizar as próprias" on storage.objects
  for update to authenticated
  using (bucket_id = 'imagens' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'imagens' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "imagens: excluir as próprias" on storage.objects
  for delete to authenticated
  using (bucket_id = 'imagens' and (storage.foldername(name))[1] = (select auth.uid())::text);
