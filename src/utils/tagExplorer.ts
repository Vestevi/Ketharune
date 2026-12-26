import type { Node } from '../types';

export interface TagTreeNode {
  fullTag: string;
  segment: string;
  directCount: number;
  totalCount: number;
  children: TagTreeNode[];
}

/**
 * Builds a nested hierarchical tag tree from project documents (supports slash-nested tags like "мир/магия").
 */
export function buildTagTree(nodes: Node[]): TagTreeNode[] {
  const counts = new Map<string, number>();

  const walk = (list: Node[]) => {
    for (const n of list) {
      if (n.kind === 'document' && Array.isArray(n.tags)) {
        const seen = new Set<string>();
        for (const raw of n.tags) {
          const clean = raw.trim().replace(/^#/, '');
          if (!clean || seen.has(clean)) continue;
          seen.add(clean);
          counts.set(clean, (counts.get(clean) ?? 0) + 1);
        }
      }
      if (n.children?.length) walk(n.children);
    }
  };
  walk(nodes);

  const rootMap = new Map<string, TagTreeNode>();

  for (const [fullTag, directCount] of counts.entries()) {
    const parts = fullTag.split('/').map((s) => s.trim()).filter(Boolean);
    if (parts.length === 0) continue;
    let level = rootMap;
    let accum = '';
    for (let i = 0; i < parts.length; i++) {
      const seg = parts[i];
      accum = i === 0 ? seg : `${accum}/${seg}`;
      let cur = level.get(seg);
      if (!cur) {
        cur = { fullTag: accum, segment: seg, directCount: 0, totalCount: 0, children: [] };
        level.set(seg, cur);
      }
      cur.totalCount += directCount;
      if (i === parts.length - 1) {
        cur.directCount += directCount;
      }
      const childMap = new Map<string, TagTreeNode>(cur.children.map((c) => [c.segment, c]));
      if (i < parts.length - 1) {
        const nextSeg = parts[i + 1];
        if (!childMap.has(nextSeg)) {
          const nextNode: TagTreeNode = {
            fullTag: `${accum}/${nextSeg}`,
            segment: nextSeg,
            directCount: 0,
            totalCount: 0,
            children: [],
          };
          cur.children.push(nextNode);
          childMap.set(nextSeg, nextNode);
        }
      }
      level = childMap;
    }
  }

  const sortTree = (arr: TagTreeNode[]): TagTreeNode[] => {
    arr.sort((a, b) => b.totalCount - a.totalCount || a.segment.localeCompare(b.segment));
    for (const item of arr) sortTree(item.children);
    return arr;
  };

  return sortTree(Array.from(rootMap.values()));
}

/**
 * Returns updates needed to rename a tag (and optionally its nested sub-tags) across all project documents.
 */
export function computeTagRenamePatches(
  nodes: Node[],
  oldTag: string,
  newTag: string,
): Array<{ id: string; tags: string[] }> {
  const from = oldTag.trim().replace(/^#/, '');
  const to = newTag.trim().replace(/^#/, '');
  if (!from || !to || from === to) return [];

  const patches: Array<{ id: string; tags: string[] }> = [];
  const walk = (list: Node[]) => {
    for (const n of list) {
      if (n.kind === 'document' && Array.isArray(n.tags) && n.tags.length > 0) {
        let changed = false;
        const nextTags: string[] = [];
        const seen = new Set<string>();
        for (const raw of n.tags) {
          const clean = raw.trim().replace(/^#/, '');
          let mapped = clean;
          if (clean === from) {
            mapped = to;
            changed = true;
          } else if (clean.startsWith(`${from}/`)) {
            mapped = `${to}${clean.slice(from.length)}`;
            changed = true;
          }
          if (mapped && !seen.has(mapped)) {
            seen.add(mapped);
            nextTags.push(mapped);
          }
        }
        if (changed) patches.push({ id: n.id, tags: nextTags });
      }
      if (n.children?.length) walk(n.children);
    }
  };
  walk(nodes);
  return patches;
}
