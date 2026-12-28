/** The parts of sherpa-onnx-node this worker uses. The package ships no declarations. */
declare module "sherpa-onnx-node" {
  export interface OfflineStream {
    acceptWaveform(wave: { samples: Float32Array; sampleRate: number }): void;
  }
  export interface OfflineRecognizerResult {
    text: string;
    tokens: string[];
    timestamps: number[];
    durations?: number[];
  }
  export class OfflineRecognizer {
    static createAsync(config: object): Promise<OfflineRecognizer>;
    createStream(): OfflineStream;
    decodeAsync(stream: OfflineStream): Promise<OfflineRecognizerResult>;
  }
  const sherpa: { OfflineRecognizer: typeof OfflineRecognizer };
  export default sherpa;
}
