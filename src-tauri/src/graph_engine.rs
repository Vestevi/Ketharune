//! Multi-core Rust + x86_64 AVX2 Inline Assembly 2D & 3D Graph Physics Engine.
//!
//! Offloads heavy force-directed graph simulation (Barnes-Hut 2D quadtree + AVX2 velocity
//! integration, exact parallel 3D repulsion with 8-wide AVX2 SIMD, and batch 3D camera
//! projection) off the WebView JS thread via raw binary Tauri v2 ArrayBuffer IPC.

use crate::asm_kernels::{
    asm_integrate_2d_step, asm_project_3d_batch, asm_repulsion_2d_block, asm_repulsion_3d_block,
};

// ============================================================================
// 1. Multi-Core 2D Force-Directed Layout (Flat Barnes-Hut + AVX2 Integration)
// ============================================================================

#[derive(Debug, Clone, Copy)]
pub struct Force2DParams {
    pub repulsion: f32,
    pub link_length: f32,
    pub link_strength: f32,
    pub gravity: f32,
    pub center_x: f32,
    pub center_y: f32,
    pub alpha: f32,
    pub steps: u32,
}

struct QuadTree {
    x: Vec<f32>,
    y: Vec<f32>,
    half: Vec<f32>,
    mass: Vec<f32>,
    cx: Vec<f32>,
    cy: Vec<f32>,
    body: Vec<i32>,
    child: Vec<[i32; 4]>,
}

impl QuadTree {
    fn with_capacity(cap: usize) -> Self {
        Self {
            x: Vec::with_capacity(cap),
            y: Vec::with_capacity(cap),
            half: Vec::with_capacity(cap),
            mass: Vec::with_capacity(cap),
            cx: Vec::with_capacity(cap),
            cy: Vec::with_capacity(cap),
            body: Vec::with_capacity(cap),
            child: Vec::with_capacity(cap),
        }
    }

    fn clear(&mut self) {
        self.x.clear();
        self.y.clear();
        self.half.clear();
        self.mass.clear();
        self.cx.clear();
        self.cy.clear();
        self.body.clear();
        self.child.clear();
    }

    #[inline]
    fn alloc(&mut self, x: f32, y: f32, half: f32) -> i32 {
        let id = self.x.len() as i32;
        self.x.push(x);
        self.y.push(y);
        self.half.push(half);
        self.mass.push(0.0);
        self.cx.push(0.0);
        self.cy.push(0.0);
        self.body.push(-1);
        self.child.push([-1; 4]);
        id
    }

    fn insert(&mut self, root_id: i32, idx: i32, bx: f32, by: f32) {
        let mut cur = root_id as usize;
        let mut depth = 0u32;
        loop {
            let m = self.mass[cur];
            if m == 0.0 && self.child[cur] == [-1; 4] {
                self.mass[cur] = 1.0;
                self.cx[cur] = bx;
                self.cy[cur] = by;
                self.body[cur] = idx;
                return;
            }
            let next_m = m + 1.0;
            let old_cx = self.cx[cur];
            let old_cy = self.cy[cur];
            self.cx[cur] = (old_cx * m + bx) / next_m;
            self.cy[cur] = (old_cy * m + by) / next_m;
            self.mass[cur] = next_m;

            if depth >= 20 {
                self.body[cur] = -1;
                return;
            }

            let old_body = self.body[cur];
            if old_body >= 0 {
                self.body[cur] = -1;
                let half = self.half[cur] * 0.5;
                let o_east = usize::from(old_cx >= self.x[cur]);
                let o_south = if old_cy >= self.y[cur] { 2 } else { 0 };
                let o_quad = o_south + o_east;
                let mut o_child = self.child[cur][o_quad];
                if o_child < 0 {
                    let nx = self.x[cur] + if o_east != 0 { half } else { -half };
                    let ny = self.y[cur] + if o_south != 0 { half } else { -half };
                    o_child = self.alloc(nx, ny, half);
                    self.child[cur][o_quad] = o_child;
                }
                let oc = o_child as usize;
                self.mass[oc] = 1.0;
                self.cx[oc] = old_cx;
                self.cy[oc] = old_cy;
                self.body[oc] = old_body;
            }

            let half = self.half[cur] * 0.5;
            let east = usize::from(bx >= self.x[cur]);
            let south = if by >= self.y[cur] { 2 } else { 0 };
            let quad = south + east;
            let mut next_cell = self.child[cur][quad];
            if next_cell < 0 {
                let nx = self.x[cur] + if east != 0 { half } else { -half };
                let ny = self.y[cur] + if south != 0 { half } else { -half };
                next_cell = self.alloc(nx, ny, half);
                self.child[cur][quad] = next_cell;
            }
            cur = next_cell as usize;
            depth += 1;
        }
    }

