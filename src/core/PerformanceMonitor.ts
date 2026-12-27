import { appEventBus } from './EventBus.ts';

export interface PerfSample {
  readonly name: string;
  readonly durationMs: number;
  readonly timestamp: number;
}

export interface PerfSummary {
  readonly name: string;
  readonly count: number;
  readonly avgMs: number;
  readonly p50Ms: number;
  readonly p95Ms: number;
  readonly maxMs: number;
}

/**
 * Lightweight bounded ring-buffer performance monitor for runtime profiling and stress diagnostics.
 */
export class PerformanceMonitor {
  private readonly maxSamples: number;
  private readonly samples: PerfSample[] = [];

  constructor(maxSamples = 250) {
    this.maxSamples = Math.max(20, maxSamples);
  }

  private now(): number {
    return typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  }

  record(name: string, durationMs: number): void {
    const rounded = Math.round(durationMs * 100) / 100;
    if (this.samples.length >= this.maxSamples) {
      this.samples.shift();
    }
    this.samples.push({ name, durationMs: rounded, timestamp: Date.now() });
    appEventBus.emit('perf:recorded', { name, durationMs: rounded });
  }

  measure<T>(name: string, fn: () => T): T {
    const t0 = this.now();
    try {
      return fn();
    } finally {
      this.record(name, this.now() - t0);
    }
  }

  async measureAsync<T>(name: string, fn: () => Promise<T>): Promise<T> {
    const t0 = this.now();
    try {
      return await fn();
    } finally {
      this.record(name, this.now() - t0);
    }
  }

  getSummary(name?: string): PerfSummary[] {
    const grouped = new Map<string, number[]>();
    for (const s of this.samples) {
      if (name && s.name !== name) continue;
      let arr = grouped.get(s.name);
      if (!arr) {
        arr = [];
        grouped.set(s.name, arr);
      }
      arr.push(s.durationMs);
    }
    const out: PerfSummary[] = [];
    for (const [k, vals] of grouped.entries()) {
      vals.sort((a, b) => a - b);
      const sum = vals.reduce((acc, v) => acc + v, 0);
      const p50 = vals[Math.floor((vals.length - 1) * 0.5)] ?? 0;
      const p95 = vals[Math.floor((vals.length - 1) * 0.95)] ?? 0;
      out.push({
        name: k,
        count: vals.length,
        avgMs: Math.round((sum / vals.length) * 100) / 100,
        p50Ms: p50,
        p95Ms: p95,
        maxMs: vals[vals.length - 1] ?? 0,
      });
    }
    return out;
  }

  clear(): void {
    this.samples.length = 0;
  }
}

export const performanceMonitor = new PerformanceMonitor();
