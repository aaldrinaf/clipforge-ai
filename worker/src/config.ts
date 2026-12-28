import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const optional = z.string().optional().transform((v) => v?.trim() || undefined);

const schema = z.object({
  SUPABASE_URL: z.url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  OPENAI_API_KEY: optional,
  OPENAI_MODEL: optional.transform((v) => v ?? "gpt-6.1-terra"),
  OPENAI_BASE_URL: optional,
  TRANSCRIPTION_MODEL_DIR: optional.transform(
    (v) => v ?? fileURLToPath(new URL("../models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8", import.meta.url)),
  ),
  TRANSCRIPTION_THREADS: z.coerce.number().int().min(1).max(64).default(4),
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(16).default(1),
  WORKER_POLL_MS: z.coerce.number().int().min(100).default(2000),
  WORKER_LEASE_SECONDS: z.coerce.number().int().min(5).default(60),
  WORKER_DIR: optional.transform((v) => v ?? join(tmpdir(), "clipforge-worker")),
  SOURCE_CACHE_GB: z.coerce.number().min(0).default(20),
});
export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const names = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Worker configuration is incomplete. ${names}. See worker/.env.example`);
  }
  return parsed.data;
}
