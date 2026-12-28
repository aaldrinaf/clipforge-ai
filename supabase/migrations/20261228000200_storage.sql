-- Private buckets. Object names always start with the owner's user id.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('sources', 'sources', false, 2147483648,
   array['video/mp4', 'video/quicktime', 'video/webm', 'video/x-matroska']),
  ('exports', 'exports', false, 1073741824, array['video/mp4', 'application/x-subrip']);

create policy "Owner can read sources" on storage.objects for select to authenticated
  using (bucket_id = 'sources' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Owner can read exports" on storage.objects for select to authenticated
  using (bucket_id = 'exports' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Uploads are only accepted at a path the server reserved with create_project(),
-- and only until that upload is finalized. There is no update or delete policy.
create policy "Owner can upload a reserved source" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'sources'
    and exists (
      select 1 from public.source_videos s
      where s.storage_path = name
        and s.user_id = (select auth.uid())
        and s.uploaded_at is null
    )
  );

-- Lets the app remove a user's own files with that user's session when they delete a
-- project, so the web app never needs the service-role key.
create policy "Owner can delete own files" on storage.objects for delete to authenticated
  using (bucket_id in ('sources', 'exports') and (storage.foldername(name))[1] = (select auth.uid())::text);