    #[allow(clippy::too_many_arguments)]
    fn compute_repulsion_for_node(
        &self,
        root_id: i32,
        i: usize,
        bx: f32,
        by: f32,
        repulsion: f32,
        theta_sq: f32,
        stack: &mut Vec<i32>,
    ) -> (f32, f32) {
        stack.clear();
        stack.push(root_id);
        let mut afx = 0.0f32;
        let mut afy = 0.0f32;
        let i_i32 = i as i32;

        while let Some(cell_id) = stack.pop() {
            let cell = cell_id as usize;
            let mass = self.mass[cell];
            if mass == 0.0 {
                continue;
            }
            let children = self.child[cell];
            let is_leaf = children == [-1; 4];
            if is_leaf && self.body[cell] == i_i32 {
                continue;
            }
            let mut dx = bx - self.cx[cell];
            let mut dy = by - self.cy[cell];
            let mut d2 = dx * dx + dy * dy;

            if is_leaf {
                if d2 < 0.04 {
                    let angle = ((i % 12) as f32 / 12.0) * std::f32::consts::TAU;
                    dx = angle.cos();
                    dy = angle.sin();
                    d2 = 1.0;
                }
                let dist = d2.sqrt();
                let f = (repulsion * mass) / (d2 + 80.0);
                afx += (dx / dist) * f;
                afy += (dy / dist) * f;
                if dist < 28.0 {
                    let push = (28.0 - dist) * 0.45;
                    afx += (dx / dist) * push;
                    afy += (dy / dist) * push;
                }
                continue;
            }

            let w = self.half[cell] * 2.0;
            if w * w < theta_sq * d2 {
                if d2 < 0.04 {
                    d2 = 1.0;
                }
                let dist = d2.sqrt();
                let f = (repulsion * mass) / (d2 + 80.0);
                afx += (dx / dist) * f;
                afy += (dy / dist) * f;
            } else {
                for &ch in &children {
                    if ch >= 0 && self.mass[ch as usize] > 0.0 {
                        stack.push(ch);
                    }
                }
            }
        }
        (afx, afy)
    }
}

