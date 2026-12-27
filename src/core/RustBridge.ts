import type { Node, Project } from '../types/index.ts';
import { appConfig } from './AppConfig.ts';
import { performanceMonitor } from './PerformanceMonitor.ts';

export interface NativeSimdCapabilities {
  readonly arch: string;
  readonly avx2Asm: boolean;
  readonly sse42Asm: boolean;
  readonly sse2Asm: boolean;
  readonly threads: number;
  readonly kernelCount: number;
}

export interface NativeBm25Hit {
  readonly id: string;
  readonly score: number;
}

export interface NativeProjectMetrics {
  readonly totalDocs: number;
  readonly totalWords: number;
  readonly totalChars: number;
  readonly dialogueRatio: number;
  readonly avgSentenceWords: number;
  readonly shortPct: number;
  readonly mediumPct: number;
  readonly longPct: number;
  readonly histogram: number[]; // [1-7, 8-14, 15-22, 23-32, 33+]
  readonly topRepetitions: Array<{ word: string; count: number }>;
  readonly docWordCounts: Array<{ id: string; words: number }>;
  readonly elapsedMs: number;
  readonly workerThreads: number;
}

export interface NativeDocLinks {
  readonly docId: string;
  readonly wikilinks: string[];
  readonly embeds: string[];
  readonly tags: string[];
  readonly words: number;
}

export interface NativeGraphLinksBatch {
  readonly docs: NativeDocLinks[];
  readonly elapsedMs: number;
  readonly workerThreads: number;
}

type InvokeFn = <T>(
  cmd: string,
  args?: Record<string, unknown> | Uint8Array | ArrayBuffer,
  options?: { headers?: Record<string, string> },
) => Promise<T>;

/**
 * OOP typed facade over the native Rust Tauri backend.
 * Safely checks runtime availability, measures native latency, and returns `null` in pure browser/test mode
 * so callers can fall back to JS seamlessly without ever throwing uncaught IPC errors.
 */
export class RustComputeBridge {
  private invokeCache: InvokeFn | null = null;
  private bridgePromise: Promise<{ port: number; token: string } | null> | null = null;

  isAvailable(): boolean {
    return appConfig.isTauriRuntime();
  }

  private async getLoopbackBridge(): Promise<{ port: number; token: string } | null> {
    if (!this.isAvailable()) return null;
    if (!this.bridgePromise) {
      this.bridgePromise = (async () => {
        const inv = await this.getInvoke();
        if (!inv) return null;
        try {
          const info = await inv<{ port: number; token: string }>('native_bridge_info');
          return info && info.port > 0 && info.token ? info : null;
        } catch {
          return null;
        }
      })();
    }
    return this.bridgePromise;
  }

  private async postLoopbackBinary(route: string, payload: Uint8Array): Promise<ArrayBuffer | null> {
    const info = await this.getLoopbackBridge();
    if (!info) return null;
    try {
      const resp = await fetch(`http://127.0.0.1:${info.port}${route}`, {
        method: 'POST',
        headers: { 'X-Keth-Token': info.token },
        body: new Blob([payload as unknown as BlobPart], { type: 'application/octet-stream' }),
      });
      if (!resp.ok) return null;
      return await resp.arrayBuffer();
    } catch {
      return null;
    }
  }

  private async getInvoke(): Promise<InvokeFn | null> {
    if (!this.isAvailable()) return null;
    if (this.invokeCache) return this.invokeCache;
    try {
      const mod = await import('@tauri-apps/api/core');
      this.invokeCache = mod.invoke as InvokeFn;
      return this.invokeCache;
    } catch {
      return null;
    }
  }

  /**
   * Executes a Tauri command safely with timing telemetry and graceful null fallback.
   */
  async invokeSafe<T>(command: string, args?: Record<string, unknown>): Promise<T | null> {
    const inv = await this.getInvoke();
    if (!inv) return null;
    try {
      return await performanceMonitor.measureAsync(`rust:${command}`, () => inv<T>(command, args));
    } catch {
      return null;
    }
  }

