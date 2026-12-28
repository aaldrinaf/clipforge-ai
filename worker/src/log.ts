type Fields = Record<string, unknown>;

function write(level: string, event: string, fields: Fields = {}) {
  console.log(JSON.stringify({ time: new Date().toISOString(), level, event, ...fields }));
}

/** One JSON object per line. Never pass transcript text, signed URLs or keys. */
export const log = {
  info: (event: string, fields?: Fields) => write("info", event, fields),
  warn: (event: string, fields?: Fields) => write("warn", event, fields),
  error: (event: string, fields?: Fields) => write("error", event, fields),
};
