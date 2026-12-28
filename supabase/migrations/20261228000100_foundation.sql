-- ClipForge AI: core tables and row level security.
--
-- Access model: signed-in users may only SELECT their own rows. Every write goes
-- through a SECURITY DEFINER function that checks ownership (user actions) or a
-- service_role-only function (worker), so a browser can never set a job status,
-- a credit amount or another user's id.

create type public.project_status as enum ('awaiting_upload', 'processing', 'ready', 'failed');
create type public.job_type as enum ('probe', 'transcribe', 'suggest', 'render');
create type public.job_status as enum ('queued', 'running', 'succeeded', 'failed');
create type public.export_status as enum ('queued', 'rendering', 'completed', 'failed');
create type public.credit_kind as enum ('grant', 'charge', 'refund');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  status public.project_status not null default 'awaiting_upload',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Lets child tables prove that their user_id matches the project's owner.
  unique (id, user_id)
);
create index projects_user_created_idx on public.projects (user_id, created_at desc);

create table public.source_videos (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null unique,
  user_id uuid not null,
  storage_path text not null unique,
  original_filename text not null check (char_length(original_filename) between 1 and 255),
  mime_type text not null check (mime_type in ('video/mp4', 'video/quicktime', 'video/webm', 'video/x-matroska')),
  size_bytes bigint not null check (size_bytes between 1 and 2147483648),
  uploaded_at timestamptz,
  -- Everything below is measured by FFprobe in the worker, never sent by a client.
  duration_ms integer check (duration_ms > 0),
  width integer check (width > 0),
  height integer check (height > 0),
  fps numeric(7, 3) check (fps > 0),
  video_codec text,
  audio_codec text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Matches the foreign key, so the API treats this as one-to-one.
  unique (project_id, user_id),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete cascade
);
create index source_videos_user_idx on public.source_videos (user_id);

create table public.transcripts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null unique,
  user_id uuid not null,
  provider text not null,
  model text not null,
  language text,
  full_text text not null,
  created_at timestamptz not null default now(),
  -- Matches the foreign key, so the API treats this as one-to-one.
  unique (project_id, user_id),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete cascade,
  unique (id, user_id)
);
create index transcripts_user_idx on public.transcripts (user_id);

create table public.transcript_segments (
  id uuid primary key default gen_random_uuid(),
  transcript_id uuid not null,
  user_id uuid not null,
  idx integer not null check (idx >= 0),
  start_ms integer not null check (start_ms >= 0),
  end_ms integer not null,
  text text not null,
  -- [{ "text": "Hello", "startMs": 0, "endMs": 320 }, ...]
  words jsonb not null default '[]'::jsonb check (jsonb_typeof(words) = 'array'),
  check (end_ms > start_ms),
  unique (transcript_id, idx),
  foreign key (transcript_id, user_id) references public.transcripts (id, user_id) on delete cascade
);
create index transcript_segments_user_idx on public.transcript_segments (user_id);

create table public.clips (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  user_id uuid not null,
  idx integer not null check (idx >= 0),
  -- Who proposed the clip, e.g. "openai:gpt-6-luna" or "rules".
  suggested_by text not null,
  start_ms integer not null check (start_ms >= 0),
  end_ms integer not null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  hook text not null default '' check (char_length(hook) <= 200),
  description text not null default '' check (char_length(description) <= 2000),
  hashtags text[] not null default '{}' check (cardinality(hashtags) <= 15),
  rationale text not null default '' check (char_length(rationale) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_ms - start_ms between 3000 and 180000),
  unique (project_id, idx),
  unique (id, user_id),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete cascade
);
create index clips_user_idx on public.clips (user_id);

create table public.subtitles (
  id uuid primary key default gen_random_uuid(),
  clip_id uuid not null unique,
  user_id uuid not null,
  -- Cue times are absolute positions in the source video, in milliseconds.
  cues jsonb not null check (jsonb_typeof(cues) = 'array'),
  updated_at timestamptz not null default now(),
  -- Matches the foreign key, so the API treats this as one-to-one.
  unique (clip_id, user_id),
  foreign key (clip_id, user_id) references public.clips (id, user_id) on delete cascade
);
create index subtitles_user_idx on public.subtitles (user_id);