  /**
   * Executes a raw binary Tauri v2 ArrayBuffer IPC command with zero JSON serialization overhead.
   */
  async invokeBinarySafe(
    command: string,
    payload: Uint8Array,
    headers?: Record<string, string>,
  ): Promise<ArrayBuffer | null> {
    const inv = await this.getInvoke();
    if (!inv) return null;
    try {
      return await performanceMonitor.measureAsync(`rust-bin:${command}`, () =>
        inv<ArrayBuffer>(command, payload, headers ? { headers } : undefined),
      );
    } catch {
      return null;
    }
  }

  /**
   * Returns CPU architecture, active AVX2/SSE4.2/SSE2 inline assembly flags, kernel count, and thread count.
   */
  async getNativeEngineInfo(): Promise<NativeSimdCapabilities | null> {
    return this.invokeSafe<NativeSimdCapabilities>('native_engine_info');
  }

  /**
   * Runs multi-core Rust + AVX2 ASM 2D Barnes-Hut force layout steps over raw binary ArrayBuffer IPC.
   */
  async stepGraphForce2DBin(params: {
    xs: Float32Array;
    ys: Float32Array;
    vx: Float32Array;
    vy: Float32Array;
    edgeSrc: Int32Array;
    edgeDst: Int32Array;
    fixed: Uint8Array;
    repulsion: number;
    linkLength: number;
    linkStrength: number;
    gravity: number;
    centerX: number;
    centerY: number;
    alpha: number;
    steps: number;
  }): Promise<{ alpha: number; xs: Float32Array; ys: Float32Array; vx: Float32Array; vy: Float32Array } | null> {
    const n = params.xs.length;
    const e = params.edgeSrc.length;
    if (n === 0 || !this.isAvailable()) return null;

    const totalBytes = 40 + n * 16 + e * 8 + n;
    const buf = new ArrayBuffer(totalBytes);
    const dv = new DataView(buf);
    dv.setUint32(0, n, true);
    dv.setUint32(4, e, true);
    dv.setUint32(8, Math.max(1, Math.min(64, Math.round(params.steps))), true);
    dv.setFloat32(12, params.repulsion, true);
    dv.setFloat32(16, params.linkLength, true);
    dv.setFloat32(20, params.linkStrength, true);
    dv.setFloat32(24, params.gravity, true);
    dv.setFloat32(28, params.centerX, true);
    dv.setFloat32(32, params.centerY, true);
    dv.setFloat32(36, params.alpha, true);

    const bytes = new Uint8Array(buf);
    let off = 40;
    const copyF32 = (arr: Float32Array) => {
      bytes.set(new Uint8Array(arr.buffer, arr.byteOffset, n * 4), off);
      off += n * 4;
    };
    copyF32(params.xs);
    copyF32(params.ys);
    copyF32(params.vx);
    copyF32(params.vy);
    if (e > 0) {
      bytes.set(new Uint8Array(params.edgeSrc.buffer, params.edgeSrc.byteOffset, e * 4), off);
      off += e * 4;
      bytes.set(new Uint8Array(params.edgeDst.buffer, params.edgeDst.byteOffset, e * 4), off);
      off += e * 4;
    }
    bytes.set(params.fixed.subarray(0, n), off);

    const outBuf =
      (await this.postLoopbackBinary('/graph/step-2d', bytes)) ??
      (await this.invokeBinarySafe('graph_step_force_2d_bin', bytes));
    if (!outBuf || outBuf.byteLength !== 4 + n * 16) return null;

    const outDv = new DataView(outBuf);
    const nextAlpha = outDv.getFloat32(0, true);
    const xs = new Float32Array(outBuf.slice(4, 4 + n * 4));
    const ys = new Float32Array(outBuf.slice(4 + n * 4, 4 + n * 8));
    const vx = new Float32Array(outBuf.slice(4 + n * 8, 4 + n * 12));
    const vy = new Float32Array(outBuf.slice(4 + n * 12, 4 + n * 16));
    return { alpha: nextAlpha, xs, ys, vx, vy };
  }

