# Instructions for Claude Code --- ClipForge AI

You are working in the ClipForge AI repository. Read this file and the
project documents before making changes.

## Required first steps

1.  Inspect the entire existing repository structure.
2.  Read `PROJECT_BRIEF.md`, `ARCHITECTURE.md`, and `TASKS.md`.
3.  Read the existing `README.md`, package manifests, and configuration.
4.  Do not overwrite existing working code without understanding it.
5.  Create or update `PROJECT_STATUS.md` with the current state and next
    actions.

## Engineering rules

-   Build working software, not just mockups.
-   Use TypeScript and maintainable, reusable components.
-   Keep secrets server-side; never expose service-role keys or provider
    API keys.
-   Enforce user ownership server-side and with Supabase RLS.
-   Use private storage for source and generated videos.
-   Run FFmpeg in a separate worker, not in serverless request handlers.
-   Persist background job state and make processing retry-safe.
-   Validate AI-generated timestamps against actual source duration.
-   Never fabricate transcript content, progress, or completed exports.
-   Mock/demo mode must be visibly labeled and must not pretend to
    generate real media.
-   Add loading, empty, success, and error states.
-   Add tests for important business logic and security boundaries.
-   Update documentation and `TASKS.md` as work progresses.

## Working style

Work in small, verifiable increments. After each major feature: 1. Run
relevant tests and type checks. 2. Fix errors before moving on. 3.
Summarize files changed and functionality implemented. 4. List required
external credentials or manual setup. 5. Update `PROJECT_STATUS.md` and
`TASKS.md`.

Do not stop after the landing page. Prioritize the real end-to-end MVP:
Upload → Transcribe → Suggest moments → Render real MP4 → Download.
