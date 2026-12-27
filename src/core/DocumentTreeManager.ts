import type { Node } from '../types/index.ts';

export interface TreeIndex {
  readonly byId: Map<string, Node>;
  readonly parentById: Map<string, string | null>;
  readonly siblingIndexById: Map<string, number>;
  readonly depthById: Map<string, number>;
  readonly docPosById: Map<string, number>;
  readonly flatDocs: Node[];
  readonly totalCount: number;
  readonly docCount: number;
  readonly folderCount: number;
}

interface OverlayIndex {
  readonly base: TreeIndex;
  readonly overrides: Map<string, Node>;
  readonly flatDocsCache?: Node[];
  readonly version: number;
}

/**
 * High-performance OOP domain manager for hierarchical project binders.
 *
 * Uses WeakMap-backed O(1) structural indexes so:
 * - `findById` runs in O(1) instead of O(N) recursive tree traversal
 * - `updateById` copies ONLY the O(depth) ancestor path instead of remapping all 2,000+ sibling nodes on every keystroke!
 * - `extractById` removes nodes along the exact ancestor path without touching unrelated branches.
 */
export class DocumentTreeManager {
  private readonly indexCache = new WeakMap<readonly Node[], TreeIndex>();
  private readonly overlayCache = new WeakMap<readonly Node[], OverlayIndex>();

  /** Builds or retrieves the WeakMap-cached O(1) index for a binder tree reference. */
  getIndex(binder: readonly Node[]): TreeIndex {
    const cached = this.indexCache.get(binder);
    if (cached) return cached;

    const overlay = this.overlayCache.get(binder);
    if (overlay) {
      const byId = new Map(overlay.base.byId);
      let flatDocs = overlay.base.flatDocs;
      let flatCopied = false;
      for (const [nid, node] of overlay.overrides.entries()) {
        byId.set(nid, node);
        const pos = overlay.base.docPosById.get(nid);
        if (pos !== undefined) {
          if (!flatCopied) {
            flatDocs = overlay.base.flatDocs.slice();
            flatCopied = true;
          }
          flatDocs[pos] = node;
        }
      }
      const materialized: TreeIndex = {
        ...overlay.base,
        byId,
        flatDocs,
      };
      this.indexCache.set(binder, materialized);
      return materialized;
    }

    const byId = new Map<string, Node>();
    const parentById = new Map<string, string | null>();
    const siblingIndexById = new Map<string, number>();
    const depthById = new Map<string, number>();
    const docPosById = new Map<string, number>();
    const flatDocs: Node[] = [];
    let folderCount = 0;

    const walk = (list: readonly Node[], parentId: string | null, depth: number) => {
      for (let i = 0; i < list.length; i++) {
        const node = list[i];
        byId.set(node.id, node);
        parentById.set(node.id, parentId);
        siblingIndexById.set(node.id, i);
        depthById.set(node.id, depth);
        if (node.kind === 'document') {
          docPosById.set(node.id, flatDocs.length);
          flatDocs.push(node);
        } else {
          folderCount++;
        }
        if (node.children.length > 0) {
          walk(node.children, node.id, depth + 1);
        }
      }
    };

    walk(binder, null, 0);

    const idx: TreeIndex = {
      byId,
      parentById,
      siblingIndexById,
      depthById,
      docPosById,
      flatDocs,
      totalCount: byId.size,
      docCount: flatDocs.length,
      folderCount,
    };
    this.indexCache.set(binder, idx);
    return idx;
  }

  /** O(1) node lookup by ID — checks lightweight overlay before base index. */
  findById(binder: readonly Node[], id: string): Node | null {
    if (!id || binder.length === 0) return null;
    const overlay = this.overlayCache.get(binder);
    if (overlay) {
      return overlay.overrides.get(id) ?? overlay.base.byId.get(id) ?? null;
    }
    return this.getIndex(binder).byId.get(id) ?? null;
  }

  /** O(1) flat document list for a binder reference. */
  flattenDocuments(binder: readonly Node[]): Node[] {
    if (binder.length === 0) return [];
    return this.getIndex(binder).flatDocs;
  }

  /** Returns the exact index path from root down to `id` (e.g. `[3, 12]` for folder 3 -> child 12). */
  getIndexPath(binder: readonly Node[], id: string): number[] | null {
    const overlay = this.overlayCache.get(binder);
    const structural = overlay ? overlay.base : this.getIndex(binder);
    if (!structural.byId.has(id)) return null;
    const rev: number[] = [];
    let cur: string | null | undefined = id;
    let guard = 0;
    while (cur && guard < 128) {
      const sibIdx = structural.siblingIndexById.get(cur);
      if (sibIdx === undefined) return null;
      rev.push(sibIdx);
      cur = structural.parentById.get(cur);
      guard++;
    }
    rev.reverse();
    return rev;
  }

