import { defineConfig } from "vitest/config";

// These tests share one job queue in the local Supabase, so files run one at a time.
export default defineConfig({ test: { include: ["*.test.ts"], fileParallelism: false, testTimeout: 60_000, hookTimeout: 60_000 } });
