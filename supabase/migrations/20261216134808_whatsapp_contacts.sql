-- Agenda do WhatsApp salva por usuário (cada um vê só os próprios contatos).

create table public.whatsapp_contacts (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  numero text not null check (numero ~ '^\d+$'),
  nome text,
  updated_at timestamptz not null default now(),
  primary key (owner_id, numero)
);

alter table public.whatsapp_contacts enable row level security;

create policy "dono: ler" on public.whatsapp_contacts
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "dono: inserir" on public.whatsapp_contacts
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "dono: atualizar" on public.whatsapp_contacts
  for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "dono: excluir" on public.whatsapp_contacts
  for delete to authenticated using (owner_id = (select auth.uid()));

revoke all on public.whatsapp_contacts from anon;