  /**
   * Runs exact multi-core + 8-wide AVX2 ASM 3D force-directed layout over raw binary ArrayBuffer IPC.
   */
  async stepGraphForce3DBin(params: {
    xs: Float32Array;
    ys: Float32Array;
    zs: Float32Array;
    edgeSrc: Int32Array;
    edgeDst: Int32Array;
    fixed: Uint8Array;
    repulsion: number;
    linkLength: number;
    gravity: number;
    alpha: number;
    steps: number;
  }): Promise<{ alpha: number; xs: Float32Array; ys: Float32Array; zs: Float32Array } | null> {
    const n = params.xs.length;
    const e = params.edgeSrc.length;
    if (n === 0 || !this.isAvailable()) return null;

    const totalBytes = 28 + n * 12 + e * 8 + n;
    const buf = new ArrayBuffer(totalBytes);
    const dv = new DataView(buf);
    dv.setUint32(0, n, true);
    dv.setUint32(4, e, true);
    dv.setUint32(8, Math.max(1, Math.min(64, Math.round(params.steps))), true);
    dv.setFloat32(12, params.repulsion, true);
    dv.setFloat32(16, params.linkLength, true);
    dv.setFloat32(20, params.gravity, true);
    dv.setFloat32(24, params.alpha, true);

    const bytes = new Uint8Array(buf);
    let off = 28;
    const copyF32 = (arr: Float32Array) => {
      bytes.set(new Uint8Array(arr.buffer, arr.byteOffset, n * 4), off);
      off += n * 4;
    };
    copyF32(params.xs);
    copyF32(params.ys);
    copyF32(params.zs);
    if (e > 0) {
      bytes.set(new Uint8Array(params.edgeSrc.buffer, params.edgeSrc.byteOffset, e * 4), off);
      off += e * 4;
      bytes.set(new Uint8Array(params.edgeDst.buffer, params.edgeDst.byteOffset, e * 4), off);
      off += e * 4;
    }
    bytes.set(params.fixed.subarray(0, n), off);

    const outBuf =
      (await this.postLoopbackBinary('/graph/step-3d', bytes)) ??
      (await this.invokeBinarySafe('graph_step_force_3d_bin', bytes));
    if (!outBuf || outBuf.byteLength !== 4 + n * 12) return null;

    const outDv = new DataView(outBuf);
    const nextAlpha = outDv.getFloat32(0, true);
    const xs = new Float32Array(outBuf.slice(4, 4 + n * 4));
    const ys = new Float32Array(outBuf.slice(4 + n * 4, 4 + n * 8));
    const zs = new Float32Array(outBuf.slice(4 + n * 8, 4 + n * 12));
    return { alpha: nextAlpha, xs, ys, zs };
  }

  /**
   * Runs multi-core Rust BM25 full-text ranking across all project documents.
   */
  async searchBm25Native(project: Project, query: string, limit = 60): Promise<NativeBm25Hit[] | null> {
    if (!query.trim()) return [];
    return this.invokeSafe<NativeBm25Hit[]>('search_bm25_project', { project, query, limit });
  }

  /**
   * Offloads full-project parallel prose analytics (word counts, dialogue ratio, sentence histogram, repetitions)
   * to Rust multi-threaded native worker threads (`std::thread::scope`).
   */
  async analyzeProjectMetrics(docs: Array<{ id: string; content: string }>): Promise<NativeProjectMetrics | null> {
    if (docs.length === 0) return null;
    return this.invokeSafe<NativeProjectMetrics>('analyze_project_metrics', { docs });
  }

  /**
   * Offloads parallel [[wikilink]], ![[embed]], and #tag extraction across thousands of documents to Rust.
   */
  async extractGraphLinksBatch(docs: Array<{ id: string; content: string }>): Promise<NativeGraphLinksBatch | null> {
    if (docs.length === 0) return null;
    return this.invokeSafe<NativeGraphLinksBatch>('extract_graph_links_batch', { docs });
  }

  /**
   * Runs parallel multi-core Rust project search across all binder nodes.
   */
  async searchProjectNative<T>(project: Project, query: Record<string, unknown>): Promise<T | null> {
    return this.invokeSafe<T>('search_in_project', { project, query });
  }

  /**
   * Helper to extract lightweight `{ id, content }` payloads from a binder for native Rust compute.
   */
  static serializeDocsForCompute(docs: readonly Node[]): Array<{ id: string; content: string }> {
    const out: Array<{ id: string; content: string }> = new Array(docs.length);
    for (let i = 0; i < docs.length; i++) {
      const d = docs[i];
      out[i] = { id: d.id, content: d.mediaKind === 'artboard' ? '' : (d.content || '') };
    }
    return out;
  }
}

export const rustBridge = new RustComputeBridge();
