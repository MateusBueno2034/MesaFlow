alter function public.create_member_invitation(text, public.member_role, uuid[], integer)
  set search_path = pg_catalog, public, extensions;

alter function public.accept_member_invitation(text)
  set search_path = pg_catalog, public, extensions;
