-- File storage and live updates. Run after 0001.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('attachments', 'attachments', false, 4194304,
    array['image/jpeg','image/png','image/webp','image/gif','application/pdf','text/plain',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document']),
  ('logos', 'logos', true, 1048576, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- Object paths: attachments/<group>/<user>/<file>   logos/<group>/<file>
create policy nova_attach_read on storage.objects for select to authenticated using (
  case when bucket_id = 'attachments' then public.is_member(((storage.foldername(name))[1])::uuid) else false end);

create policy nova_attach_write on storage.objects for insert to authenticated with check (
  case when bucket_id = 'attachments' then
    (storage.foldername(name))[2] = auth.uid()::text
    and public.is_member(((storage.foldername(name))[1])::uuid)
    and (select attachments_enabled from public.settings)
    and (select g.allow_attachments from public.groups g where g.id = ((storage.foldername(objects.name))[1])::uuid)
  else false end);

create policy nova_attach_delete on storage.objects for delete to authenticated using (
  case when bucket_id = 'attachments' then
    public.is_admin(((storage.foldername(name))[1])::uuid)
    or ((storage.foldername(name))[2] = auth.uid()::text and public.is_member(((storage.foldername(name))[1])::uuid))
  else false end);

create policy nova_logo_write on storage.objects for insert to authenticated with check (
  case when bucket_id = 'logos' then public.is_admin(((storage.foldername(name))[1])::uuid) else false end);

alter publication supabase_realtime add table public.group_messages, public.direct_messages;