create table public.processing_jobs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  user_id uuid not null,
  type public.job_type not null,
  status public.job_status not null default 'queued',
  -- One row per unit of work: enqueueing the same key twice is a no-op.
  idempotency_key text not null unique,
  stage text,
  -- Null means "running, but this step can't report a real percentage".
  progress smallint check (progress between 0 and 100),
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 3 check (max_attempts between 1 and 10),
  run_after timestamptz not null default now(),
  locked_by text,
  lease_expires_at timestamptz,
  error_code text,
  error_message text,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  updated_at timestamptz not null default now(),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete cascade
);
create index processing_jobs_claim_idx on public.processing_jobs (run_after) where status = 'queued';
create index processing_jobs_lease_idx on public.processing_jobs (lease_expires_at) where status = 'running';
create index processing_jobs_project_idx on public.processing_jobs (project_id, created_at);
create index processing_jobs_user_idx on public.processing_jobs (user_id, created_at);

create table public.exports (
  id uuid primary key default gen_random_uuid(),
  clip_id uuid not null,
  user_id uuid not null,
  job_id uuid not null unique references public.processing_jobs (id) on delete cascade,
  status public.export_status not null default 'queued',
  -- Snapshot of what was asked for, so later edits don't change a queued render.
  settings jsonb not null,
  storage_path text unique,
  subtitle_path text,
  width integer,
  height integer,
  duration_ms integer,
  size_bytes bigint,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  check (status <> 'completed' or (storage_path is not null and size_bytes > 0 and duration_ms > 0)),
  foreign key (clip_id, user_id) references public.clips (id, user_id) on delete cascade
);
create index exports_clip_idx on public.exports (clip_id, created_at desc);
create index exports_user_idx on public.exports (user_id);
create unique index exports_one_active_per_clip on public.exports (clip_id) where status in ('queued', 'rendering');

create table public.credit_balances (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);

create table public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind public.credit_kind not null,
  amount integer not null,
  reason text not null,
  -- No foreign key: the ledger outlives deleted projects.
  job_id uuid,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  check ((kind = 'charge' and amount < 0) or (kind in ('grant', 'refund') and amount > 0))
);
create index credit_transactions_user_idx on public.credit_transactions (user_id, created_at desc);

-- Written only once payment webhooks are verified (Phase 7). Unused until then.
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  provider text,
  provider_customer_id text unique,
  provider_subscription_id text unique,
  plan text not null default 'free',
  status text not null default 'inactive',
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles', 'projects', 'source_videos', 'clips', 'subtitles',
                           'processing_jobs', 'credit_balances', 'subscriptions'] loop
    execute format('create trigger touch_updated_at before update on public.%I
                    for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- A clip can never point outside the measured length of its source video,
-- whichever code path writes it.
create function public.check_clip_in_source() returns trigger
language plpgsql set search_path = '' as $$
declare v_duration integer;
begin
  select duration_ms into v_duration from public.source_videos where project_id = new.project_id;
  if v_duration is null then
    raise exception 'source_not_measured' using errcode = 'P0001';
  end if;
  if new.end_ms > v_duration then
    raise exception 'clip_out_of_range' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger check_clip_in_source before insert or update of start_ms, end_ms on public.clips
  for each row execute function public.check_clip_in_source();

-- Row level security ---------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['profiles', 'projects', 'source_videos', 'transcripts', 'transcript_segments',
                           'clips', 'subtitles', 'processing_jobs', 'exports', 'credit_balances',
                           'credit_transactions', 'subscriptions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "Owner can read" on public.%I for select to authenticated
                    using ((select auth.uid()) = %I)', t, case when t = 'profiles' then 'id' else 'user_id' end);
  end loop;
end $$;

-- The ledger is append-only, even for the server.
revoke update, delete, truncate on public.credit_transactions from service_role;

-- New functions are private unless a migration grants them.
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
