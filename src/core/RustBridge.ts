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

export interface NativeProofreadOptions {
  readonly profile?: string;
  readonly language?: string;
  readonly restoreYo?: boolean;
  readonly customDictionary?: string[];
  readonly projectTerms?: string[];
  readonly ignoredWords?: string[];
}

export interface NativeProofreadIssue {
  readonly offset: number;
  readonly length: number;
  readonly charOffset: number;
  readonly charLength: number;
  readonly word: string;
  readonly ruleId: string;
  readonly category: string;
  readonly normalizedCategory: 'spelling' | 'grammar' | 'punctuation' | 'typography' | 'style';
  readonly message: string;
  readonly shortMessage: string;
  readonly replacements: string[];
  readonly sentence: string;
  readonly confidence: number;
  readonly autoFixSafe: boolean;
}

export interface NativeIndexDocInput {
  readonly id: string;
  readonly title: string;
  readonly content: string;
  readonly tags: string[];
  readonly synopsis: string;
}

export interface NativeIndexSyncReport {
  readonly totalDocs: number;
  readonly reparsedDocs: number;
  readonly reusedDocs: number;
  readonly totalWords: number;
  readonly totalLinks: number;
  readonly uniqueTags: number;
  readonly elapsedMs: number;
}

export interface NativeQuickSwitchHit {
  readonly docId: string;
  readonly title: string;
  readonly words: number;
  readonly tags: string[];
  readonly score: number;
  readonly matchedField: string;
}

export interface NativeQuickSwitchReport {
  readonly hits: NativeQuickSwitchHit[];
  readonly elapsedMs: number;
}

export interface NativeTagTreeReport {
  readonly tags: Array<{ tag: string; count: number; docIds: string[] }>;
  readonly elapsedMs: number;
}

export interface NativeBacklinksReport {
  readonly linked: Array<{ docId: string; docTitle: string; excerpt: string; isEmbed: boolean }>;
  readonly unlinked: Array<{ docId: string; docTitle: string; excerpt: string; isEmbed: boolean }>;
  readonly elapsedMs: number;
}

export interface NativeHeadingEntry {
  readonly level: number;
  readonly text: string;
  readonly offset: number;
  readonly wordsInSection: number;
}

export interface NativeAcademySearchHit {
  readonly kind: 'lesson' | 'glossary';
  readonly id: string;
  readonly moduleId: string;
  readonly title: string;
  readonly snippet: string;
}

export interface NativeStructuralLayoutResult {
  readonly xs: number[];
  readonly ys: number[];
  readonly tiers: number[];
  readonly parents: number[];
  readonly roots: number[];
  readonly authority: number[];
  readonly childCounts: number[];
  readonly rings: Array<{ tier: number; radius: number; count: number; isolated: boolean }>;
  readonly tierBands: Array<{ tier: number; y: number; count: number; minX: number; maxX: number; isolated: boolean }>;
  readonly clusters: Array<{ id: number; cx: number; cy: number; radius: number; hubIdx: number; count: number }>;
  readonly elapsedMs: number;
}

export interface NativeCardNetworkReport {
  readonly components: number[][];
  readonly componentByNode: number[];
  readonly inDegree: number[];
  readonly outDegree: number[];
  readonly rootIndices: number[];
  readonly hasCycle: boolean;
  readonly posX: number[];
  readonly posY: number[];
  readonly elapsedMs: number;
}

export interface NativeMarkdownParseReport {
  readonly words: number;
  readonly chars: number;
  readonly readingMinutes: number;
  readonly headings: NativeHeadingEntry[];
  readonly wikilinks: string[];
  readonly embeds: string[];
  readonly tags: string[];
  readonly codeBlockCount: number;
  readonly calloutCount: number;
  readonly footnoteCount: number;
  readonly elapsedMs: number;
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
   * Runs native Rust multi-variant spellcheck, layout detection, paronym & grammar engine.
   */
  async proofreadNative(
    text: string,
    options: NativeProofreadOptions = {},
  ): Promise<NativeProofreadIssue[] | null> {
    if (!text.trim()) return [];
    return this.invokeSafe<NativeProofreadIssue[]>('proofread_text_native', { text, options });
  }

  /**
   * Runs multi-core Rust + AVX2 Story Continuity & Canon analysis (uses loopback DataPipe for large manuscripts).
   */
  async analyzeContinuityNative<T>(project: Project): Promise<T | null> {
    if (!this.isAvailable()) return null;
    try {
      const encoded = new TextEncoder().encode(JSON.stringify(project));
      const loopBuf = await this.postLoopbackBinary('/continuity/analyze', encoded);
      if (loopBuf && loopBuf.byteLength > 2) {
        return JSON.parse(new TextDecoder().decode(loopBuf)) as T;
      }
    } catch {
      // fall through to direct invoke
    }
    return this.invokeSafe<T>('analyze_continuity_native', { project });
  }

  /**
   * Incrementally updates the hardware-CRC32C-cached Rust Project Index (reuses unchanged docs in O(1)).
   */
  async syncProjectIndex(
    projectId: string,
    docs: NativeIndexDocInput[],
  ): Promise<NativeIndexSyncReport | null> {
    if (!projectId) return null;
    return this.invokeSafe<NativeIndexSyncReport>('sync_project_index_native', { projectId, docs });
  }

