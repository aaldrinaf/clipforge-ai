import { existsSync } from "node:fs";
import { open } from "node:fs/promises";
import { join } from "node:path";
import type { Word } from "@clipforge/shared";
import sherpa from "sherpa-onnx-node";
import { JobError } from "../errors.ts";
import type { TranscriptionInput, TranscriptionProvider } from "./transcription.ts";
import { tokensToWords, wordsToSegments } from "./words.ts";

const RATE = 16_000;
const MAX_CHUNK = 30 * RATE;
const SEARCH = 10 * RATE;
const FRAME = RATE / 10;

/** Finds the quietest 100 ms in the last 10 s of a full chunk, so cuts don't land inside a word. */
export function quietestCut(samples: Float32Array): number {
  let best = samples.length;
  let bestEnergy = Infinity;
  for (let at = samples.length - SEARCH; at + FRAME <= samples.length; at += FRAME / 2) {
    let energy = 0;
    for (let i = at; i < at + FRAME; i++) energy += samples[i]! ** 2;
    if (energy < bestEnergy) {
      bestEnergy = energy;
      best = at + FRAME / 2;
    }
  }
  return best;
}

type Recognizer = Awaited<ReturnType<typeof sherpa.OfflineRecognizer.createAsync>>;

/**
 * NVIDIA Parakeet TDT 0.6B v3, run on this machine through sherpa-onnx.
 * No API key, nothing leaves the server, and it returns a time for every word.
 */
export class ParakeetProvider implements TranscriptionProvider {
  readonly name = "local";
  readonly model = "parakeet-tdt-0.6b-v3";
  readonly #dir: string;
  readonly #threads: number;
  #recognizer: Promise<Recognizer> | undefined;

  constructor(dir: string, threads: number) {
    this.#dir = dir;
    this.#threads = threads;
  }

  isInstalled(): boolean {
    return existsSync(join(this.#dir, "encoder.int8.onnx"));
  }

  async #load(): Promise<Recognizer> {
    if (!this.isInstalled()) {
      throw new JobError("transcription_not_configured", "Transcription isn't set up on the server yet.");
    }
    const file = (name: string) => join(this.#dir, name);
    return sherpa.OfflineRecognizer.createAsync({
      featConfig: { sampleRate: RATE, featureDim: 80 },
      modelConfig: {
        transducer: {
          encoder: file("encoder.int8.onnx"),
          decoder: file("decoder.int8.onnx"),
          joiner: file("joiner.int8.onnx"),
        },
        tokens: file("tokens.txt"),
        numThreads: this.#threads,
        provider: "cpu",
        modelType: "nemo_transducer",
      },
    });
  }

  async transcribe({ pcmPath, signal, onProgress }: TranscriptionInput) {
    this.#recognizer ??= this.#load().catch((e) => {
      this.#recognizer = undefined;
      throw e;
    });
    const recognizer = await this.#recognizer;
    const file = await open(pcmPath);
    try {
      const total = Math.floor((await file.stat()).size / 2);
      const words: Word[] = [];
      for (let at = 0; at < total; ) {
        signal.throwIfAborted();
        const wanted = Math.min(MAX_CHUNK, total - at);
        const buffer = Buffer.alloc(wanted * 2);
        await file.read(buffer, 0, buffer.length, at * 2);
        let samples = new Float32Array(wanted);
        for (let i = 0; i < wanted; i++) samples[i] = buffer.readInt16LE(i * 2) / 32768;
        if (at + wanted < total) samples = samples.slice(0, quietestCut(samples));

        const stream = recognizer.createStream();
        stream.acceptWaveform({ samples, sampleRate: RATE });
        const result = await recognizer.decodeAsync(stream);
        words.push(...tokensToWords(result.tokens, result.timestamps, result.durations ?? [], Math.round((at / RATE) * 1000)));
        at += samples.length;
        onProgress(Math.floor((at / total) * 100));
      }
      // The model detects language internally but doesn't report which one it heard.
      return { language: null, segments: wordsToSegments(words, Math.floor((total / RATE) * 1000)) };
    } finally {
      await file.close();
    }
  }
}
