# ClipForge AI

Turns long videos into vertical clips: upload, transcribe, pick moments, render a real 1080×1920 MP4, download.

## Run it on your computer

You need Node.js 22 or newer, Docker, and FFmpeg (with FFprobe) on your PATH.
On Windows, install FFmpeg with `winget install Gyan.FFmpeg`. If PowerShell blocks `npm`, type `npm.cmd` instead.

```bash
npm install
npm run setup:transcription     # downloads the speech model once, about 490 MB
npm run db:start                # starts Supabase in Docker and creates the tables
npx supabase status -o env      # prints the keys for the next step

cp web/.env.example web/.env.local      # fill in ANON_KEY
cp worker/.env.example worker/.env      # fill in SERVICE_ROLE_KEY

npm run dev                     # terminal 1: http://localhost:3000
npm run worker                  # terminal 2: processes videos
```

Uploads wait in the queue until the worker is running. Local emails, such as password resets, appear at http://127.0.0.1:54324.

## What is where

| Folder | What it does |
| --- | --- |
| `web/` | Next.js app. Only ever acts as the signed-in user, so it never holds the service-role key. |
| `worker/` | Claims jobs from the database, runs FFmpeg, speech recognition and clip suggestions. |
| `shared/` | Logic both sides need: clip checks, captions, limits, database types. |
| `supabase/` | Database tables, access rules, storage buckets, job queue and credit functions. |
| `tests/` | Security, full pipeline and browser tests. |

## Tests

```bash
npm run typecheck && npm run lint
npm test             # needs the local Supabase, FFmpeg and the speech model; stop the worker first
npm run test:e2e     # needs Google Chrome; stop the dev server and the worker first
```

The tests only run against a local Supabase and **delete the projects in it**.

After changing a migration, run `npm run db:reset` (this wipes local data) and `npm run db:types`.

## Using a hosted Supabase project

1. `npx supabase link`, then `npx supabase db push`.
2. In Authentication, set the site URL and add `https://your-domain/**` to the redirect URLs.
3. In Storage settings, raise the global file size limit. It caps uploads even though the bucket allows 2 GB, and Free projects can't go above 50 MB.
4. In Authentication, add your own SMTP service before inviting anyone. Supabase's built-in email only reaches members of your Supabase organization, about 2 messages an hour.
5. Deploy the two services below. The worker needs a machine that stays on, not a serverless function.

## Putting it online

Each service has its own Dockerfile, built from the repository root. They run on any host that takes Dockerfiles, such as Railway:

| Service | Dockerfile | Variables | Needs |
| --- | --- | --- | --- |
| Website | `web/Dockerfile` | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (both also while building), `SITE_URL` | 512 MB of memory and a public address |
| Worker | `worker/Dockerfile` | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, optional `OPENAI_API_KEY` | At least 2 GB of memory, no public address |

On Railway, make two services from the same repository and set `RAILWAY_DOCKERFILE_PATH` to the Dockerfile in each one.
Never give the website the service-role key.

## Credits and licenses

- Speech recognition: NVIDIA Parakeet TDT 0.6B v3, CC-BY-4.0, run through sherpa-onnx (Apache 2.0). Keep this attribution if you publish the app.
- Caption fonts: Anton and Poppins, SIL Open Font License (texts in `worker/assets/fonts`).