/// Runs `params.steps` ticks of multi-core 2D Barnes-Hut force layout + AVX2 velocity integration.
/// Returns the updated `alpha`.
#[allow(clippy::too_many_arguments)]
pub fn simulate_force_2d_native(
    xs: &mut [f32],
    ys: &mut [f32],
    vx: &mut [f32],
    vy: &mut [f32],
    fixed: &[u8],
    edge_src: &[i32],
    edge_dst: &[i32],
    params: Force2DParams,
) -> f32 {
    let n = xs.len().min(ys.len()).min(vx.len()).min(vy.len()).min(fixed.len());
    if n == 0 || params.steps == 0 {
        return params.alpha;
    }

    let mut deg = vec![0i32; n];
    let edge_count = edge_src.len().min(edge_dst.len());
    for i in 0..edge_count {
        let s = edge_src[i];
        let t = edge_dst[i];
        if s >= 0 && (s as usize) < n {
            deg[s as usize] += 1;
        }
        if t >= 0 && (t as usize) < n {
            deg[t as usize] += 1;
        }
    }

    let mut fx = vec![0.0f32; n];
    let mut fy = vec![0.0f32; n];
    let mut qt = QuadTree::with_capacity(n * 3 + 64);
    let threads = std::thread::available_parallelism()
        .map(|t| t.get().clamp(1, 12))
        .unwrap_or(2);
    let theta: f32 = if n > 4000 {
        1.15
    } else if n > 1200 {
        0.95
    } else {
        0.78
    };
    let theta_sq = theta * theta;
    let decay = if n > 3000 { 0.972f32 } else { 0.986f32 };
    let mut alpha = params.alpha;

    for _ in 0..params.steps {
        // Exact 8-wide AVX2 ASM 2D Coulomb repulsion for small/medium graphs (n <= 256: zero QuadTree build overhead!)
        if n <= 256 {
            let xs_ref: &[f32] = xs;
            let ys_ref: &[f32] = ys;
            if n >= 96 && threads > 1 {
                let chunk = n.div_ceil(threads);
                std::thread::scope(|s| {
                    for (ci, (fx_chunk, fy_chunk)) in fx
                        .chunks_mut(chunk)
                        .zip(fy.chunks_mut(chunk))
                        .enumerate()
                    {
                        let start = ci * chunk;
                        s.spawn(move || {
                            for local in 0..fx_chunk.len() {
                                let idx = start + local;
                                if fixed[idx] != 0 {
                                    fx_chunk[local] = 0.0;
                                    fy_chunk[local] = 0.0;
                                    continue;
                                }
                                let (ax, ay) = asm_repulsion_2d_block(
                                    xs_ref[idx],
                                    ys_ref[idx],
                                    xs_ref,
                                    ys_ref,
                                    params.repulsion,
                                );
                                fx_chunk[local] = ax;
                                fy_chunk[local] = ay;
                            }
                        });
                    }
                });
            } else {
                for i in 0..n {
                    if fixed[i] != 0 {
                        fx[i] = 0.0;
                        fy[i] = 0.0;
                        continue;
                    }
                    let (ax, ay) = asm_repulsion_2d_block(
                        xs_ref[i],
                        ys_ref[i],
                        xs_ref,
                        ys_ref,
                        params.repulsion,
                    );
                    fx[i] = ax;
                    fy[i] = ay;
                }
            }
        } else {
            let mut min_x = f32::INFINITY;
            let mut min_y = f32::INFINITY;
            let mut max_x = f32::NEG_INFINITY;
            let mut max_y = f32::NEG_INFINITY;
            for i in 0..n {
                let x = xs[i];
                let y = ys[i];
                if x < min_x {
                    min_x = x;
                }
                if y < min_y {
                    min_y = y;
                }
                if x > max_x {
                    max_x = x;
                }
                if y > max_y {
                    max_y = y;
                }
            }
            let span = 100.0f32.max(max_x - min_x).max(max_y - min_y);
            let rcx = if min_x.is_finite() {
                (min_x + max_x) * 0.5
            } else {
                params.center_x
            };
            let rcy = if min_y.is_finite() {
                (min_y + max_y) * 0.5
            } else {
                params.center_y
            };

            qt.clear();
            let root_id = qt.alloc(rcx, rcy, span * 0.55);
            for i in 0..n {
                qt.insert(root_id, i as i32, xs[i], ys[i]);
            }

            // Parallel Barnes-Hut repulsion across CPU cores for huge graphs (n > 256)!
            if threads > 1 {
                let qt_ref = &qt;
                let xs_ref: &[f32] = xs;
                let ys_ref: &[f32] = ys;
                let chunk = n.div_ceil(threads);
                std::thread::scope(|s| {
                    for (ci, (fx_chunk, fy_chunk)) in fx
                        .chunks_mut(chunk)
                        .zip(fy.chunks_mut(chunk))
                        .enumerate()
                    {
                        let start = ci * chunk;
                        s.spawn(move || {
                            let mut stack = Vec::with_capacity(128);
                            for local in 0..fx_chunk.len() {
                                let idx = start + local;
                                if fixed[idx] != 0 {
                                    fx_chunk[local] = 0.0;
                                    fy_chunk[local] = 0.0;
                                    continue;
                                }
                                let (ax, ay) = qt_ref.compute_repulsion_for_node(
                                    root_id,
                                    idx,
                                    xs_ref[idx],
                                    ys_ref[idx],
                                    params.repulsion,
                                    theta_sq,
                                    &mut stack,
                                );
                                fx_chunk[local] = ax;
                                fy_chunk[local] = ay;
                            }
                        });
                    }
                });
            } else {
                let mut stack = Vec::with_capacity(128);
                for i in 0..n {
                    if fixed[i] != 0 {
                        fx[i] = 0.0;
                        fy[i] = 0.0;
                        continue;
                    }
                    let (ax, ay) = qt.compute_repulsion_for_node(
                        root_id,
                        i,
                        xs[i],
                        ys[i],
                        params.repulsion,
                        theta_sq,
                        &mut stack,
                    );
                    fx[i] = ax;
                    fy[i] = ay;
                }
            }
        }

        // Degree-weighted spring edges
        for i in 0..edge_count {
            let si = edge_src[i];
            let ti = edge_dst[i];
            if si == ti || si < 0 || ti < 0 || (si as usize) >= n || (ti as usize) >= n {
                continue;
            }
            let s = si as usize;
            let t = ti as usize;
            let dx = xs[t] - xs[s];
            let dy = ys[t] - ys[s];
            let d = (dx * dx + dy * dy).sqrt().max(0.01);
            let min_deg = deg[s].min(deg[t]).max(1) as f32;
            let k = (params.link_strength * 0.14) / min_deg.sqrt();
            let force = (d - params.link_length) * k;
            let sfx = (dx / d) * force;
            let sfy = (dy / d) * force;
            if fixed[s] == 0 {
                fx[s] += sfx;
                fy[s] += sfy;
            }
            if fixed[t] == 0 {
                fx[t] -= sfx;
                fy[t] -= sfy;
            }
        }

        // AVX2 8-wide velocity damping, gravity, clamping & integration!
        let step_alpha = alpha.clamp(0.08, 1.0);
        let max_step = 36.0 * step_alpha.max(0.2);
        asm_integrate_2d_step(
            &mut xs[..n],
            &mut ys[..n],
            &mut vx[..n],
            &mut vy[..n],
            &fx,
            &fy,
            &fixed[..n],
            params.center_x,
            params.center_y,
            params.gravity,
            step_alpha,
            0.62,
            max_step,
        );

        alpha *= decay;
        if alpha <= 0.008 {
            break;
        }
    }
    alpha
}