  /**
   * Surgical O(depth) immutable update with O(depth) Copy-On-Write overlay index!
   * Only allocates new arrays/objects along the exact ancestor chain from root -> target node
   * and NEVER rebuilds the 2,000-entry index map on keystrokes.
   */
  updateById(binder: Node[], id: string, updates: Partial<Node>): Node[] {
    const path = this.getIndexPath(binder, id);
    if (!path || path.length === 0) return binder;

    const applyPatch = (node: Node): Node => {
      const patched: Node = { ...node, ...updates };
      if (node.title.startsWith('\u200B') && updates.title !== undefined) {
        patched.title = updates.title.startsWith('\u200B') ? updates.title.slice(1) : updates.title;
      }
      return patched;
    };

    const cloneAlongPath = (list: Node[], depth: number): Node[] => {
      const targetIdx = path[depth];
      const next = list.slice();
      const target = next[targetIdx];
      if (depth === path.length - 1) {
        next[targetIdx] = applyPatch(target);
      } else {
        next[targetIdx] = {
          ...target,
          children: cloneAlongPath(target.children, depth + 1),
        };
      }
      return next;
    };

    const nextBinder = cloneAlongPath(binder, 0);

    // Attach lightweight O(depth) overlay when structure (children/kind) is unchanged!
    if (updates.children === undefined && updates.kind === undefined) {
      const prevOverlay = this.overlayCache.get(binder);
      const base = prevOverlay ? prevOverlay.base : this.indexCache.get(binder);
      if (base) {
        const overrides = prevOverlay && prevOverlay.version < 64
          ? new Map(prevOverlay.overrides)
          : new Map<string, Node>();
        let cursorList = nextBinder;
        for (let d = 0; d < path.length; d++) {
          const node = cursorList[path[d]];
          overrides.set(node.id, node);
          cursorList = node.children;
        }
        if (prevOverlay && prevOverlay.version >= 64) {
          // Periodically compact overrides into base so override map stays tiny
          this.overlayCache.set(nextBinder, { base: this.getIndex(binder), overrides, version: 1 });
        } else {
          this.overlayCache.set(nextBinder, {
            base,
            overrides,
            version: (prevOverlay?.version ?? 0) + 1,
          });
        }
      }
    }

    return nextBinder;
  }

  /**
   * Surgical O(depth) node extraction (returns updated binder + removed subtree).
   */
  extractById(binder: Node[], id: string): { list: Node[]; removed: Node | null } {
    const path = this.getIndexPath(binder, id);
    if (!path || path.length === 0) return { list: binder, removed: null };
    let removed: Node | null = null;

    const removeAlongPath = (list: Node[], depth: number): Node[] => {
      const targetIdx = path[depth];
      const next = list.slice();
      if (depth === path.length - 1) {
        removed = next[targetIdx];
        next.splice(targetIdx, 1);
      } else {
        const parent = next[targetIdx];
        next[targetIdx] = {
          ...parent,
          children: removeAlongPath(parent.children, depth + 1),
        };
      }
      return next;
    };

    return { list: removeAlongPath(binder, 0), removed };
  }

  /** Single-pass batch update for updating many nodes at once (e.g. tag rename, bulk status). */
  batchUpdate(binder: Node[], patches: ReadonlyMap<string, Partial<Node>>): Node[] {
    if (patches.size === 0) return binder;
    const walk = (list: Node[]): Node[] => {
      let changed = false;
      const out = list.map((node) => {
        const patch = patches.get(node.id);
        const nextChildren = node.children.length > 0 ? walk(node.children) : node.children;
        if (!patch && nextChildren === node.children) return node;
        changed = true;
        const merged: Node = patch ? { ...node, ...patch } : { ...node };
        if (nextChildren !== node.children) merged.children = nextChildren;
        if (node.title.startsWith('\u200B') && patch?.title !== undefined) {
          merged.title = patch.title.startsWith('\u200B') ? patch.title.slice(1) : patch.title;
        }
        return merged;
      });
      return changed ? out : list;
    };
    return walk(binder);
  }

  /** Checks whether `targetId` exists anywhere inside `nodes`. */
  containsId(nodes: readonly Node[], targetId: string): boolean {
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.id === targetId) return true;
      if (n.children.length > 0 && this.containsId(n.children, targetId)) return true;
    }
    return false;
  }

  /** Returns the first document node in depth-first binder order. */
  firstDocument(nodes: readonly Node[]): Node | null {
    const docs = this.flattenDocuments(nodes);
    return docs.length > 0 ? docs[0] : null;
  }
}

export const documentTreeManager = new DocumentTreeManager();
