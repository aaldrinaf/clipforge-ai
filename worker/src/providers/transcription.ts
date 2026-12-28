import type { Segment } from "@clipforge/shared";

export interface TranscriptionInput {
  /** 16 kHz mono signed 16-bit little-endian PCM. */
  pcmPath: string;
  signal: AbortSignal;
  onProgress: (percent: number) => void;
}

export interface TranscriptionProvider {
  readonly name: string;
  readonly model: string;
  /** Segments must be in order, with times measured from the start of the audio. */
  transcribe(input: TranscriptionInput): Promise<{ language: string | null; segments: Segment[] }>;
}
