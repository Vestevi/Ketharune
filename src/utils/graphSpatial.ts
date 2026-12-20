export interface SpatialItem {
  idx: number;
  x: number;
  y: number;
  r: number;
}

/**
 * Lightweight 2D spatial hash grid for O(1) pointer hit-testing
 * and fast local neighborhood queries on graphs with 50,000+ nodes.
 */
export class SpatialHashGrid {
  private readonly cellSize: number;
  private readonly invCellSize: number;
  private readonly cells = new Map<number, number[]>();
  private xs: Float64Array = new Float64Array(0);
  private ys: Float64Array = new Float64Array(0);
  private rs: Float32Array = new Float32Array(0);
  private count = 0;

  constructor(cellSize = 64) {
    this.cellSize = Math.max(8, cellSize);
    this.invCellSize = 1 / this.cellSize;
  }

  private static hashCell(cx: number, cy: number): number {
    // Pack two signed 24-bit cell indices safely into a JS IEEE-754 integer (< 2^53)
    const ux = (cx + 0x400000) & 0xffffff;
    const uy = (cy + 0x400000) & 0xffffff;
    return ux * 0x1000000 + uy;
  }

  rebuild(count: number, getX: (i: number) => number, getY: (i: number) => number, getR: (i: number) => number): void {
    this.cells.clear();
    this.count = count;
    if (this.xs.length < count) {
      this.xs = new Float64Array(count);
      this.ys = new Float64Array(count);
      this.rs = new Float32Array(count);
    }
    const inv = this.invCellSize;
    for (let i = 0; i < count; i++) {
      const x = getX(i);
      const y = getY(i);
      const r = getR(i);
      this.xs[i] = x;
      this.ys[i] = y;
      this.rs[i] = r;
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      const cx = Math.floor(x * inv);
      const cy = Math.floor(y * inv);
      const key = SpatialHashGrid.hashCell(cx, cy);
      let bucket = this.cells.get(key);
      if (!bucket) {
        bucket = [];
        this.cells.set(key, bucket);
      }
      bucket.push(i);
    }
  }

  /**
   * Finds the topmost (highest index) node within hit radius at world coordinates (wx, wy).
   */
  hitTest(wx: number, wy: number, pad: number): number {
    if (this.count === 0) return -1;
    const searchR = Math.max(24, pad + 32);
    const inv = this.invCellSize;
    const minCx = Math.floor((wx - searchR) * inv);
    const maxCx = Math.floor((wx + searchR) * inv);
    const minCy = Math.floor((wy - searchR) * inv);
    const maxCy = Math.floor((wy + searchR) * inv);

    let bestIdx = -1;
    let bestDistSq = Infinity;

    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const bucket = this.cells.get(SpatialHashGrid.hashCell(cx, cy));
        if (!bucket) continue;
        for (let b = bucket.length - 1; b >= 0; b--) {
          const i = bucket[b];
          const dx = wx - this.xs[i];
          const dy = wy - this.ys[i];
          const hitR = this.rs[i] + pad;
          const d2 = dx * dx + dy * dy;
          if (d2 <= hitR * hitR) {
            // Prefer closer node, breaking ties by higher draw index (on top)
            if (d2 < bestDistSq || (d2 === bestDistSq && i > bestIdx)) {
              bestDistSq = d2;
              bestIdx = i;
            }
          }
        }
      }
    }
    return bestIdx;
  }

  get size(): number {
    return this.count;
  }
}
