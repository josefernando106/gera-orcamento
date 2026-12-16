-- Edição e exclusão de contatos sem a sincronização da agenda desfazer.
alter table public.whatsapp_contacts
  add column nome_editado text,
  add column observacao text,
  add column excluido boolean not null default false;
