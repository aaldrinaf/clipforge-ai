# Project status

Last updated: 2026-12-28

## Working now

Sign up → upload → transcribe → suggested moments → edit → render a real MP4 → download. Tested in a browser against a local Supabase.

## Decisions

- **Transcription runs on the worker, not through an API.** OpenAI's only model with word timestamps, `whisper-1`, shuts down on 2027-02-26, and its replacement `gpt-transcribe` returns no timestamps. Parakeet v3 is free, private and gives a time for every word. It covers 25 European languages. **Albanian is not one of them.** Another service can be added behind `TranscriptionProvider`.
- **The language model picks transcript line numbers, never timestamps**, and must quote the lines it picked. Anything that doesn't match the transcript is dropped.
- **Without `OPENAI_API_KEY`, simple rules pick the clips**, and the app says so. There is no mock mode, because nothing is faked.
- **The browser can only read.** Every change goes through a database function that checks ownership.
- **Credits (assumed prices, change them in the last migration):** 60 on sign-up, 1 per started minute of video, 1 per render. A step that fails for good is refunded.

## Not done or not verified

- The OpenAI adapter is tested against a stand-in server only. It has not run with a real key.
- No hosted Supabase project, deployment or worker container yet.
- Plans, payments and webhooks (Phase 7).
- HDR phone video is not tone-mapped, so its colours can look washed out.
- An upload survives short network drops, but not closing the tab.

## Next

1. Add an OpenAI key and judge the suggestions on a real video.
2. Create the hosted Supabase project and deploy the web app and worker.
3. Add plans and payments.
