import { suggestByRules, type Segment } from "@clipforge/shared";

export interface LanguageModelProvider {
  /** Stored with each clip so the app can say who picked it. */
  readonly id: string;
  /** Returns untrusted output. Callers must pass it through validateSuggestions(). */
  suggestClips(segments: Segment[], signal: AbortSignal): Promise<unknown>;
}

/** Used when no language model key is set. The app labels these clips as picked without AI. */
export class RulesProvider implements LanguageModelProvider {
  readonly id = "rules";
  async suggestClips(segments: Segment[]) {
    return { clips: suggestByRules(segments) };
  }
}
