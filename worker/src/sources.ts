import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, readdir, rename, stat, unlink, utimes } from "node:fs/promises";
import { extname, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream } from "node:stream/web";
import type { Db } from "./database.ts";
import { JobError } from "./errors.ts";

export interface Source {
  storage_path: string;
  size_bytes: number;
}

/** Keeps recently used source videos on disk, so each step and render doesn't download them again. */
export class SourceCache {
  readonly #db: Db;
  readonly #dir: string;
  readonly #maxBytes: number;
  readonly #inUse = new Map<string, number>();

  constructor(db: Db, dir: string, maxBytes: number) {
    this.#db = db;
    this.#dir = dir;
    this.#maxBytes = maxBytes;
  }

  /** Runs fn with a local copy of the source. The file can't be evicted meanwhile. */
  async use<T>(source: Source, signal: AbortSignal, fn: (path: string) => Promise<T>): Promise<T> {
    const name = createHash("sha256").update(source.storage_path).digest("hex") + extname(source.storage_path);
    this.#inUse.set(name, (this.#inUse.get(name) ?? 0) + 1);
    try {
      const path = join(this.#dir, name);
      const size = await stat(path).then((s) => s.size, () => -1);
      if (size === source.size_bytes) await utimes(path, new Date(), new Date());
      else await this.#download(source, path, signal);
      return await fn(path);
    } finally {
      const users = this.#inUse.get(name)! - 1;
      if (users) this.#inUse.set(name, users);
      else this.#inUse.delete(name);
      await this.#evict();
    }
  }

  async #download(source: Source, path: string, signal: AbortSignal) {
    await mkdir(this.#dir, { recursive: true });
    const { data, error } = await this.#db.storage.from("sources").createSignedUrl(source.storage_path, 3600);
    if (error) throw new JobError("source_missing", "The uploaded video can't be found.", { retryable: true, cause: error });
    const response = await fetch(data.signedUrl, { signal });
    if (!response.ok || !response.body) {
      throw new JobError("source_unavailable", "The uploaded video can't be read right now.", {
        retryable: true,
        cause: new Error(`storage returned ${response.status}`),
      });
    }
    const partial = `${path}.${process.pid}.${Math.random().toString(36).slice(2)}.part`;
    try {
      await pipeline(Readable.fromWeb(response.body as ReadableStream), createWriteStream(partial), { signal });
      if ((await stat(partial)).size !== source.size_bytes) {
        throw new JobError("source_incomplete", "The uploaded video is incomplete.", { retryable: true });
      }
      await rename(partial, path);
    } catch (e) {
      await unlink(partial).catch(() => {});
      throw e;
    }
  }

  /** Deletes the least recently used videos until the cache fits its limit. */
  async #evict() {
    const files = await Promise.all(
      (await readdir(this.#dir).catch(() => []))
        .filter((n) => !n.endsWith(".part"))
        .map(async (name) => {
          const s = await stat(join(this.#dir, name)).catch(() => null);
          return { name, size: s?.size ?? 0, used: s?.mtimeMs ?? 0 };
        }),
    );
    let total = files.reduce((n, f) => n + f.size, 0);
    for (const f of files.sort((a, b) => a.used - b.used)) {
      if (total <= this.#maxBytes) break;
      if (this.#inUse.has(f.name)) continue;
      await unlink(join(this.#dir, f.name)).catch(() => {});
      total -= f.size;
    }
  }
}
