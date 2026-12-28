/** 83_400 -> "1:23.4" (or "1:23" without tenths). */
export function formatTime(ms: number, tenths = false): string {
  const t = tenths ? Math.round(ms / 100) : Math.floor(ms / 1000) * 10;
  const s = Math.floor(t / 10);
  const h = Math.floor(s / 3600);
  const m = Math.floor(s / 60) % 60;
  const base = `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(s % 60).padStart(2, "0")}`;
  return tenths ? `${base}.${t % 10}` : base;
}

/** Reads "1:23.4", "83.4" or "1:02:03". Null when it isn't a time. */
export function parseTime(text: string): number | null {
  const m = /^(?:(?:(\d+):)?(\d{1,2}):)?(\d+(?:\.\d{1,3})?)$/.exec(text.trim());
  if (!m) return null;
  const [, h, min, sec] = m;
  if (min !== undefined && Number(sec) >= 60) return null;
  return Math.round(((Number(h ?? 0) * 60 + Number(min ?? 0)) * 60 + Number(sec)) * 1000);
}

export function formatBytes(bytes: number): string {
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log2(Math.max(1, bytes)) / 10));
  const n = bytes / 1024 ** i;
  return `${i === 0 || n >= 100 ? Math.round(n) : n.toFixed(1)} ${units[i]}`;
}
