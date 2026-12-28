/** Messages for errors raised by the database functions. */
const MESSAGES: Record<string, string> = {
  not_authenticated: "Your session has ended. Log in again.",
  not_found: "This item no longer exists, or it isn't yours.",
  insufficient_credits: "You don't have enough credits for this.",
  rate_limited: "Too many requests. Wait a little and try again.",
  upload_incomplete: "The upload didn't finish. Please upload the file again.",
  already_rendering: "This clip is already rendering.",
  clip_out_of_range: "The clip ends after the video does.",
  invalid_settings: "These render settings aren't valid.",
  too_large: "There is too much text to save.",
};

export function errorCode(message: string | undefined): string | null {
  return message && message in MESSAGES ? message : null;
}

export function friendlyError(message: string | undefined): string {
  return MESSAGES[message ?? ""] ?? "Something went wrong. Please try again.";
}
