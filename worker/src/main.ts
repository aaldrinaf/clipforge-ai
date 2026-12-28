import { randomUUID } from "node:crypto";
import { hostname } from "node:os";
import { join } from "node:path";
import { loadConfig } from "./config.ts";
import { log } from "./log.ts";
import { createServices } from "./services.ts";
import { Worker } from "./worker.ts";

const config = loadConfig();
const services = createServices(config);
const stop = new AbortController();
for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => stop.abort());

log.info("worker_ready", {
  concurrency: config.WORKER_CONCURRENCY,
  transcription: services.transcription.model,
  suggestions: services.languageModel.id,
});
if (!services.transcription.isInstalled()) {
  log.warn("transcription_model_missing", { hint: "Run: npm run setup:transcription" });
}
if (services.languageModel.id === "rules") {
  log.warn("no_language_model", { hint: "Set OPENAI_API_KEY for AI suggestions. Clips are picked by simple rules until then." });
}

await Promise.all(
  Array.from({ length: config.WORKER_CONCURRENCY }, () =>
    new Worker(services, {
      id: `${hostname()}-${randomUUID()}`,
      dir: join(config.WORKER_DIR, "jobs"),
      leaseSeconds: config.WORKER_LEASE_SECONDS,
      pollMs: config.WORKER_POLL_MS,
    }).run(stop.signal),
  ),
);
log.info("worker_stopped");