  /**
   * Instant native Quick-Switcher (`Ctrl+O`) ranking across 10,000+ indexed documents.
   */
  async quickSwitchNative(
    projectId: string,
    query: string,
    limit = 24,
  ): Promise<NativeQuickSwitchReport | null> {
    if (!projectId) return null;
    return this.invokeSafe<NativeQuickSwitchReport>('quick_switch_native', { projectId, query, limit });
  }

  async getTagTreeNative(projectId: string): Promise<NativeTagTreeReport | null> {
    if (!projectId) return null;
    return this.invokeSafe<NativeTagTreeReport>('get_tag_tree_native', { projectId });
  }

  async getBacklinksNative(
    projectId: string,
    docId: string,
    title: string,
  ): Promise<NativeBacklinksReport | null> {
    if (!projectId || !title.trim()) return null;
    return this.invokeSafe<NativeBacklinksReport>('get_backlinks_native', { projectId, docId, title });
  }

  async getDocHeadingsNative(projectId: string, docId: string): Promise<NativeHeadingEntry[] | null> {
    if (!projectId || !docId) return null;
    return this.invokeSafe<NativeHeadingEntry[]>('get_doc_headings_native', { projectId, docId });
  }

  async getCachedGraphLinksNative(projectId: string): Promise<NativeDocLinks[] | null> {
    if (!projectId) return null;
    return this.invokeSafe<NativeDocLinks[]>('get_cached_graph_links_native', { projectId });
  }

  /**
   * Loads & decompresses a single UI locale JSON natively in Rust (`flate2` gzip store).
   */
  async getUiLocaleNative(lang: string): Promise<string | null> {
    if (!lang || lang === 'ru') return null;
    return this.invokeSafe<string>('ui_get_locale_native', { lang });
  }

  /**
   * Loads & decompresses a single Writing Academy JSON bundle natively in Rust (`flate2`).
   * Supports both `"ru"` base catalog and all 25 translated locales.
   */
  async getAcademyLocaleNative(lang: string): Promise<string | null> {
    if (!lang) return null;
    return this.invokeSafe<string>('academy_get_locale_native', { lang });
  }

  async searchAcademyLocaleNative(
    lang: string,
    query: string,
    limit = 30,
  ): Promise<NativeAcademySearchHit[] | null> {
    if (!lang || !query.trim()) return [];
    return this.invokeSafe<NativeAcademySearchHit[]>('academy_search_locale_native', { lang, query, limit });
  }

  /**
   * Native Rust multi-thousand-node structural graph layout (`radial`, `hierarchical`, `clustered`).
   * Handles 5,000-10,000 nodes cleanly off the JS thread in milliseconds.
   */
  async computeStructuralLayoutNative(params: {
    kind: 'radial' | 'hierarchical' | 'clustered';
    nodeCount: number;
    nodeKinds: number[];
    edgeSrc: number[];
    edgeDst: number[];
    communityIds: number[];
    centerIdx: number;
    width: number;
    height: number;
  }): Promise<NativeStructuralLayoutResult | null> {
    if (params.nodeCount === 0) return null;
    return this.invokeSafe<NativeStructuralLayoutResult>('compute_structural_layout_native', { request: params });
  }

  /**
   * Native Rust transitive card-link network solver (clusters, roots, cycles, Sugiyama flow positions).
   */
  async analyzeCardNetworkNative(params: {
    nodeCount: number;
    edgeSrc: number[];
    edgeDst: number[];
  }): Promise<NativeCardNetworkReport | null> {
    if (params.nodeCount === 0) return null;
    return this.invokeSafe<NativeCardNetworkReport>('analyze_card_network_native', { request: params });
  }

  /**
   * Native Rust + SIMD large Markdown document parser & indexer (handles 100,000+ words in < 10 ms).
   */
  async parseLargeMarkdownNative(markdown: string): Promise<NativeMarkdownParseReport | null> {
    if (!markdown) return null;
    return this.invokeSafe<NativeMarkdownParseReport>('parse_large_markdown_native', { markdown });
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

  /**
   * Helper to extract lightweight metadata + prose payloads for the incremental Rust Project Index.
   */
  static serializeDocsForIndex(docs: readonly Node[]): NativeIndexDocInput[] {
    const out: NativeIndexDocInput[] = new Array(docs.length);
    for (let i = 0; i < docs.length; i++) {
      const d = docs[i];
      const isBinary =
        d.mediaKind === 'artboard' ||
        d.mediaKind === 'image' ||
        d.mediaKind === 'audio' ||
        d.mediaKind === 'video' ||
        d.mediaKind === 'pdf' ||
        d.mediaKind === 'binary';
      out[i] = {
        id: d.id,
        title: d.title || '',
        content: isBinary ? '' : (d.content || ''),
        tags: Array.isArray(d.tags) ? d.tags : [],
        synopsis: d.synopsis || '',
      };
    }
    return out;
  }
}

export const rustBridge = new RustComputeBridge();
