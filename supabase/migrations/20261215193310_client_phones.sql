-- Vários telefones por cliente (WhatsApp).
-- O telefone NÃO é chave única: o mesmo número pode aparecer em mais de um cliente
-- (ex.: filiais) e um cliente pode ter vários telefones, cada um com um rótulo.
-- clients.telefone continua existindo e espelha o telefone principal (usado no PDF).

create table public.client_phones (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id uuid not null,
  rotulo text,
  numero text not null check (length(trim(numero)) > 0),
  -- só dígitos, para casar com o número que chega do WhatsApp (DDI + DDD + número)
  digitos text generated always as (regexp_replace(numero, '\D', '', 'g')) stored,
  whatsapp boolean not null default true,
  principal boolean not null default false,
  created_at timestamptz not null default now(),
  constraint client_phones_client_fk foreign key (client_id, owner_id)
    references public.clients (id, owner_id) on delete cascade
);

create index client_phones_client_idx on public.client_phones (client_id);
create index client_phones_owner_digitos_idx on public.client_phones (owner_id, digitos);
-- no máximo um telefone principal por cliente
create unique index client_phones_um_principal on public.client_phones (client_id) where principal;

alter table public.client_phones enable row level security;

create policy "dono: ler" on public.client_phones
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "dono: inserir" on public.client_phones
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "dono: atualizar" on public.client_phones
  for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "dono: excluir" on public.client_phones
  for delete to authenticated using (owner_id = (select auth.uid()));

revoke all on public.client_phones from anon;

-- Telefones que já existiam viram o telefone principal.
insert into public.client_phones (owner_id, client_id, rotulo, numero, principal)
select owner_id, id, 'Principal', telefone, true
from public.clients
where telefone is not null and length(trim(telefone)) > 0;