// ============================================================================
// 2. Multi-Core + AVX2 8-Wide 3D Force-Directed Layout (`simulate_force_3d_native`)
// ============================================================================

#[derive(Debug, Clone, Copy)]
pub struct Force3DParams {
    pub repulsion: f32,
    pub link_length: f32,
    pub gravity: f32,
    pub alpha: f32,
    pub steps: u32,
}

/// Runs `params.steps` ticks of exact multi-core 3D force layout using 8-wide AVX2 inline assembly
/// for Coulomb repulsion (`asm_repulsion_3d_block`) across all CPU cores!
#[allow(clippy::too_many_arguments)]
pub fn simulate_force_3d_native(
    xs: &mut [f32],
    ys: &mut [f32],
    zs: &mut [f32],
    fixed: &[u8],
    edge_src: &[i32],
    edge_dst: &[i32],
    params: Force3DParams,
) -> f32 {
    let n = xs.len().min(ys.len()).min(zs.len()).min(fixed.len());
    if n == 0 || params.steps == 0 {
        return params.alpha;
    }

    let mut fx = vec![0.0f32; n];
    let mut fy = vec![0.0f32; n];
    let mut fz = vec![0.0f32; n];
    let edge_count = edge_src.len().min(edge_dst.len());
    let rep = params.repulsion * 0.55;
    let threads = std::thread::available_parallelism()
        .map(|t| t.get().clamp(1, 12))
        .unwrap_or(2);
    let mut alpha = params.alpha;

    for _ in 0..params.steps {
        // Exact 3D Coulomb repulsion via 8-wide AVX2 inline assembly parallelized across all cores!
        if n >= 64 && threads > 1 {
            let xs_ref: &[f32] = xs;
            let ys_ref: &[f32] = ys;
            let zs_ref: &[f32] = zs;
            let chunk = n.div_ceil(threads);
            std::thread::scope(|s| {
                for (ci, ((fx_c, fy_c), fz_c)) in fx
                    .chunks_mut(chunk)
                    .zip(fy.chunks_mut(chunk))
                    .zip(fz.chunks_mut(chunk))
                    .enumerate()
                {
                    let start = ci * chunk;
                    s.spawn(move || {
                        for local in 0..fx_c.len() {
                            let idx = start + local;
                            if fixed[idx] != 0 {
                                fx_c[local] = 0.0;
                                fy_c[local] = 0.0;
                                fz_c[local] = 0.0;
                                continue;
                            }
                            let (ax, ay, az) = asm_repulsion_3d_block(
                                xs_ref[idx],
                                ys_ref[idx],
                                zs_ref[idx],
                                xs_ref,
                                ys_ref,
                                zs_ref,
                                rep,
                            );
                            fx_c[local] = ax;
                            fy_c[local] = ay;
                            fz_c[local] = az;
                        }
                    });
                }
            });
        } else {
            for i in 0..n {
                if fixed[i] != 0 {
                    fx[i] = 0.0;
                    fy[i] = 0.0;
                    fz[i] = 0.0;
                    continue;
                }
                let (ax, ay, az) =
                    asm_repulsion_3d_block(xs[i], ys[i], zs[i], xs, ys, zs, rep);
                fx[i] = ax;
                fy[i] = ay;
                fz[i] = az;
            }
        }

        // 3D spring edges
        for i in 0..edge_count {
            let si = edge_src[i];
            let ti = edge_dst[i];
            if si == ti || si < 0 || ti < 0 || (si as usize) >= n || (ti as usize) >= n {
                continue;
            }
            let s = si as usize;
            let t = ti as usize;
            let dx = xs[t] - xs[s];
            let dy = ys[t] - ys[s];
            let dz = zs[t] - zs[s];
            let d = (dx * dx + dy * dy + dz * dz).sqrt().max(0.01);
            let force = (d - params.link_length) * 0.024;
            let sfx = (dx / d) * force;
            let sfy = (dy / d) * force;
            let sfz = (dz / d) * force;
            if fixed[s] == 0 {
                fx[s] += sfx;
                fy[s] += sfy;
                fz[s] += sfz;
            }
            if fixed[t] == 0 {
                fx[t] -= sfx;
                fy[t] -= sfy;
                fz[t] -= sfz;
            }
        }

        let max_step = 28.0 * alpha.clamp(0.15, 1.0);
        let grav = params.gravity;
        for i in 0..n {
            if fixed[i] != 0 {
                continue;
            }
            let vx = (fx[i] - xs[i] * grav) * 0.78;
            let vy = (fy[i] - ys[i] * grav) * 0.78;
            let vz = (fz[i] - zs[i] * grav) * 0.78;
            let mag = (vx * vx + vy * vy + vz * vz).sqrt();
            let sc = if mag > max_step && mag > 1e-6 {
                max_step / mag
            } else {
                1.0
            };
            xs[i] += vx * sc;
            ys[i] += vy * sc;
            zs[i] += vz * sc;
        }

        alpha *= 0.985;
        if alpha <= 0.02 {
            break;
        }
    }
    alpha
}

