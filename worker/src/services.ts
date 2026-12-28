import { join } from "node:path";
import type { Config } from "./config.ts";
import { connect } from "./database.ts";
import type { Services } from "./jobs/context.ts";
import { RulesProvider } from "./providers/language-model.ts";
import { OpenAIProvider } from "./providers/openai.ts";
import { ParakeetProvider } from "./providers/parakeet.ts";
import { SourceCache } from "./sources.ts";

export function createServices(config: Config): Services & { transcription: ParakeetProvider } {
  const db = connect(config);
  return {
    db,
    sources: new SourceCache(db, join(config.WORKER_DIR, "sources"), config.SOURCE_CACHE_GB * 1024 ** 3),
    transcription: new ParakeetProvider(config.TRANSCRIPTION_MODEL_DIR, config.TRANSCRIPTION_THREADS),
    languageModel: config.OPENAI_API_KEY
      ? new OpenAIProvider({ apiKey: config.OPENAI_API_KEY, model: config.OPENAI_MODEL, baseURL: config.OPENAI_BASE_URL })
      : new RulesProvider(),
  };
}
