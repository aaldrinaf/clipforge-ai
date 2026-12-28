# ClipForge AI --- Build Checklist

## Phase 0 --- Repository and planning

-   [x] Inspect existing repository before modifying it
-   [x] Confirm package manager and existing conventions
-   [x] Create/update README.md
-   [x] Create/update PROJECT_STATUS.md
-   [x] Confirm architecture and environment variables

## Phase 1 --- Foundation

-   [x] Set up Next.js App Router and TypeScript
-   [x] Set up Tailwind and shadcn/ui
-   [x] Establish design tokens and reusable components
-   [x] Build responsive landing page
-   [x] Configure Supabase client/server utilities
-   [x] Implement authentication and protected routes
-   [x] Create initial database migrations and RLS policies
-   [x] Build dashboard using real database state

## Phase 2 --- Upload and worker foundation

-   [x] Create private storage buckets and policies
-   [x] Implement upload validation and progress
-   [x] Persist project and source-video records
-   [x] Set up separate worker service
-   [x] Integrate FFprobe metadata extraction
-   [x] Implement durable processing jobs and status updates
-   [x] Add retry and idempotency behavior

## Phase 3 --- Transcription and AI analysis

-   [x] Implement transcription provider interface
-   [x] Integrate selected transcription provider
-   [x] Persist timestamped transcript segments
-   [x] Implement LLM provider interface
-   [x] Generate clip suggestions grounded in transcript
-   [x] Validate clip timestamps against source duration
-   [x] Add tests for malformed or unsupported AI responses

## Phase 4 --- Real clip generation

-   [x] Implement FFmpeg clip extraction
-   [x] Render vertical 9:16 output
-   [x] Add reliable center-crop fallback
-   [x] Preserve and normalize audio as appropriate
-   [x] Store generated MP4 privately
-   [x] Verify output before marking complete

## Phase 5 --- Captions and metadata

-   [x] Generate subtitles from timestamped transcript
-   [x] Support subtitle editing
-   [x] Add caption style presets
-   [x] Render captions with FFmpeg
-   [x] Generate titles, hooks, descriptions, and hashtags
-   [ ] Ensure generated copy reflects actual clip content (prompt and quote check are in place, needs a run with a real key)

## Phase 6 --- Editor and export

-   [x] Build clip preview/editor
-   [x] Edit start/end timestamps
-   [x] Preview subtitle and crop settings
-   [x] Implement export jobs and progress
-   [x] Support individual downloads
-   [x] Add retry and error states

## Phase 7 --- Credits and billing readiness

-   [x] Implement server-side credit ledger
-   [x] Make deductions atomic and idempotent
-   [x] Define failure/refund rules
-   [ ] Add configurable plans and entitlements
-   [ ] Add payment integration only after core MVP works
-   [ ] Verify payment webhooks before granting entitlements

## Phase 8 --- Quality and launch readiness

-   [x] Add unit and integration tests
-   [x] Test user data isolation and RLS
-   [x] Test upload and processing failure paths
-   [ ] Add rate limits and operational logging (project and render limits and worker logs done, login limits come from Supabase)
-   [ ] Review accessibility and responsive behavior (basics done, no full review)
-   [ ] Document deployment for web app and worker (Supabase steps in README, hosting not chosen)
-   [x] Remove demo-only shortcuts from production paths
-   [ ] Complete security review (isolation and storage tests pass, no full review)

## Definition of done for MVP

-   [x] A user can sign up and securely log in
-   [x] A user can upload a real supported video
-   [x] The system creates a real timestamped transcript
-   [ ] AI proposes valid moments based on that transcript (works with rules, needs an OpenAI key for AI)
-   [x] A user can generate a real vertical MP4 clip
-   [x] A user can download the output
-   [x] Job status and errors are truthful and persisted
-   [x] Another user cannot access the first user's data
