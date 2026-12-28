import type { Db, Job } from "../database.ts";
import type { LanguageModelProvider } from "../providers/language-model.ts";
import type { TranscriptionProvider } from "../providers/transcription.ts";
import type { SourceCache } from "../sources.ts";

export interface Services {
  db: Db;
  sources: SourceCache;
  transcription: TranscriptionProvider;
  languageModel: LanguageModelProvider;
}

export interface JobContext extends Services {
  job: Job;
  workerId: string;
  /** Private temporary folder, deleted when the job ends. */
  dir: string;
  /** Aborts when the lease is lost or the worker shuts down. */
  signal: AbortSignal;
  /** Leave percent out when the step can't measure real progress. */
  report(stage: string, percent?: number): void;
}
