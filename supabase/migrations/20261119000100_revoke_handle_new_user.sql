-- handle_new_user é security definer e só deve rodar pelo trigger em auth.users.
-- Sem isto ela ficaria exposta como RPC (/rest/v1/rpc/handle_new_user).
revoke execute on function public.handle_new_user() from public, anon, authenticated;