// ============================================================================
// 3. Zero-Copy Raw Binary IPC Wire Decoders/Encoders (Tauri v2 ArrayBuffer)
// ============================================================================

#[inline]
fn read_f32_le(bytes: &[u8], off: usize) -> f32 {
    f32::from_le_bytes([bytes[off], bytes[off + 1], bytes[off + 2], bytes[off + 3]])
}

#[inline]
fn read_i32_le(bytes: &[u8], off: usize) -> i32 {
    i32::from_le_bytes([bytes[off], bytes[off + 1], bytes[off + 2], bytes[off + 3]])
}

#[inline]
fn read_u32_le(bytes: &[u8], off: usize) -> u32 {
    u32::from_le_bytes([bytes[off], bytes[off + 1], bytes[off + 2], bytes[off + 3]])
}

/// Binary IPC wire format for 2D force simulation:
/// Input (little-endian):
///   Header (40 bytes):
///     [0..4]   u32 node_count (N)
///     [4..8]   u32 edge_count (E)
///     [8..12]  u32 steps
///     [12..16] f32 repulsion
///     [16..20] f32 link_length
///     [20..24] f32 link_strength
///     [24..28] f32 gravity
///     [28..32] f32 center_x
///     [32..36] f32 center_y
///     [36..40] f32 alpha
///   Payload:
///     xs[N]: f32, ys[N]: f32, vx[N]: f32, vy[N]: f32,
///     edge_src[E]: i32, edge_dst[E]: i32, fixed[N]: u8
/// Output (little-endian):
///     [0..4] f32 next_alpha, followed by xs[N], ys[N], vx[N], vy[N] (f32)
pub fn step_force_2d_binary(payload: &[u8]) -> Result<Vec<u8>, String> {
    if payload.len() < 40 {
        return Err("Бинарный буфер 2D графа слишком мал".into());
    }
    let n = read_u32_le(payload, 0) as usize;
    let e = read_u32_le(payload, 4) as usize;
    let steps = read_u32_le(payload, 8).clamp(1, 64);
    let params = Force2DParams {
        repulsion: read_f32_le(payload, 12),
        link_length: read_f32_le(payload, 16),
        link_strength: read_f32_le(payload, 20),
        gravity: read_f32_le(payload, 24),
        center_x: read_f32_le(payload, 28),
        center_y: read_f32_le(payload, 32),
        alpha: read_f32_le(payload, 36),
        steps,
    };

    let need = 40usize
        .checked_add(n.checked_mul(16).ok_or("overflow")?)
        .and_then(|v| v.checked_add(e.checked_mul(8).ok_or("overflow").ok()?))
        .and_then(|v| v.checked_add(n))
        .ok_or("Переполнение размеров буфера 2D графа")?;
    if payload.len() < need {
        return Err("Недостаточный размер бинарного буфера 2D графа".into());
    }

    let mut off = 40usize;
    let mut read_f32_vec = |count: usize| -> Vec<f32> {
        let mut v = Vec::with_capacity(count);
        for _ in 0..count {
            v.push(read_f32_le(payload, off));
            off += 4;
        }
        v
    };
    let mut xs = read_f32_vec(n);
    let mut ys = read_f32_vec(n);
    let mut vx = read_f32_vec(n);
    let mut vy = read_f32_vec(n);
    let mut edge_src = Vec::with_capacity(e);
    for _ in 0..e {
        edge_src.push(read_i32_le(payload, off));
        off += 4;
    }
    let mut edge_dst = Vec::with_capacity(e);
    for _ in 0..e {
        edge_dst.push(read_i32_le(payload, off));
        off += 4;
    }
    let fixed = &payload[off..off + n];

    let next_alpha =
        simulate_force_2d_native(&mut xs, &mut ys, &mut vx, &mut vy, fixed, &edge_src, &edge_dst, params);

    let mut out = Vec::with_capacity(4 + n * 16);
    out.extend_from_slice(&next_alpha.to_le_bytes());
    for &v in &xs {
        out.extend_from_slice(&v.to_le_bytes());
    }
    for &v in &ys {
        out.extend_from_slice(&v.to_le_bytes());
    }
    for &v in &vx {
        out.extend_from_slice(&v.to_le_bytes());
    }
    for &v in &vy {
        out.extend_from_slice(&v.to_le_bytes());
    }
    Ok(out)
}

