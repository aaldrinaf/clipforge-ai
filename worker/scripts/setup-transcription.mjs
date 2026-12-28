// Downloads the speech model (about 490 MB, CC-BY-4.0 by NVIDIA) into worker/models.
// Plain Node.js, so it works the same on Windows, macOS and Linux.
import { once } from "node:events";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rename, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { extract } from "tar";
import bunzip2 from "unbzip2-stream";

const name = "sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8";
const models = resolve(process.argv[2] ?? join(import.meta.dirname, "../models"));
const target = join(models, name);

if (existsSync(join(target, "encoder.int8.onnx"))) {
  console.log(`The speech model is already installed in ${target}`);
  process.exit(0);
}

await mkdir(models, { recursive: true });
// Unpack next to the final place and move it in one step, so a stopped download never looks installed.
const partial = await mkdtemp(join(models, "download-"));
const stop = new AbortController();

/** Windows virus scanners can hold new files open for a moment, so the move gets a few tries. */
async function moveIntoPlace() {
  for (let attempt = 1; ; attempt++) {
    try {
      return await rename(join(partial, name), target);
    } catch (error) {
      if (attempt === 10 || !["EPERM", "EACCES", "EBUSY"].includes(error.code)) throw error;
      await sleep(attempt * 500);
    }
  }
}

try {
  const response = await fetch(`https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/${name}.tar.bz2`, {
    signal: stop.signal,
  });
  if (!response.ok || !response.body) throw new Error(`The download failed with status ${response.status}`);
  const total = Number(response.headers.get("content-length"));
  let received = 0;
  let shown = -1;
  const progress = new Transform({
    transform(chunk, _, done) {
      received += chunk.length;
      const percent = total ? Math.floor((received / total) * 100) : 0;
      if (percent >= shown + 5) console.log(`Downloading and unpacking: ${(shown = percent)}%`);
      done(null, chunk);
    },
  });
  // The bzip2 decoder is an old-style stream that pipeline() can't end cleanly, so it is fed by hand.
  const decoder = bunzip2();
  const archive = new Readable().wrap(decoder);
  await Promise.all([
    pipeline(Readable.fromWeb(response.body), progress, async (chunks) => {
      for await (const chunk of chunks) if (!decoder.write(chunk)) await once(decoder, "drain");
      decoder.end();
    }),
    extract({ input: archive, cwd: partial }),
  ]);
  await moveIntoPlace();
  console.log(`Done. Installed in ${target}`);
} catch (error) {
  console.error(`The speech model wasn't installed. The download may have been interrupted, so run the same command again. (${error.message})`);
  process.exitCode = 1;
  stop.abort();
} finally {
  await rm(partial, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
}
