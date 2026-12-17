-- Older apps keep the existing four-parameter function. New clients supply a stable operation ID.
begin;
create or replace function public.erp_publish_notice(
  p_school uuid, p_title text, p_body text, p_important boolean, p_operation uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  prior jsonb;
  notice uuid;
begin
  if auth.uid() is null or not public.erp_has_role(p_school, array['admin','principal','teacher']) then
    raise insufficient_privilege;
  end if;
  if p_operation is null then raise exception 'Operation ID required' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_school::text,0));
  select result into prior from public.erp_operations
    where school_id=p_school and user_id=auth.uid() and operation_id=p_operation;
  if found then
    if prior->>'notice_id' is null or not exists(
      select 1 from public.erp_notices n where n.id=(prior->>'notice_id')::uuid
        and n.school_id=p_school and n.created_by=auth.uid() and n.title=btrim(p_title)
        and n.body=btrim(p_body) and n.important=coalesce(p_important,false)
    ) then raise exception 'Operation already used' using errcode='22023'; end if;
    return (prior->>'notice_id')::uuid;
  end if;
  notice := public.erp_publish_notice(p_school,p_title,p_body,p_important);
  insert into public.erp_operations(school_id,user_id,operation_id,result)
    values(p_school,auth.uid(),p_operation,jsonb_build_object('notice_id',notice));
  return notice;
end;
$$;
revoke all on function public.erp_publish_notice(uuid,text,text,boolean,uuid) from public,anon;
grant execute on function public.erp_publish_notice(uuid,text,text,boolean,uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
