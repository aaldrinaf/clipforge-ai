-- Credit ledger, job queue and the functions that are allowed to change state.

-- Credits --------------------------------------------------------------------

-- The only writer of balances. Replaying a key changes nothing.
create function public.apply_credits(
  p_user uuid, p_kind public.credit_kind, p_amount integer, p_reason text, p_job uuid, p_key text
) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.credit_transactions (user_id, kind, amount, reason, job_id, idempotency_key)
  values (p_user, p_kind, p_amount, p_reason, p_job, p_key)
  on conflict (idempotency_key) do nothing;
  if not found then
    return false;
  end if;
  update public.credit_balances set balance = balance + p_amount
  where user_id = p_user and balance + p_amount >= 0;
  if not found then
    raise exception 'insufficient_credits' using errcode = 'P0001';
  end if;
  return true;
end $$;

-- Gives back what a job was charged, once.
create function public.refund_job(p_user uuid, p_job uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_amount integer;
begin
  select -sum(amount) into v_amount from public.credit_transactions
  where job_id = p_job and user_id = p_user;
  if v_amount > 0 then
    perform public.apply_credits(p_user, 'refund', v_amount, 'Processing failed',
      p_job, 'refund:' || p_job || ':' || (select count(*) from public.credit_transactions
                                           where job_id = p_job and kind = 'charge'));
  end if;
end $$;

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 80), ''));
  insert into public.credit_balances (user_id) values (new.id);
  perform public.apply_credits(new.id, 'grant', 60, 'Welcome credits', null, 'welcome:' || new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Queue (worker only) ----------------------------------------------------------

create function public.enqueue_job(p_project uuid, p_user uuid, p_type public.job_type, p_key text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  insert into public.processing_jobs (project_id, user_id, type, idempotency_key)
  values (p_project, p_user, p_type, p_key)
  on conflict (idempotency_key) do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from public.processing_jobs where idempotency_key = p_key;
  end if;
  return v_id;
end $$;

-- Marks a job failed for good and moves everything that depends on it.
create function public.settle_failed_job(p_job uuid, p_code text, p_message text) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.processing_jobs;
begin
  update public.processing_jobs
  set status = 'failed', error_code = left(p_code, 60), error_message = left(p_message, 500),
      locked_by = null, lease_expires_at = null, finished_at = now()
  where id = p_job returning * into j;
  if j.type = 'render' then
    update public.exports set status = 'failed' where job_id = p_job;
  else
    update public.projects set status = 'failed' where id = j.project_id;
  end if;
  perform public.refund_job(j.user_id, p_job);
end $$;

-- Takes the next job. A job whose worker died is picked up again when its lease
-- runs out, or failed if it has no attempts left.
create function public.claim_job(p_worker text, p_types public.job_type[], p_lease_seconds integer)
returns setof public.processing_jobs
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  for v_id in
    select id from public.processing_jobs
    where status = 'running' and lease_expires_at < now() and attempts >= max_attempts
    for update skip locked
  loop
    perform public.settle_failed_job(v_id, 'worker_lost',
      'Processing stopped unexpectedly. You can try again.');
  end loop;

  select id into v_id from public.processing_jobs
  where type = any (p_types)
    and ((status = 'queued' and run_after <= now())
      or (status = 'running' and lease_expires_at < now() and attempts < max_attempts))
  order by run_after
  limit 1
  for update skip locked;
  if v_id is null then
    return;
  end if;

  update public.exports set status = 'rendering' where job_id = v_id;
  return query
    update public.processing_jobs
    set status = 'running', attempts = attempts + 1, locked_by = p_worker,
        lease_expires_at = now() + make_interval(secs => p_lease_seconds),
        started_at = coalesce(started_at, now()), stage = null, progress = null,
        error_code = null, error_message = null
    where id = v_id returning *;
end $$;

-- False means the lease was lost and the worker must stop.
create function public.heartbeat_job(
  p_job uuid, p_worker text, p_stage text, p_progress integer, p_lease_seconds integer
) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.processing_jobs
  set stage = p_stage, progress = p_progress,
      lease_expires_at = now() + make_interval(secs => p_lease_seconds)
  where id = p_job and locked_by = p_worker and status = 'running';
  return found;
end $$;

create function public.fail_job(
  p_job uuid, p_worker text, p_code text, p_message text, p_retryable boolean
) returns public.job_status
language plpgsql security definer set search_path = '' as $$
declare j public.processing_jobs;
begin
  select * into j from public.processing_jobs
  where id = p_job and locked_by = p_worker and status = 'running' for update;
  if not found then
    return null;
  end if;
  if p_retryable and j.attempts < j.max_attempts then
    update public.processing_jobs
    set status = 'queued', locked_by = null, lease_expires_at = null, stage = null, progress = null,
        error_code = left(p_code, 60), error_message = left(p_message, 500),
        run_after = now() + make_interval(secs => 10 * power(3, j.attempts - 1))
    where id = p_job;
    update public.exports set status = 'queued' where job_id = p_job;
    return 'queued';
  end if;
  perform public.settle_failed_job(p_job, p_code, p_message);
  return 'failed';
end $$;

-- Locks the job for its current worker and marks it done. Called first by every
-- complete_* function, so results and status commit together or not at all.
create function public.finish_job(p_job uuid, p_worker text, p_type public.job_type)
returns public.processing_jobs
language plpgsql security definer set search_path = '' as $$
declare j public.processing_jobs;
begin
  update public.processing_jobs
  set status = 'succeeded', progress = 100, stage = null, locked_by = null, lease_expires_at = null,
      error_code = null, error_message = null, finished_at = now()
  where id = p_job and locked_by = p_worker and status = 'running' and type = p_type
  returning * into j;
  if not found then
    raise exception 'lease_lost' using errcode = 'P0001';
  end if;
  return j;
end $$;

-- Saves the measured metadata, charges one credit per started minute, queues transcription.
create function public.complete_probe(
  p_job uuid, p_worker text, p_duration_ms integer, p_width integer, p_height integer,
  p_fps numeric, p_video_codec text, p_audio_codec text
) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.processing_jobs; v_next uuid;
begin
  j := public.finish_job(p_job, p_worker, 'probe');
  update public.source_videos
  set duration_ms = p_duration_ms, width = p_width, height = p_height, fps = p_fps,
      video_codec = p_video_codec, audio_codec = p_audio_codec
  where project_id = j.project_id;
  v_next := public.enqueue_job(j.project_id, j.user_id, 'transcribe', 'transcribe:' || j.project_id);
  perform public.apply_credits(j.user_id, 'charge', -ceil(p_duration_ms / 60000.0)::integer,
    'Video analysis', v_next, 'charge:' || v_next || ':1');
end $$;

create function public.complete_transcribe(
  p_job uuid, p_worker text, p_provider text, p_model text, p_language text,
  p_segments jsonb
) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.processing_jobs; v_transcript uuid;
begin
  j := public.finish_job(p_job, p_worker, 'transcribe');
  delete from public.transcripts where project_id = j.project_id;
  insert into public.transcripts (project_id, user_id, provider, model, language, full_text)
  select j.project_id, j.user_id, p_provider, p_model, nullif(p_language, ''),
         coalesce(string_agg(s.value ->> 'text', ' ' order by s.ordinality), '')
  from jsonb_array_elements(p_segments) with ordinality s
  returning id into v_transcript;
  insert into public.transcript_segments (transcript_id, user_id, idx, start_ms, end_ms, text, words)
  select v_transcript, j.user_id, (s.ordinality - 1)::integer, (s.value ->> 'startMs')::integer,
         (s.value ->> 'endMs')::integer, s.value ->> 'text', s.value -> 'words'
  from jsonb_array_elements(p_segments) with ordinality s;
  perform public.enqueue_job(j.project_id, j.user_id, 'suggest', 'suggest:' || j.project_id);
end $$;

create function public.complete_suggest(p_job uuid, p_worker text, p_suggested_by text, p_clips jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare j public.processing_jobs; c record; v_clip uuid;
begin
  j := public.finish_job(p_job, p_worker, 'suggest');
  delete from public.clips where project_id = j.project_id;
  for c in select value as v, ordinality as n from jsonb_array_elements(p_clips) with ordinality loop
    insert into public.clips (project_id, user_id, idx, suggested_by, start_ms, end_ms,
                              title, hook, description, hashtags, rationale)
    values (j.project_id, j.user_id, (c.n - 1)::integer, p_suggested_by,
            (c.v ->> 'startMs')::integer, (c.v ->> 'endMs')::integer,
            c.v ->> 'title', c.v ->> 'hook', c.v ->> 'description',
            array(select jsonb_array_elements_text(c.v -> 'hashtags')), c.v ->> 'rationale')
    returning id into v_clip;
    insert into public.subtitles (clip_id, user_id, cues) values (v_clip, j.user_id, c.v -> 'cues');
  end loop;
  update public.projects set status = 'ready' where id = j.project_id;
end $$;

-- Only called after the worker has checked the uploaded file; the row must exist in storage too.
create function public.complete_render(
  p_job uuid, p_worker text, p_path text, p_subtitle_path text,
  p_width integer, p_height integer, p_duration_ms integer, p_size_bytes bigint
) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.processing_jobs;
begin
  j := public.finish_job(p_job, p_worker, 'render');
  if not exists (
    select 1 from storage.objects
    where bucket_id = 'exports' and name = p_path and (metadata ->> 'size')::bigint = p_size_bytes
  ) then
    raise exception 'output_missing' using errcode = 'P0001';
  end if;
  update public.exports
  set status = 'completed', storage_path = p_path, subtitle_path = nullif(p_subtitle_path, ''), width = p_width,
      height = p_height, duration_ms = p_duration_ms, size_bytes = p_size_bytes, completed_at = now()
  where job_id = p_job;
end $$;

-- User actions (called with the user's own session) ------------------------------

create function public.create_project(p_title text, p_filename text, p_mime text, p_size bigint)
returns table (project_id uuid, storage_path text)
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_project uuid := gen_random_uuid(); v_path text;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  -- Serialize per user so parallel requests can't slip past the limits.
  perform 1 from public.credit_balances where user_id = v_user for update;
  if (select balance from public.credit_balances where user_id = v_user) < 1 then
    raise exception 'insufficient_credits' using errcode = 'P0001';
  end if;
  if (select count(*) from public.projects p
      where p.user_id = v_user and p.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  v_path := v_user || '/' || v_project || '/source' || case p_mime
    when 'video/mp4' then '.mp4' when 'video/quicktime' then '.mov'
    when 'video/webm' then '.webm' else '.mkv' end;
  insert into public.projects (id, user_id, title) values (v_project, v_user, btrim(p_title));
  insert into public.source_videos (project_id, user_id, storage_path, original_filename, mime_type, size_bytes)
  values (v_project, v_user, v_path, p_filename, p_mime, p_size);
  return query select v_project, v_path;
end $$;

-- Starts processing once the whole file has really arrived in storage.
create function public.finalize_upload(p_project uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); s public.source_videos; v_stored bigint;
begin
  select * into s from public.source_videos where project_id = p_project and user_id = v_user for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if s.uploaded_at is not null then
    return;
  end if;
  select (metadata ->> 'size')::bigint into v_stored from storage.objects
  where bucket_id = 'sources' and name = s.storage_path;
  if v_stored is null or v_stored <> s.size_bytes then
    raise exception 'upload_incomplete' using errcode = 'P0001';
  end if;
  update public.source_videos set uploaded_at = now() where id = s.id;
  update public.projects set status = 'processing' where id = p_project;
  perform public.enqueue_job(p_project, v_user, 'probe', 'probe:' || p_project);
end $$;

-- Runs the failed analysis step again, charging again if that step was refunded.
create function public.retry_project(p_project uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); j public.processing_jobs; v_net integer; v_charges integer; v_cost integer;
begin
  perform 1 from public.projects where id = p_project and user_id = v_user and status = 'failed' for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  select * into j from public.processing_jobs
  where project_id = p_project and type <> 'render' and status = 'failed'
  order by created_at desc limit 1 for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if j.finished_at > now() - interval '10 seconds' then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  select coalesce(sum(amount), 0), count(*) filter (where kind = 'charge'),
         coalesce(-min(amount) filter (where kind = 'charge'), 0)
  into v_net, v_charges, v_cost
  from public.credit_transactions where job_id = j.id;
  if v_charges > 0 and v_net = 0 then
    perform public.apply_credits(v_user, 'charge', -v_cost, 'Video analysis (retry)', j.id,
      'charge:' || j.id || ':' || (v_charges + 1));
  end if;
  update public.processing_jobs
  set status = 'queued', attempts = 0, run_after = now(), stage = null, progress = null,
      error_code = null, error_message = null, started_at = null, finished_at = null
  where id = j.id;
  update public.projects set status = 'processing' where id = p_project;
end $$;

create function public.update_clip(
  p_clip uuid, p_start_ms integer, p_end_ms integer, p_title text, p_hook text,
  p_description text, p_hashtags text[], p_cues jsonb
) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid();
begin
  update public.clips
  set start_ms = p_start_ms, end_ms = p_end_ms, title = btrim(p_title), hook = p_hook,
      description = p_description, hashtags = p_hashtags
  where id = p_clip and user_id = v_user;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if pg_column_size(p_cues) > 200000 or pg_column_size(p_hashtags) > 4000 then
    raise exception 'too_large' using errcode = 'P0001';
  end if;
  insert into public.subtitles (clip_id, user_id, cues) values (p_clip, v_user, p_cues)
  on conflict (clip_id) do update set cues = excluded.cues;
end $$;

-- Charges one credit and queues a render of the clip exactly as it is saved now.
-- p_request_id comes from the browser, so a double click can't pay twice.
create function public.request_export(
  p_clip uuid, p_request_id uuid, p_layout text, p_crop_x numeric, p_caption_style text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); c public.clips; v_job uuid; v_export uuid; v_key text;
begin
  select * into c from public.clips where id = p_clip and user_id = v_user for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  v_key := 'render:' || p_clip || ':' || p_request_id;
  select e.id into v_export from public.exports e
  join public.processing_jobs j on j.id = e.job_id where j.idempotency_key = v_key;
  if v_export is not null then
    return v_export;
  end if;
  if p_layout not in ('crop', 'fit') or p_crop_x is null or p_crop_x not between 0 and 1
     or p_caption_style not in ('bold', 'clean', 'highlight', 'none') then
    raise exception 'invalid_settings' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.exports where clip_id = p_clip and status in ('queued', 'rendering')) then
    raise exception 'already_rendering' using errcode = 'P0001';
  end if;
  if (select count(*) from public.processing_jobs
      where user_id = v_user and type = 'render' and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  v_job := public.enqueue_job(c.project_id, v_user, 'render', v_key);
  perform public.apply_credits(v_user, 'charge', -1, 'Clip render', v_job, 'charge:' || v_job || ':1');
  insert into public.exports (clip_id, user_id, job_id, settings)
  values (p_clip, v_user, v_job, jsonb_build_object(
    'startMs', c.start_ms, 'endMs', c.end_ms, 'layout', p_layout, 'cropX', p_crop_x,
    'captionStyle', p_caption_style,
    'cues', coalesce((select cues from public.subtitles where clip_id = p_clip), '[]'::jsonb)))
  returning id into v_export;
  return v_export;
end $$;

-- Removes a project and everything under it. Credits already spent stay spent.
create function public.delete_project(p_project uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.projects where id = p_project and user_id = auth.uid();
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
end $$;

-- Grants -------------------------------------------------------------------------

revoke execute on all functions in schema public from public, anon, authenticated, service_role;
grant execute on function
  public.create_project(text, text, text, bigint),
  public.finalize_upload(uuid),
  public.retry_project(uuid),
  public.delete_project(uuid),
  public.update_clip(uuid, integer, integer, text, text, text, text[], jsonb),
  public.request_export(uuid, uuid, text, numeric, text)
to authenticated;
grant execute on function
  public.claim_job(text, public.job_type[], integer),
  public.heartbeat_job(uuid, text, text, integer, integer),
  public.fail_job(uuid, text, text, text, boolean),
  public.complete_probe(uuid, text, integer, integer, integer, numeric, text, text),
  public.complete_transcribe(uuid, text, text, text, text, jsonb),
  public.complete_suggest(uuid, text, text, jsonb),
  public.complete_render(uuid, text, text, text, integer, integer, integer, bigint)
to service_role;
