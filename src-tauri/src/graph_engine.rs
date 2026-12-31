//! Multi-core Rust + x86_64 AVX2 Inline Assembly 2D & 3D Graph Physics Engine.
//!
//! Offloads heavy force-directed graph simulation (Barnes-Hut 2D quadtree + AVX2 velocity
//! integration, exact parallel 3D repulsion with 8-wide AVX2 SIMD, and batch 3D camera
//! projection) off the WebView JS thread via raw binary Tauri v2 ArrayBuffer IPC.

use crate::asm_kernels::{
    asm_integrate_2d_step, asm_project_3d_batch, asm_repulsion_2d_block, asm_repulsion_3d_block,
};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::time::Instant;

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

// ============================================================================
// 5. Native Rust Structural Graph Layouts (5,000 - 10,000+ Nodes)
//    Radial, Hierarchical (2-pass barycenter), and Clustered (golden-spiral + O(N) overlap)
// ============================================================================

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StructuralLayoutRequest {
    pub kind: String, // "radial" | "hierarchical" | "clustered"
    pub node_count: usize,
    #[serde(default)]
    pub node_kinds: Vec<u8>, // 0=doc, 1=folder, 2=tag, 3=ghost
    #[serde(default)]
    pub edge_src: Vec<usize>,
    #[serde(default)]
    pub edge_dst: Vec<usize>,
    #[serde(default)]
    pub community_ids: Vec<i32>,
    #[serde(default = "default_neg_one")]
    pub center_idx: i32,
    pub width: f32,
    pub height: f32,
}

