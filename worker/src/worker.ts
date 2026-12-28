import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { must, type Job, type JobType } from "./database.ts";
import { JobError, LeaseLostError } from "./errors.ts";
import type { JobContext, Services } from "./jobs/context.ts";
import { probeJob } from "./jobs/probe.ts";
import { renderJob } from "./jobs/render.ts";
import { suggestJob } from "./jobs/suggest.ts";
import { transcribeJob } from "./jobs/transcribe.ts";
import { log } from "./log.ts";

const HANDLERS: Record<JobType, (context: JobContext) => Promise<void>> = {
  probe: probeJob,
  transcribe: transcribeJob,
  suggest: suggestJob,
  render: renderJob,
};

export interface WorkerOptions {
  id: string;
  dir: string;
  leaseSeconds: number;
  pollMs: number;
}

export class Worker {
  readonly #services: Services;
  readonly #options: WorkerOptions;

  constructor(services: Services, options: WorkerOptions) {
    this.#services = services;
    this.#options = options;
  }

  /** Claims jobs until the signal aborts. */
  async run(stop: AbortSignal): Promise<void> {
    while (!stop.aborted) {
      let worked = false;
      try {
        worked = await this.runOne(stop);
      } catch (e) {
        log.error("queue_unavailable", { message: (e as Error).message });
      }
      if (!worked) await sleep(this.#options.pollMs, undefined, { signal: stop }).catch(() => {});
    }
  }

  /** Runs at most one job. Returns false when the queue is empty. */
  async runOne(stop: AbortSignal = new AbortController().signal): Promise<boolean> {
    const { id, leaseSeconds } = this.#options;
    const [job] = must(
      await this.#services.db.rpc("claim_job", {
        p_worker: id, p_types: Object.keys(HANDLERS) as JobType[], p_lease_seconds: leaseSeconds,
      }),
    );
    if (!job) return false;
    await this.#execute(job, stop);
    return true;
  }

  async #execute(job: Job, stop: AbortSignal) {
    const { db } = this.#services;
    const { id: workerId, leaseSeconds } = this.#options;
    const lost = new AbortController();
    const signal = AbortSignal.any([stop, lost.signal]);
    const started = Date.now();
    log.info("job_started", { job: job.id, type: job.type, attempt: job.attempts });

    let stage = "Starting";
    let percent: number | undefined;
    let lastSent = 0;
    let deadline = Date.now() + leaseSeconds * 1000;
    let finished = false;
    const beat = async () => {
      lastSent = Date.now();
      const { data, error } = await db.rpc("heartbeat_job", {
        // The generated types don't know that this argument accepts null.
        p_job: job.id, p_worker: workerId, p_stage: stage, p_progress: (percent ?? null) as number,
        p_lease_seconds: leaseSeconds,
      });
      if (finished) return;
      if (data === true) deadline = Date.now() + leaseSeconds * 1000;
      // A network error isn't proof that the lease is gone, until it would have run out.
      else if (!error || Date.now() > deadline) lost.abort(new LeaseLostError());
    };
    const timer = setInterval(() => void beat(), (leaseSeconds * 1000) / 3);
    const report = (nextStage: string, nextPercent?: number) => {
      const newStage = nextStage !== stage;
      stage = nextStage;
      percent = nextPercent;
      if (newStage || Date.now() - lastSent > 1500) void beat();
    };

    await mkdir(this.#options.dir, { recursive: true });
    const dir = await mkdtemp(join(this.#options.dir, "job-"));
    try {
      await HANDLERS[job.type]({ ...this.#services, job, workerId, dir, signal, report });
      log.info("job_succeeded", { job: job.id, type: job.type, ms: Date.now() - started });
    } catch (error) {
      if (lost.signal.aborted || error instanceof LeaseLostError) {
        log.warn("job_lease_lost", { job: job.id, type: job.type });
      } else {
        await this.#fail(job, stop.aborted
          ? new JobError("worker_stopped", "Processing was interrupted and will continue.", { retryable: true })
          : error);
      }
    } finally {
      finished = true;
      clearInterval(timer);
      await rm(dir, { recursive: true, force: true });
    }
  }

  async #fail(job: Job, error: unknown) {
    const known = error instanceof JobError
      ? error
      : new JobError("internal", "Something went wrong while processing this video.", { retryable: true, cause: error });
    log.error("job_failed", {
      job: job.id, type: job.type, attempt: job.attempts, code: known.code,
      cause: known.cause instanceof Error ? known.cause.message : undefined,
    });
    const { error: reportError } = await this.#services.db.rpc("fail_job", {
      p_job: job.id, p_worker: this.#options.id, p_code: known.code, p_message: known.message, p_retryable: known.retryable,
    });
    // If this fails too, the lease runs out and another attempt picks the job up.
    if (reportError) log.error("job_fail_not_saved", { job: job.id, message: reportError.message });
  }
}
