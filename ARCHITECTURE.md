# ClipForge AI --- Architecture Notes

## High-level architecture

### Web application

-   Next.js App Router + TypeScript
-   Tailwind CSS + shadcn/ui
-   Supabase Auth for identity
-   Server-side routes/actions for authorization and orchestration
-   Supabase PostgreSQL for application data
-   Supabase Storage with private buckets for source and rendered media

### Processing worker

Video processing must not run inside ordinary serverless request
handlers.

Use a separate worker service/container with: - FFmpeg - FFprobe -
Access to authorized source media - Access to private output storage - A
durable job queue or database-backed job claiming mechanism

The web app creates jobs and displays persisted status. The worker
claims jobs, processes them, and updates status.

## Suggested processing pipeline

1.  Validate upload metadata and ownership.
2.  Probe media with FFprobe.
3.  Extract audio using FFmpeg.
4.  Transcribe audio with a provider adapter.
5.  Store transcript segments and timestamps.
6.  Ask an LLM to propose clip ranges based on transcript segments.
7.  Validate every proposed timestamp against source duration.
8.  Render selected ranges with FFmpeg.
9.  Generate subtitles from timestamped transcript segments.
10. Upload rendered MP4 and subtitle assets to private storage.
11. Mark job/export complete only after verifying stored output.

## Provider abstraction

Create interfaces so vendors can be changed without rewriting product
logic: - `TranscriptionProvider` - `LanguageModelProvider` -
`StorageProvider` where useful - `JobQueue` or job repository
abstraction

Keep provider-specific code isolated under a services/providers area.

## Data model --- initial entities

-   `profiles`: user profile and role
-   `projects`: user-owned video projects
-   `source_videos`: source file metadata and storage path
-   `processing_jobs`: durable job state, progress, attempts, error
    details
-   `transcripts`: transcript metadata and full text
-   `transcript_segments`: timestamped words/segments
-   `clips`: suggested and rendered clip ranges
-   `subtitles`: subtitle tracks and style settings
-   `exports`: rendered output metadata and storage path
-   `credit_balances`: current balance or a safely derived balance
-   `credit_transactions`: immutable ledger of grants, deductions, and
    refunds
-   `subscriptions`: provider customer/subscription identifiers and
    entitlement state

Use UUIDs, foreign keys, timestamps, indexes, and Row Level Security.
Add constraints where appropriate.

## Security requirements

-   Never expose service-role keys or API secrets to the browser.
-   Use private storage buckets and short-lived signed URLs.
-   Enforce ownership on every server-side read/write.
-   Enable and test Supabase RLS.
-   Validate file type, size, duration, and upload ownership.
-   Treat uploaded media and transcripts as untrusted input.
-   Rate-limit expensive operations.
-   Do not trust client-supplied credit costs or job statuses.
-   Verify payment webhooks before granting paid entitlements.

## Job reliability

-   Persist job status and progress.
-   Use idempotency keys or unique job constraints to prevent duplicate
    work.
-   Make retries safe.
-   Record structured errors without leaking secrets.
-   Refund credits only through a defined, auditable policy.
-   Do not mark jobs completed until the output exists and is verified.

## Environment variables

Create `.env.example` with placeholder values only. Typical variables
may include: - `NEXT_PUBLIC_SUPABASE_URL` -
`NEXT_PUBLIC_SUPABASE_ANON_KEY` - `SUPABASE_SERVICE_ROLE_KEY`
(server/worker only) - `OPENAI_API_KEY` (server/worker only) -
Transcription provider credentials - Worker/queue configuration -
Payment provider secrets when billing is implemented

Do not commit `.env.local`, real credentials, uploaded videos, or
generated private media.

## Local development

Provide a clear local setup for the web app and worker. Document
prerequisites for FFmpeg/FFprobe. If external credentials are absent,
offer a clearly labeled demo mode for UI development, but never
represent mock outputs as real generated clips.