fn default_neg_one() -> i32 {
    -1
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeRingMeta {
    pub tier: i32,
    pub radius: f32,
    pub count: usize,
    pub isolated: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeTierBandMeta {
    pub tier: i32,
    pub y: f32,
    pub count: usize,
    pub min_x: f32,
    pub max_x: f32,
    pub isolated: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeClusterMeta {
    pub id: i32,
    pub cx: f32,
    pub cy: f32,
    pub radius: f32,
    pub hub_idx: usize,
    pub count: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StructuralLayoutResult {
    pub xs: Vec<f32>,
    pub ys: Vec<f32>,
    pub tiers: Vec<i32>,
    pub parents: Vec<i32>,
    pub roots: Vec<i32>,
    pub authority: Vec<f32>,
    pub child_counts: Vec<usize>,
    pub rings: Vec<NativeRingMeta>,
    pub tier_bands: Vec<NativeTierBandMeta>,
    pub clusters: Vec<NativeClusterMeta>,
    pub elapsed_ms: f64,
}

fn resolve_overlaps_2d_native(
    xs: &mut [f32],
    ys: &mut [f32],
    node_kinds: &[u8],
    degrees: &[usize],
    min_gap: f32,
    iterations: usize,
) {
    let n = xs.len().min(ys.len());
    if n < 2 {
        return;
    }
    let max_iter = if n > 4000 {
        3
    } else if n > 1200 {
        6
    } else {
        iterations
    };
    let cell_size = 110.0f32;
    let radii: Vec<f32> = (0..n)
        .map(|i| {
            let k = node_kinds.get(i).copied().unwrap_or(0);
            let base = if k == 1 {
                18.0
            } else if k == 2 || k == 3 {
                7.0
            } else {
                10.0
            };
            let deg = degrees.get(i).copied().unwrap_or(0) as f32;
            base + (deg.sqrt() * 1.8).min(8.0)
        })
        .collect();

    let mut grid: HashMap<(i32, i32), Vec<usize>> = HashMap::with_capacity(n / 2 + 16);

    for _ in 0..max_iter {
        grid.clear();
        for i in 0..n {
            let gx = (xs[i] / cell_size).floor() as i32;
            let gy = (ys[i] / cell_size).floor() as i32;
            grid.entry((gx, gy)).or_default().push(i);
        }
        let mut moved = false;
        for i in 0..n {
            let gx = (xs[i] / cell_size).floor() as i32;
            let gy = (ys[i] / cell_size).floor() as i32;
            for dx in -1..=1 {
                for dy in -1..=1 {
                    let Some(bucket) = grid.get(&(gx + dx, gy + dy)) else {
                        continue;
                    };
                    for &j in bucket {
                        if j <= i {
                            continue;
                        }
                        let vx = xs[j] - xs[i];
                        let vy = ys[j] - ys[i];
                        let dist_sq = vx * vx + vy * vy;
                        let min_d = radii[i] + radii[j] + min_gap;
                        if dist_sq < min_d * min_d {
                            let dist = dist_sq.sqrt().max(0.001);
                            let push = (min_d - dist) * 0.52;
                            let ux = if dist > 0.002 {
                                vx / dist
                            } else if i % 2 == 0 {
                                0.7
                            } else {
                                -0.7
                            };
                            let uy = if dist > 0.002 {
                                vy / dist
                            } else if j % 2 == 0 {
                                0.7
                            } else {
                                -0.7
                            };
                            xs[i] -= ux * push;
                            ys[i] -= uy * push;
                            xs[j] += ux * push;
                            ys[j] += uy * push;
                            moved = true;
                        }
                    }
                }
            }
        }
        if !moved {
            break;
        }
    }
}

pub fn compute_structural_layout_native(req: &StructuralLayoutRequest) -> StructuralLayoutResult {
    let t0 = Instant::now();
    let n = req.node_count;
    let cx = req.width * 0.5;
    let cy = req.height * 0.5;
    if n == 0 {
        return StructuralLayoutResult {
            xs: Vec::new(),
            ys: Vec::new(),
            tiers: Vec::new(),
            parents: Vec::new(),
            roots: Vec::new(),
            authority: Vec::new(),
            child_counts: Vec::new(),
            rings: Vec::new(),
            tier_bands: Vec::new(),
            clusters: Vec::new(),
            elapsed_ms: 0.0,
        };
    }

    let mut adj: Vec<Vec<usize>> = vec![Vec::new(); n];
    let mut in_deg = vec![0usize; n];
    let mut out_deg = vec![0usize; n];
    let m = req.edge_src.len().min(req.edge_dst.len());
    for i in 0..m {
        let u = req.edge_src[i];
        let v = req.edge_dst[i];
        if u < n && v < n && u != v {
            adj[u].push(v);
            adj[v].push(u);
            out_deg[u] += 1;
            in_deg[v] += 1;
        }
    }

    let mut degrees = vec![0usize; n];
    let mut authority = vec![0.0f32; n];
    for i in 0..n {
        let tot = in_deg[i] + out_deg[i];
        degrees[i] = tot;
        let kind_bonus = if req.node_kinds.get(i).copied().unwrap_or(0) == 1 {
            1.6
        } else {
            0.0
        };
        authority[i] = (in_deg[i] as f32) * 1.45 + (tot as f32) * 0.65 + kind_bonus;
    }

    // BFS structural hierarchy per connected component (or anchored at center_idx)
    let mut tiers = vec![-1i32; n];
    let mut parents = vec![-1i32; n];
    let mut roots = vec![-1i32; n];
    let mut child_counts = vec![0usize; n];
    let mut visited = vec![false; n];
    let mut queue = VecDeque::with_capacity(n.min(4096));

    let run_bfs = |start: usize,
                   visited: &mut [bool],
                   tiers: &mut [i32],
                   parents: &mut [i32],
                   roots: &mut [i32],
                   child_counts: &mut [usize],
                   queue: &mut VecDeque<usize>| {
        visited[start] = true;
        tiers[start] = 0;
        roots[start] = start as i32;
        queue.clear();
        queue.push_back(start);
        while let Some(u) = queue.pop_front() {
            let next_t = tiers[u] + 1;
            for &v in &adj[u] {
                if !visited[v] {
                    visited[v] = true;
                    tiers[v] = next_t;
                    parents[v] = u as i32;
                    roots[v] = start as i32;
                    child_counts[u] += 1;
                    queue.push_back(v);
                }
            }
        }
    };

    if req.center_idx >= 0 && (req.center_idx as usize) < n && degrees[req.center_idx as usize] > 0 {
        run_bfs(
            req.center_idx as usize,
            &mut visited,
            &mut tiers,
            &mut parents,
            &mut roots,
            &mut child_counts,
            &mut queue,
        );
    }

    let mut order: Vec<usize> = (0..n).collect();
    order.sort_by(|&a, &b| {
        authority[b]
            .partial_cmp(&authority[a])
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    for &i in &order {
        if visited[i] || degrees[i] == 0 {
            continue;
        }
        run_bfs(
            i,
            &mut visited,
            &mut tiers,
            &mut parents,
            &mut roots,
            &mut child_counts,
            &mut queue,
        );
    }

    let mut xs = vec![cx; n];
    let mut ys = vec![cy; n];
    let mut rings = Vec::new();
    let mut tier_bands = Vec::new();
    let mut clusters = Vec::new();
    const GOLDEN_ANGLE: f32 = 2.3999632;

    if req.kind == "radial" {
        let mut groups: HashMap<i32, Vec<usize>> = HashMap::new();
        let mut isolated = Vec::new();
        let mut max_tier = 0i32;
        for (i, &tier) in tiers.iter().enumerate().take(n) {
            if tier < 0 {
                isolated.push(i);
            } else {
                max_tier = max_tier.max(tier);
                groups.entry(tier).or_default().push(i);
            }
        }
        let mut angle_of = vec![0.0f32; n];
        let mut prev_r = 0.0f32;
        if let Some(mut roots_arr) = groups.remove(&0) {
            roots_arr.sort_by(|&a, &b| {
                authority[b]
                    .partial_cmp(&authority[a])
                    .unwrap_or(std::cmp::Ordering::Equal)
            });
            if roots_arr.len() == 1 {
                let id = roots_arr[0];
                xs[id] = cx;
                ys[id] = cy;
                angle_of[id] = 0.0;
                rings.push(NativeRingMeta {
                    tier: 0,
                    radius: 52.0,
                    count: 1,
                    isolated: false,
                });
                prev_r = 52.0;
            } else if !roots_arr.is_empty() {
                let len_f = roots_arr.len() as f32;
                let r0 = (len_f * 105.0 / std::f32::consts::TAU).max(95.0);
                for (i, &id) in roots_arr.iter().enumerate() {
                    let a = (i as f32 / len_f) * std::f32::consts::TAU - std::f32::consts::FRAC_PI_2;
                    xs[id] = cx + a.cos() * r0;
                    ys[id] = cy + a.sin() * r0;
                    angle_of[id] = a;
                }
                rings.push(NativeRingMeta {
                    tier: 0,
                    radius: r0,
                    count: roots_arr.len(),
                    isolated: false,
                });
                prev_r = r0;
            }
        }

        for t_idx in 1..=max_tier {
            let Some(mut arr) = groups.remove(&t_idx) else {
                continue;
            };
            if arr.is_empty() {
                continue;
            }
            arr.sort_by(|&a, &b| {
                let aa = if parents[a] >= 0 {
                    angle_of[parents[a] as usize]
                } else {
                    0.0
                };
                let ab = if parents[b] >= 0 {
                    angle_of[parents[b] as usize]
                } else {
                    0.0
                };
                if (aa - ab).abs() > 1e-4 {
                    aa.partial_cmp(&ab).unwrap_or(std::cmp::Ordering::Equal)
                } else {
                    authority[b]
                        .partial_cmp(&authority[a])
                        .unwrap_or(std::cmp::Ordering::Equal)
                }
            });
            let len_f = arr.len() as f32;
            let r = (prev_r + 145.0).max(len_f * 100.0 / std::f32::consts::TAU);
            for (i, &id) in arr.iter().enumerate() {
                let a = (i as f32 / len_f) * std::f32::consts::TAU;
                xs[id] = cx + a.cos() * r;
                ys[id] = cy + a.sin() * r;
                angle_of[id] = a;
            }
            rings.push(NativeRingMeta {
                tier: t_idx,
                radius: r,
                count: arr.len(),
                isolated: false,
            });
            prev_r = r;
        }

        if !isolated.is_empty() {
            let len_f = isolated.len() as f32;
            let r_iso = (prev_r + 165.0).max(len_f * 90.0 / std::f32::consts::TAU);
            for (i, &id) in isolated.iter().enumerate() {
                let a = (i as f32 / len_f) * std::f32::consts::TAU - std::f32::consts::FRAC_PI_2;
                xs[id] = cx + a.cos() * r_iso;
                ys[id] = cy + a.sin() * r_iso;
            }
            rings.push(NativeRingMeta {
                tier: max_tier + 1,
                radius: r_iso,
                count: isolated.len(),
                isolated: true,
            });
        }
    } else if req.kind == "hierarchical" {
        let mut groups: HashMap<i32, Vec<usize>> = HashMap::new();
        let mut isolated = Vec::new();
        let mut max_tier = 0i32;
        for (i, &tier) in tiers.iter().enumerate().take(n) {
            if tier < 0 {
                isolated.push(i);
            } else {
                max_tier = max_tier.max(tier);
                groups.entry(tier).or_default().push(i);
            }
        }
        let col_gap = 135.0f32;
        let row_gap = 165.0f32;
        let mut active_levels: Vec<i32> = groups.keys().copied().collect();
        active_levels.sort_unstable();
        let total_rows = active_levels.len() + usize::from(!isolated.is_empty());
        let start_y = cy - ((total_rows.max(1) - 1) as f32 * row_gap) * 0.5;

        for (row_idx, &tier) in active_levels.iter().enumerate() {
            let arr = groups.get_mut(&tier).unwrap();
            arr.sort_by(|&a, &b| {
                authority[b]
                    .partial_cmp(&authority[a])
                    .unwrap_or(std::cmp::Ordering::Equal)
            });
            let row_w = (arr.len().saturating_sub(1)) as f32 * col_gap;
            let y = start_y + row_idx as f32 * row_gap;
            for (i, &id) in arr.iter().enumerate() {
                xs[id] = cx - row_w * 0.5 + i as f32 * col_gap;
                ys[id] = y;
            }
        }

        // Two-pass barycenter sweep minimizing edge crossings
        for _ in 0..2 {
            for (r, &tier) in active_levels.iter().enumerate().skip(1) {
                let arr = groups.get_mut(&tier).unwrap();
                arr.sort_by(|&a, &b| {
                    let bary = |node: usize| -> f32 {
                        let p = parents[node];
                        if p >= 0 {
                            return xs[p as usize];
                        }
                        if adj[node].is_empty() {
                            return xs[node];
                        }
                        let sum: f32 = adj[node].iter().map(|&nb| xs[nb]).sum();
                        sum / adj[node].len() as f32
                    };
                    bary(a)
                        .partial_cmp(&bary(b))
                        .unwrap_or(std::cmp::Ordering::Equal)
                });
                let row_w = (arr.len().saturating_sub(1)) as f32 * col_gap;
                let y = start_y + r as f32 * row_gap;
                for (i, &id) in arr.iter().enumerate() {
                    xs[id] = cx - row_w * 0.5 + i as f32 * col_gap;
                    ys[id] = y;
                }
            }
        }

        for (row_idx, &tier) in active_levels.iter().enumerate() {
            let arr = &groups[&tier];
            let y = start_y + row_idx as f32 * row_gap;
            let mut min_x = f32::INFINITY;
            let mut max_x = f32::NEG_INFINITY;
            for &id in arr {
                min_x = min_x.min(xs[id]);
                max_x = max_x.max(xs[id]);
            }
            tier_bands.push(NativeTierBandMeta {
                tier,
                y,
                count: arr.len(),
                min_x: min_x - 70.0,
                max_x: max_x + 70.0,
                isolated: false,
            });
        }

        if !isolated.is_empty() {
            let cols = (((isolated.len() * 2) as f32).sqrt().ceil() as usize).clamp(4, 12);
            let iso_start_y = start_y + active_levels.len() as f32 * row_gap + 30.0;
            let grid_w = (isolated.len().min(cols).saturating_sub(1)) as f32 * col_gap;
            for (i, &id) in isolated.iter().enumerate() {
                let row = i / cols;
                let col = i % cols;
                xs[id] = cx - grid_w * 0.5 + col as f32 * col_gap;
                ys[id] = iso_start_y + row as f32 * 105.0;
            }
            tier_bands.push(NativeTierBandMeta {
                tier: max_tier + 1,
                y: iso_start_y,
                count: isolated.len(),
                min_x: cx - grid_w * 0.5 - 70.0,
                max_x: cx + grid_w * 0.5 + 70.0,
                isolated: true,
            });
        }
    } else {
        // "clustered": non-overlapping golden-spiral community islands + spatial overlap relaxation
        let mut by_comm: HashMap<i32, Vec<usize>> = HashMap::new();
        for i in 0..n {
            let cid = req.community_ids.get(i).copied().unwrap_or(0);
            by_comm.entry(cid).or_default().push(i);
        }
        let mut entries: Vec<(i32, Vec<usize>)> = by_comm.into_iter().collect();
        entries.sort_by_key(|b| std::cmp::Reverse(b.1.len()));

        let mut centers: Vec<(f32, f32, f32)> = Vec::with_capacity(entries.len());
        for (ci, (_cid, arr)) in entries.iter().enumerate() {
            let r = if arr.len() == 1 {
                58.0
            } else {
                (62.0 + (arr.len() as f32).sqrt() * 52.0).max(105.0)
            };
            if ci == 0 {
                centers.push((cx, cy, r));
                continue;
            }
            let mut best_x = cx;
            let mut best_y = cy;
            let step = r + 140.0;
            let mut found = false;
            for k in 0..280usize {
                let a = k as f32 * GOLDEN_ANGLE + ci as f32 * 0.5;
                let dist = step + (k as f32).sqrt() * 58.0;
                let tx = cx + a.cos() * dist;
                let ty = cy + a.sin() * dist;
                let mut ok = true;
                for &(ox, oy, orad) in &centers {
                    let min_d = r + orad + 140.0;
                    let dx = tx - ox;
                    let dy = ty - oy;
                    if dx * dx + dy * dy < min_d * min_d {
                        ok = false;
                        break;
                    }
                }
                if ok {
                    best_x = tx;
                    best_y = ty;
                    found = true;
                    break;
                }
            }
            if !found {
                let a = ci as f32 * GOLDEN_ANGLE;
                let dist = (centers[0].2 + r + 160.0) * ((ci + 1) as f32).sqrt();
                best_x = cx + a.cos() * dist;
                best_y = cy + a.sin() * dist;
            }
            centers.push((best_x, best_y, r));
        }

        for (ci, (cid, arr)) in entries.iter_mut().enumerate() {
            let (ccx, ccy, ccr) = centers[ci];
            arr.sort_by(|&a, &b| {
                authority[b]
                    .partial_cmp(&authority[a])
                    .unwrap_or(std::cmp::Ordering::Equal)
            });
            let hub = arr[0];
            xs[hub] = ccx;
            ys[hub] = ccy;
            if arr.len() > 1 && arr.len() <= 7 {
                let ring_r = (68.0 + arr.len() as f32 * 11.0).clamp(92.0, 135.0);
                let denom = (arr.len() - 1) as f32;
                for (i, &id) in arr.iter().enumerate().skip(1) {
                    let a = ((i - 1) as f32 / denom) * std::f32::consts::TAU
                        - std::f32::consts::FRAC_PI_2;
                    xs[id] = ccx + a.cos() * ring_r;
                    ys[id] = ccy + a.sin() * ring_r;
                }
            } else if arr.len() > 7 {
                for (i, &id) in arr.iter().enumerate().skip(1) {
                    let rr = (54.0 * ((i as f32) + 0.8).sqrt()).max(82.0);
                    let a = i as f32 * GOLDEN_ANGLE;
                    xs[id] = ccx + a.cos() * rr;
                    ys[id] = ccy + a.sin() * rr;
                }
            }
            clusters.push(NativeClusterMeta {
                id: *cid,
                cx: ccx,
                cy: ccy,
                radius: ccr,
                hub_idx: hub,
                count: arr.len(),
            });
        }

        resolve_overlaps_2d_native(&mut xs, &mut ys, &req.node_kinds, &degrees, 46.0, 8);
    }

    StructuralLayoutResult {
        xs,
        ys,
        tiers,
        parents,
        roots,
        authority,
        child_counts,
        rings,
        tier_bands,
        clusters,
        elapsed_ms: t0.elapsed().as_secs_f64() * 1000.0,
    }
}

// ============================================================================
// 6. Native Rust Transitive Card-Link Network & Sugiyama Flow Solver
// ============================================================================

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CardNetworkRequest {
    pub node_count: usize,
    #[serde(default)]
    pub edge_src: Vec<usize>,
    #[serde(default)]
    pub edge_dst: Vec<usize>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CardNetworkReport {
    pub components: Vec<Vec<usize>>,
    pub component_by_node: Vec<usize>,
    pub in_degree: Vec<usize>,
    pub out_degree: Vec<usize>,
    pub root_indices: Vec<usize>,
    pub has_cycle: bool,
    pub pos_x: Vec<f32>,
    pub pos_y: Vec<f32>,
    pub elapsed_ms: f64,
}

pub fn analyze_card_network_native(req: &CardNetworkRequest) -> CardNetworkReport {
    let t0 = Instant::now();
    let n = req.node_count;
    if n == 0 {
        return CardNetworkReport {
            components: Vec::new(),
            component_by_node: Vec::new(),
            in_degree: Vec::new(),
            out_degree: Vec::new(),
            root_indices: Vec::new(),
            has_cycle: false,
            pos_x: Vec::new(),
            pos_y: Vec::new(),
            elapsed_ms: 0.0,
        };
    }

    let mut undirected: Vec<Vec<usize>> = vec![Vec::new(); n];
    let mut directed: Vec<Vec<usize>> = vec![Vec::new(); n];
    let mut in_deg = vec![0usize; n];
    let mut out_deg = vec![0usize; n];

    let m = req.edge_src.len().min(req.edge_dst.len());
    for i in 0..m {
        let u = req.edge_src[i];
        let v = req.edge_dst[i];
        if u < n && v < n && u != v {
            undirected[u].push(v);
            undirected[v].push(u);
            directed[u].push(v);
            out_deg[u] += 1;
            in_deg[v] += 1;
        }
    }

    // 1. Transitive connected components (e.g. A->B, B->{C,D,E,F,G} puts all 7 cards in 1 cluster)
    let mut component_by_node = vec![usize::MAX; n];
    let mut components: Vec<Vec<usize>> = Vec::new();
    let mut q = VecDeque::new();
    for start in 0..n {
        if component_by_node[start] != usize::MAX {
            continue;
        }
        let cid = components.len();
        let mut comp = Vec::new();
        component_by_node[start] = cid;
        q.push_back(start);
        while let Some(u) = q.pop_front() {
            comp.push(u);
            for &v in &undirected[u] {
                if component_by_node[v] == usize::MAX {
                    component_by_node[v] = cid;
                    q.push_back(v);
                }
            }
        }
        components.push(comp);
    }

    // 2. Kahn's topological sort for cycle detection + hierarchical depth layers
    let mut rem_in = in_deg.clone();
    let mut topo_q = VecDeque::new();
    let mut layer = vec![0usize; n];
    let mut root_indices = Vec::new();
    for i in 0..n {
        if rem_in[i] == 0 {
            topo_q.push_back(i);
            if out_deg[i] > 0 || in_deg[i] == 0 {
                root_indices.push(i);
            }
        }
    }
    let mut visited_topo = 0usize;
    while let Some(u) = topo_q.pop_front() {
        visited_topo += 1;
        for &v in &directed[u] {
            layer[v] = layer[v].max(layer[u] + 1);
            rem_in[v] = rem_in[v].saturating_sub(1);
            if rem_in[v] == 0 {
                topo_q.push_back(v);
            }
        }
    }
    let has_cycle = visited_topo < n;

    // 3. Clean Sugiyama grid coordinates per connected component
    let mut pos_x = vec![0.0f32; n];
    let mut pos_y = vec![0.0f32; n];
    let card_dx = 320.0f32;
    let card_dy = 210.0f32;
    let mut y_cursor = 48.0f32;
    for comp in &components {
        let mut by_layer: HashMap<usize, Vec<usize>> = HashMap::new();
        for &idx in comp {
            by_layer.entry(layer[idx]).or_default().push(idx);
        }
        let mut layers_sorted: Vec<usize> = by_layer.keys().copied().collect();
        layers_sorted.sort_unstable();
        let mut max_rows = 1usize;
        for (col_idx, l) in layers_sorted.iter().enumerate() {
            let nodes_in_col = &by_layer[l];
            max_rows = max_rows.max(nodes_in_col.len());
            for (row_idx, &id) in nodes_in_col.iter().enumerate() {
                pos_x[id] = 48.0 + col_idx as f32 * card_dx;
                pos_y[id] = y_cursor + row_idx as f32 * card_dy;
            }
        }
        y_cursor += max_rows as f32 * card_dy + 96.0;
    }

    CardNetworkReport {
        components,
        component_by_node,
        in_degree: in_deg,
        out_degree: out_deg,
        root_indices,
        has_cycle,
        pos_x,
        pos_y,
        elapsed_ms: t0.elapsed().as_secs_f64() * 1000.0,
    }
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

    #[test]
    fn structural_layouts_handle_10000_nodes_in_milliseconds() {
        let n = 10_000usize;
        let edge_src: Vec<usize> = (0..n - 1).map(|i| i / 3).collect();
        let edge_dst: Vec<usize> = (1..n).collect();
        let node_kinds = vec![0u8; n];
        let community_ids: Vec<i32> = (0..n).map(|i| (i % 16) as i32).collect();

        for kind in ["radial", "hierarchical", "clustered"] {
            let res = compute_structural_layout_native(&StructuralLayoutRequest {
                kind: kind.into(),
                node_count: n,
                node_kinds: node_kinds.clone(),
                edge_src: edge_src.clone(),
                edge_dst: edge_dst.clone(),
                community_ids: community_ids.clone(),
                center_idx: 0,
                width: 1440.0,
                height: 900.0,
            });
            assert_eq!(res.xs.len(), n);
            assert_eq!(res.ys.len(), n);
            assert!(res.xs.iter().all(|v| v.is_finite()));
            assert!(res.ys.iter().all(|v| v.is_finite()));
            println!("[RUST 10K STRUCTURAL LAYOUT] kind={kind} elapsed={:.2}ms", res.elapsed_ms);
            assert!(res.elapsed_ms < 500.0, "10k {kind} layout too slow: {:.2}ms", res.elapsed_ms);
        }
    }

    #[test]
    fn card_network_groups_transitive_7_card_chain_cleanly() {
        // Card 0 -> Card 1, Card 1 -> {2,3,4,5,6} => all 7 cards belong to 1 transitive component!
        let rep = analyze_card_network_native(&CardNetworkRequest {
            node_count: 8,
            edge_src: vec![0, 1, 1, 1, 1, 1],
            edge_dst: vec![1, 2, 3, 4, 5, 6],
        });
        assert!(!rep.has_cycle);
        assert_eq!(rep.components.len(), 2); // 7-card chain + 1 isolated card #7
        let chain_cid = rep.component_by_node[0];
        for i in 0..7 {
            assert_eq!(rep.component_by_node[i], chain_cid);
        }
        assert_ne!(rep.component_by_node[7], chain_cid);
        assert!(rep.pos_x[2] > rep.pos_x[1] && rep.pos_x[1] > rep.pos_x[0]);
    }
}