/// Binary IPC wire format for 3D force simulation:
/// Input (little-endian):
///   Header (28 bytes):
///     [0..4]   u32 node_count (N)
///     [4..8]   u32 edge_count (E)
///     [8..12]  u32 steps
///     [12..16] f32 repulsion
///     [16..20] f32 link_length
///     [20..24] f32 gravity
///     [24..28] f32 alpha
///   Payload:
///     xs[N]: f32, ys[N]: f32, zs[N]: f32,
///     edge_src[E]: i32, edge_dst[E]: i32, fixed[N]: u8
/// Output (little-endian):
///     [0..4] f32 next_alpha, followed by xs[N], ys[N], zs[N] (f32)
pub fn step_force_3d_binary(payload: &[u8]) -> Result<Vec<u8>, String> {
    if payload.len() < 28 {
        return Err("Бинарный буфер 3D графа слишком мал".into());
    }
    let n = read_u32_le(payload, 0) as usize;
    let e = read_u32_le(payload, 4) as usize;
    let steps = read_u32_le(payload, 8).clamp(1, 64);
    let params = Force3DParams {
        repulsion: read_f32_le(payload, 12),
        link_length: read_f32_le(payload, 16),
        gravity: read_f32_le(payload, 20),
        alpha: read_f32_le(payload, 24),
        steps,
    };

    let need = 28usize
        .checked_add(n.checked_mul(12).ok_or("overflow")?)
        .and_then(|v| v.checked_add(e.checked_mul(8).ok_or("overflow").ok()?))
        .and_then(|v| v.checked_add(n))
        .ok_or("Переполнение размеров буфера 3D графа")?;
    if payload.len() < need {
        return Err("Недостаточный размер бинарного буфера 3D графа".into());
    }

    let mut off = 28usize;
    let mut read_f32_vec = |count: usize| -> Vec<f32> {
        let mut v = Vec::with_capacity(count);
        for _ in 0..count {
            v.push(read_f32_le(payload, off));
            off += 4;
        }
        v
    };
    let mut xs = read_f32_vec(n);
    let mut ys = read_f32_vec(n);
    let mut zs = read_f32_vec(n);
    let mut edge_src = Vec::with_capacity(e);
    for _ in 0..e {
        edge_src.push(read_i32_le(payload, off));
        off += 4;
    }
    let mut edge_dst = Vec::with_capacity(e);
    for _ in 0..e {
        edge_dst.push(read_i32_le(payload, off));
        off += 4;
    }
    let fixed = &payload[off..off + n];

    let next_alpha =
        simulate_force_3d_native(&mut xs, &mut ys, &mut zs, fixed, &edge_src, &edge_dst, params);

    let mut out = Vec::with_capacity(4 + n * 12);
    out.extend_from_slice(&next_alpha.to_le_bytes());
    for &v in &xs {
        out.extend_from_slice(&v.to_le_bytes());
    }
    for &v in &ys {
        out.extend_from_slice(&v.to_le_bytes());
    }
    for &v in &zs {
        out.extend_from_slice(&v.to_le_bytes());
    }
    Ok(out)
}

/// Batch 3D camera projection helper using AVX2 8-wide inline assembly.
#[allow(clippy::too_many_arguments)]
pub fn project_3d_points_native(
    xs: &[f32],
    ys: &[f32],
    zs: &[f32],
    yaw: f32,
    pitch: f32,
    dist: f32,
    fov: f32,
    origin_x: f32,
    origin_y: f32,
) -> (Vec<f32>, Vec<f32>, Vec<f32>, Vec<f32>) {
    let n = xs.len().min(ys.len()).min(zs.len());
    let mut sx = vec![0.0f32; n];
    let mut sy = vec![0.0f32; n];
    let mut depth = vec![0.0f32; n];
    let mut scale = vec![0.0f32; n];
    asm_project_3d_batch(
        xs, ys, zs, yaw, pitch, dist, fov, origin_x, origin_y, &mut sx, &mut sy, &mut depth,
        &mut scale,
    );
    (sx, sy, depth, scale)
}

/// Raw binary IPC batch 3D projection:
/// Header (28 bytes): u32 N, f32 yaw, f32 pitch, f32 dist, f32 fov, f32 origin_x, f32 origin_y
/// Body: xs[N], ys[N], zs[N] (f32)
/// Output: sx[N], sy[N], depth[N], scale[N] (f32)
pub fn project_3d_points_binary(payload: &[u8]) -> Result<Vec<u8>, String> {
    if payload.len() < 28 {
        return Err("Бинарный буфер проекции 3D слишком мал".into());
    }
    let n = read_u32_le(payload, 0) as usize;
    let yaw = read_f32_le(payload, 4);
    let pitch = read_f32_le(payload, 8);
    let dist = read_f32_le(payload, 12);
    let fov = read_f32_le(payload, 16);
    let origin_x = read_f32_le(payload, 20);
    let origin_y = read_f32_le(payload, 24);

    let need = 28usize
        .checked_add(n.checked_mul(12).ok_or("overflow")?)
        .ok_or("Переполнение размеров буфера проекции 3D")?;
    if payload.len() < need {
        return Err("Недостаточный размер бинарного буфера проекции 3D".into());
    }

    let mut off = 28usize;
    let mut read_vec = |count: usize| -> Vec<f32> {
        let mut v = Vec::with_capacity(count);
        for _ in 0..count {
            v.push(read_f32_le(payload, off));
            off += 4;
        }
        v
    };
    let xs = read_vec(n);
    let ys = read_vec(n);
    let zs = read_vec(n);
    let (sx, sy, depth, scale) =
        project_3d_points_native(&xs, &ys, &zs, yaw, pitch, dist, fov, origin_x, origin_y);

    let mut out = Vec::with_capacity(n * 16);
    for &v in &sx {
        out.extend_from_slice(&v.to_le_bytes());
    }
    for &v in &sy {
        out.extend_from_slice(&v.to_le_bytes());
    }
    for &v in &depth {
        out.extend_from_slice(&v.to_le_bytes());
    }
    for &v in &scale {
        out.extend_from_slice(&v.to_le_bytes());
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Instant;

    #[test]
    fn force_2d_and_3d_native_converge_and_stay_blazingly_fast_at_1000_nodes() {
        let n = 1000usize;
        let mut xs: Vec<f32> = (0..n).map(|i| ((i as f32) * 1.7).cos() * 300.0).collect();
        let mut ys: Vec<f32> = (0..n).map(|i| ((i as f32) * 1.3).sin() * 300.0).collect();
        let mut zs: Vec<f32> = (0..n).map(|i| ((i as f32) * 0.9).cos() * 250.0).collect();
        let mut vx = vec![0.0f32; n];
        let mut vy = vec![0.0f32; n];
        let fixed = vec![0u8; n];
        let edge_src: Vec<i32> = (0..n as i32 - 1).collect();
        let edge_dst: Vec<i32> = (1..n as i32).collect();

        let t2 = Instant::now();
        let a2 = simulate_force_2d_native(
            &mut xs,
            &mut ys,
            &mut vx,
            &mut vy,
            &fixed,
            &edge_src,
            &edge_dst,
            Force2DParams {
                repulsion: 9000.0,
                link_length: 90.0,
                link_strength: 0.35,
                gravity: 0.03,
                center_x: 400.0,
                center_y: 300.0,
                alpha: 1.0,
                steps: 10,
            },
        );
        let ms2 = t2.elapsed().as_secs_f64() * 1000.0;
        assert!(a2 < 1.0 && xs.iter().all(|v| v.is_finite()));

        let t3 = Instant::now();
        let a3 = simulate_force_3d_native(
            &mut xs,
            &mut ys,
            &mut zs,
            &fixed,
            &edge_src,
            &edge_dst,
            Force3DParams {
                repulsion: 9000.0,
                link_length: 90.0,
                gravity: 0.03,
                alpha: 1.0,
                steps: 5,
            },
        );
        let ms3 = t3.elapsed().as_secs_f64() * 1000.0;
        assert!(a3 < 1.0 && zs.iter().all(|v| v.is_finite()));

        let tproj = Instant::now();
        let (sx, _sy, depth, scale) =
            project_3d_points_native(&xs, &ys, &zs, 0.55, 0.34, 760.0, 680.0, 640.0, 360.0);
        let ms_proj = tproj.elapsed().as_secs_f64() * 1000.0;
        assert_eq!(sx.len(), n);
        assert!(depth.iter().all(|v| v.is_finite()) && scale.iter().all(|v| v.is_finite()));

        println!(
            "[RUST+AVX2 GRAPH 1000-NODE BENCHMARK] 2D_10steps={ms2:.2}ms | 3D_exact_5steps={ms3:.2}ms | proj3D_1000={ms_proj:.3}ms"
        );
        assert!(ms2 < 250.0, "2D force took too long: {ms2:.2}ms");
        assert!(ms3 < 250.0, "3D force took too long: {ms3:.2}ms");
    }

    #[test]
    fn binary_wire_roundtrip_works_for_2d_and_3d() {
        let n = 16usize;
        let e = 8usize;
        let mut buf2 = Vec::new();
        buf2.extend_from_slice(&(n as u32).to_le_bytes());
        buf2.extend_from_slice(&(e as u32).to_le_bytes());
        buf2.extend_from_slice(&3u32.to_le_bytes());
        for f in [9000.0f32, 90.0, 0.35, 0.03, 400.0, 300.0, 0.9] {
            buf2.extend_from_slice(&f.to_le_bytes());
        }
        for i in 0..n {
            buf2.extend_from_slice(&(i as f32 * 20.0).to_le_bytes());
        }
        for i in 0..n {
            buf2.extend_from_slice(&(i as f32 * 10.0).to_le_bytes());
        }
        for _ in 0..n * 2 {
            buf2.extend_from_slice(&0.0f32.to_le_bytes());
        }
        for i in 0..e as i32 {
            buf2.extend_from_slice(&i.to_le_bytes());
        }
        for i in 0..e as i32 {
            buf2.extend_from_slice(&(i + 1).to_le_bytes());
        }
        buf2.resize(buf2.len() + n, 0u8);

        let out2 = step_force_2d_binary(&buf2).expect("2D binary ok");
        assert_eq!(out2.len(), 4 + n * 16);

        let mut buf3 = Vec::new();
        buf3.extend_from_slice(&(n as u32).to_le_bytes());
        buf3.extend_from_slice(&(e as u32).to_le_bytes());
        buf3.extend_from_slice(&2u32.to_le_bytes());
        for f in [9000.0f32, 90.0, 0.03, 0.9] {
            buf3.extend_from_slice(&f.to_le_bytes());
        }
        for i in 0..n * 3 {
            buf3.extend_from_slice(&(i as f32 * 15.0).to_le_bytes());
        }
        for i in 0..e as i32 {
            buf3.extend_from_slice(&i.to_le_bytes());
        }
        for i in 0..e as i32 {
            buf3.extend_from_slice(&(i + 1).to_le_bytes());
        }
        buf3.resize(buf3.len() + n, 0u8);

        let out3 = step_force_3d_binary(&buf3).expect("3D binary ok");
        assert_eq!(out3.len(), 4 + n * 12);
    }
}
