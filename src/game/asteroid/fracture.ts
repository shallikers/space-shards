import { ShapeUtils, Vector2 } from 'three';
import { SeededRandom } from '../../core/random';
import type { Face, RockShape, Vec3 } from './rockShape';

/**
 * Breaking rocks, as plain geometry with no drawing.
 *
 * A rock is cut along a rough surface: a flat sheet, bent up and down at the
 * corners of a grid, so it is irregular rather than smooth. The grid's
 * spacing matches the size of the rock's own triangles. Every triangle of the
 * rock goes to one side of the sheet or the other; triangles the sheet passes
 * through are split along it. The part of the sheet inside the rock is then
 * filled with triangles and becomes the broken face of both pieces, facing
 * opposite ways. So the pieces fit back together exactly, and each is a
 * closed solid.
 */

/** How the broken surfaces look. */
export interface BreakSettings {
  /** The distance between the corners of a broken surface, as a share of the rock's average edge length. */
  readonly spacing: number;
  /** How far each corner of a broken surface may stand out from flat, as a share of the spacing. */
  readonly roughness: number;
}

/** A rough sheet to cut along. */
interface CutSheet {
  readonly origin: Vec3;
  readonly normal: Vec3;
  readonly u: Vec3;
  readonly v: Vec3;
  readonly spacing: number;
  readonly roughness: number;
  readonly random: SeededRandom;
  /** Each grid corner's height off the flat sheet and its sideways nudge, made as first needed. */
  readonly corners: Map<string, { height: number; du: number; dv: number }>;
}

function makeSheet(origin: Vec3, normal: Vec3, spacing: number, roughness: number, random: SeededRandom): CutSheet {
  const n = normalise(normal);
  // Any direction not along the normal gives a pair of directions across the sheet.
  const helper: Vec3 = Math.abs(n[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
  const u = normalise(cross(n, helper));
  const v = cross(n, u);
  return { origin, normal: n, u, v, spacing, roughness, random, corners: new Map() };
}

function sheetCorner(sheet: CutSheet, i: number, j: number): { height: number; du: number; dv: number } {
  const key = `${i},${j}`;
  let corner = sheet.corners.get(key);
  if (!corner) {
    const { random, spacing, roughness } = sheet;
    corner = {
      height: random.range(-1, 1) * roughness * spacing,
      du: random.range(-0.3, 0.3) * spacing,
      dv: random.range(-0.3, 0.3) * spacing,
    };
    sheet.corners.set(key, corner);
  }
  return corner;
}

/** The sheet's height off flat at a point across it, blended from the four grid corners round it. */
function sheetHeight(sheet: CutSheet, a: number, b: number): number {
  const fa = a / sheet.spacing;
  const fb = b / sheet.spacing;
  const i = Math.floor(fa);
  const j = Math.floor(fb);
  const s = fa - i;
  const t = fb - j;
  const h00 = sheetCorner(sheet, i, j).height;
  const h10 = sheetCorner(sheet, i + 1, j).height;
  const h01 = sheetCorner(sheet, i, j + 1).height;
  const h11 = sheetCorner(sheet, i + 1, j + 1).height;
  return (h00 * (1 - s) + h10 * s) * (1 - t) + (h01 * (1 - s) + h11 * s) * t;
}

/** How far a point is in front of the sheet: positive in front, negative behind. */
function sideOf(sheet: CutSheet, p: Vec3): number {
  const d = subtract(p, sheet.origin);
  return dot(d, sheet.normal) - sheetHeight(sheet, dot(d, sheet.u), dot(d, sheet.v));
}

/** The point on the sheet at a place across it. */
function sheetPoint(sheet: CutSheet, a: number, b: number): Vec3 {
  const h = sheetHeight(sheet, a, b);
  const { origin: o, u, v, normal: n } = sheet;
  return [o[0] + u[0] * a + v[0] * b + n[0] * h, o[1] + u[1] * a + v[1] * b + n[1] * h, o[2] + u[2] * a + v[2] * b + n[2] * h];
}

/**
 * Cut a shape in two along a sheet. Returns the piece in front of the sheet
 * and the piece behind it, or null if this sheet cannot cut it cleanly, for
 * example if it misses the rock or crosses it in more than one place. The
 * new broken faces are marked as broken at the given time.
 */
function cut(shape: RockShape, sheet: CutSheet, at: number): [RockShape, RockShape] | null {
  const points: Vec3[] = [...shape.vertices];
  const side = points.map((p) => {
    const g = sideOf(sheet, p);
    // A corner exactly on the sheet counts as in front, so no edge is cut at an end.
    return g === 0 ? 1e-9 : g;
  });
  if (side.every((g) => g > 0) || side.every((g) => g < 0)) return null;

  // The point where the sheet crosses each cut edge, shared by both triangles on that edge.
  const crossings = new Map<string, number>();
  const crossing = (a: number, b: number): number => {
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    const known = crossings.get(key);
    if (known !== undefined) return known;
    const [inFront, behind] = (side[a] ?? 0) > 0 ? [a, b] : [b, a];
    let low = vertex(points, inFront);
    let high = vertex(points, behind);
    for (let k = 0; k < 30; k++) {
      const middle = lerp(low, high, 0.5);
      if (sideOf(sheet, middle) > 0) low = middle;
      else high = middle;
    }
    points.push(lerp(low, high, 0.5));
    crossings.set(key, points.length - 1);
    return points.length - 1;
  };

  type Part = { faces: Face[]; shades: number[]; brokenAt: number[]; heatedAt: number[] };
  const front: Part = { faces: [], shades: [], brokenAt: [], heatedAt: [] };
  const back: Part = { faces: [], shades: [], brokenAt: [], heatedAt: [] };
  // The front piece's open edges, along the cut, each from its start corner to its end.
  const openEdges = new Map<number, number>();

  shape.faces.forEach((face, f) => {
    const shade = shape.shades[f] ?? 0;
    const broken = shape.brokenAt[f] ?? 0;
    const heated = shape.heatedAt[f] ?? 0;
    const add = (part: Part, ...faces: Face[]): void => {
      for (const one of faces) {
        part.faces.push(one);
        part.shades.push(shade);
        part.brokenAt.push(broken);
        part.heatedAt.push(heated);
      }
    };
    const inFront = face.map((i) => (side[i] ?? 0) > 0);
    if (inFront.every(Boolean)) return add(front, face);
    if (!inFront.some(Boolean)) return add(back, face);
    // Turn the triangle round so the corner alone on its side comes first, keeping the winding.
    const lone = inFront[0] === inFront[1] ? 2 : inFront[0] === inFront[2] ? 1 : 0;
    const l = face[lone] ?? 0;
    const p = face[(lone + 1) % 3] ?? 0;
    const q = face[(lone + 2) % 3] ?? 0;
    const lp = crossing(l, p);
    const ql = crossing(q, l);
    const loneInFront = inFront[lone] ?? false;
    add(loneInFront ? front : back, [l, lp, ql]);
    add(loneInFront ? back : front, [lp, p, q], [lp, q, ql]);
    const [from, to] = loneInFront ? [lp, ql] : [ql, lp];
    if (openEdges.has(from)) return;
    openEdges.set(from, to);
  });

  // The cut must be one closed loop round the rock.
  const loop = chainLoop(openEdges);
  if (!loop) return null;

  // Fill the loop with triangles across the sheet.
  const capFaces = fillLoop(sheet, points, loop);
  if (!capFaces) return null;
  for (const [a, b, c] of capFaces) {
    // The faces wind to face out of the back piece; the front piece gets them turned over.
    back.faces.push([a, b, c]);
    front.faces.push([a, c, b]);
    const shade = sheet.random.range(-1, 1);
    back.shades.push(shade);
    front.shades.push(shade);
    back.brokenAt.push(at);
    front.brokenAt.push(at);
    back.heatedAt.push(at);
    front.heatedAt.push(at);
  }

  const pieces = [front, back].map((part) => compact(shape.seed, points, part));
  const [a, b] = pieces;
  if (!a || !b || !isClosed(a) || !isClosed(b) || volumeOf(a) <= 0 || volumeOf(b) <= 0) return null;
  return [a, b];
}

/** Join the open edges into a single loop, or null if they form more than one, or do not close. */
function chainLoop(edges: Map<number, number>): number[] | null {
  const first = edges.keys().next();
  if (first.done) return null;
  const loop: number[] = [first.value];
  for (let at = edges.get(first.value); at !== first.value; at = edges.get(at)) {
    if (at === undefined || loop.length > edges.size) return null;
    loop.push(at);
  }
  return loop.length === edges.size ? loop : null;
}

/**
 * Fill a loop on the sheet with triangles about the sheet's spacing across.
 * The loop is flattened onto the sheet and cut into triangles. Grid corners
 * inside it are then added one at a time, and the triangles are turned to
 * stay as even as they can, without changing the loop's own edges. Returns
 * triangles winding the way the loop goes round, or null if the loop folds
 * over itself on the sheet.
 */
function fillLoop(sheet: CutSheet, points: Vec3[], loop: number[]): Face[] | null {
  const flat = loop.map((i) => {
    const d = subtract(vertex(points, i), sheet.origin);
    return { a: dot(d, sheet.u), b: dot(d, sheet.v) };
  });
  if (signedArea(flat) <= 0) return null;
  const n = flat.length;
  // Indices below n are the loop's corners; above, the new corners inside it.
  const where = [...flat];
  const triangles: [number, number, number][] = [];
  for (const [i, j, k] of ShapeUtils.triangulateShape(flat.map(({ a, b }) => new Vector2(a, b)), [])) {
    const t: [number, number, number] = [i ?? 0, j ?? 0, k ?? 0];
    triangles.push(orient2(where, t) > 0 ? t : [t[0], t[2], t[1]]);
  }
  if (triangles.length !== n - 2) return null;
  let total = 0;
  for (const t of triangles) total += orient2(where, t);
  if (Math.abs(total - signedArea(flat) * 2) > 1e-6 * Math.max(1, total)) return null;

  const fixed = new Set<string>();
  for (let i = 0; i < n; i++) fixed.add(edgeKey(i, (i + 1) % n));

  // Grid corners well inside the loop.
  const { spacing } = sheet;
  const lowA = Math.floor(Math.min(...flat.map((p) => p.a)) / spacing);
  const highA = Math.ceil(Math.max(...flat.map((p) => p.a)) / spacing);
  const lowB = Math.floor(Math.min(...flat.map((p) => p.b)) / spacing);
  const highB = Math.ceil(Math.max(...flat.map((p) => p.b)) / spacing);
  for (let i = lowA; i <= highA; i++) {
    for (let j = lowB; j <= highB; j++) {
      const corner = sheetCorner(sheet, i, j);
      const p = { a: i * spacing + corner.du, b: j * spacing + corner.dv };
      if (!insidePolygon(flat, p) || distanceToPolygon(flat, p) < spacing * 0.45) continue;
      where.push(p);
      insertPoint(where, triangles, fixed, where.length - 1);
    }
  }

  // Lift the new corners onto the sheet.
  const index = where.map((p, i) => {
    if (i < n) return loop[i] ?? 0;
    points.push(sheetPoint(sheet, p.a, p.b));
    return points.length - 1;
  });
  return triangles.map(([i, j, k]) => [index[i] ?? 0, index[j] ?? 0, index[k] ?? 0]);
}

type Flat = { a: number; b: number };

/** Add a point inside the triangles, then turn edges until every triangle is as even as it can be. */
function insertPoint(where: Flat[], triangles: [number, number, number][], fixed: Set<string>, k: number): void {
  const p = where[k];
  if (!p) return;
  const t = triangles.findIndex(([i, j, l]) =>
    orient2(where, [i, j, k]) > 0 && orient2(where, [j, l, k]) > 0 && orient2(where, [l, i, k]) > 0);
  if (t < 0) return;
  const [i, j, l] = triangles[t] ?? [0, 0, 0];
  triangles.splice(t, 1, [i, j, k], [j, l, k], [l, i, k]);
  const check: [number, number][] = [[i, j], [j, l], [l, i]];
  for (let guard = 0; check.length > 0 && guard < 1000; guard++) {
    const [a, b] = check.pop() ?? [0, 0];
    if (fixed.has(edgeKey(a, b))) continue;
    const mine = triangles.findIndex((tri) => hasEdge(tri, a, b) && tri.includes(k));
    const theirs = triangles.findIndex((tri) => hasEdge(tri, b, a));
    if (mine < 0 || theirs < 0) continue;
    const other = triangles[theirs]?.find((v) => v !== a && v !== b);
    if (other === undefined || !inCircle(where, a, b, k, other)) continue;
    triangles[mine] = [k, a, other];
    triangles[theirs] = [k, other, b];
    check.push([a, other], [other, b]);
  }
}

/** Whether a triangle has the edge from a to b, in that direction. */
function hasEdge(tri: readonly number[], a: number, b: number): boolean {
  const i = tri.indexOf(a);
  return i >= 0 && tri[(i + 1) % 3] === b;
}

/** Whether d lies inside the circle through a, b and c, which go anticlockwise. */
function inCircle(where: Flat[], a: number, b: number, c: number, d: number): boolean {
  const pa = where[a];
  const pb = where[b];
  const pc = where[c];
  const pd = where[d];
  if (!pa || !pb || !pc || !pd) return false;
  const ax = pa.a - pd.a, ay = pa.b - pd.b;
  const bx = pb.a - pd.a, by = pb.b - pd.b;
  const cx = pc.a - pd.a, cy = pc.b - pd.b;
  const det = (ax * ax + ay * ay) * (bx * cy - cx * by) - (bx * bx + by * by) * (ax * cy - cx * ay) + (cx * cx + cy * cy) * (ax * by - bx * ay);
  return det > 1e-12;
}

function orient2(where: Flat[], [i, j, k]: readonly [number, number, number]): number {
  const a = where[i];
  const b = where[j];
  const c = where[k];
  if (!a || !b || !c) return 0;
  return (b.a - a.a) * (c.b - a.b) - (b.b - a.b) * (c.a - a.a);
}

function signedArea(polygon: Flat[]): number {
  let area = 0;
  polygon.forEach((p, i) => {
    const q = polygon[(i + 1) % polygon.length] ?? p;
    area += p.a * q.b - q.a * p.b;
  });
  return area / 2;
}

function insidePolygon(polygon: Flat[], p: Flat): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (!a || !b) continue;
    if (a.b > p.b !== b.b > p.b && p.a < ((b.a - a.a) * (p.b - a.b)) / (b.b - a.b) + a.a) inside = !inside;
  }
  return inside;
}

function distanceToPolygon(polygon: Flat[], p: Flat): number {
  let nearest = Infinity;
  polygon.forEach((a, i) => {
    const b = polygon[(i + 1) % polygon.length] ?? a;
    const ea = b.a - a.a;
    const eb = b.b - a.b;
    const length = ea * ea + eb * eb;
    const t = length > 0 ? Math.min(1, Math.max(0, ((p.a - a.a) * ea + (p.b - a.b) * eb) / length)) : 0;
    nearest = Math.min(nearest, Math.hypot(p.a - (a.a + ea * t), p.b - (a.b + eb * t)));
  });
  return nearest;
}

function edgeKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

/** Keep only the corners a piece uses, numbered afresh. */
function compact(seed: number, points: Vec3[], part: { faces: Face[]; shades: number[]; brokenAt: number[]; heatedAt: number[] }): RockShape {
  const renumber = new Map<number, number>();
  const vertices: Vec3[] = [];
  const faces = part.faces.map((face) => face.map((i) => {
    let j = renumber.get(i);
    if (j === undefined) {
      j = vertices.length;
      vertices.push(vertex(points, i));
      renumber.set(i, j);
    }
    return j;
  }) as unknown as Face);
  return { seed, vertices, faces, shades: part.shades, brokenAt: part.brokenAt, heatedAt: part.heatedAt };
}

/** Whether a shape is a closed solid: every edge is shared by exactly two faces, one each way. */
export function isClosed(shape: RockShape): boolean {
  const edges = new Map<string, number>();
  for (const face of shape.faces) {
    for (let k = 0; k < 3; k++) {
      const key = `${face[k]}>${face[(k + 1) % 3]}`;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  for (const [key, count] of edges) {
    const [a, b] = key.split('>');
    if (count !== 1 || edges.get(`${b}>${a}`) !== 1) return false;
  }
  return edges.size > 0;
}

/** The volume a closed shape holds. */
export function volumeOf(shape: RockShape): number {
  let volume = 0;
  for (const [i, j, k] of shape.faces) {
    volume += dot(vertex(shape.vertices, i), cross(vertex(shape.vertices, j), vertex(shape.vertices, k))) / 6;
  }
  return volume;
}

/** The middle of a closed shape's bulk: where it balances. */
export function centreOf(shape: RockShape): Vec3 {
  let volume = 0;
  const sum = [0, 0, 0];
  for (const [i, j, k] of shape.faces) {
    const a = vertex(shape.vertices, i);
    const b = vertex(shape.vertices, j);
    const c = vertex(shape.vertices, k);
    const v = dot(a, cross(b, c)) / 6;
    volume += v;
    for (let axis = 0; axis < 3; axis++) sum[axis] = (sum[axis] ?? 0) + (v * ((a[axis] ?? 0) + (b[axis] ?? 0) + (c[axis] ?? 0))) / 4;
  }
  return volume > 0 ? [(sum[0] ?? 0) / volume, (sum[1] ?? 0) / volume, (sum[2] ?? 0) / volume] : [0, 0, 0];
}

/** The same shape moved so a given point becomes its centre. */
export function moveShape(shape: RockShape, by: Vec3): RockShape {
  return { ...shape, vertices: shape.vertices.map((p): Vec3 => [p[0] + by[0], p[1] + by[1], p[2] + by[2]]) };
}

/** The radius of a ball with the same volume as the shape. */
export function equalRadius(shape: RockShape): number {
  return Math.cbrt((3 * Math.max(0, volumeOf(shape))) / (4 * Math.PI));
}

/** The average length of the shape's edges. */
function averageEdge(shape: RockShape): number {
  let total = 0;
  for (const [i, j, k] of shape.faces) {
    const a = vertex(shape.vertices, i);
    const b = vertex(shape.vertices, j);
    const c = vertex(shape.vertices, k);
    total += length(subtract(a, b)) + length(subtract(b, c)) + length(subtract(c, a));
  }
  return total / (shape.faces.length * 3 || 1);
}

/**
 * Break a shape into a number of pieces. Each cut goes through the middle of
 * the biggest piece so far. Every cut stands roughly upright to the viewer,
 * so the pieces lie side by side on screen, not one behind another. The first
 * cut also runs along the given direction, as a crack runs on from a blow.
 * Pieces keep the shape's place: they are not moved to their own centres. If
 * a clean cut cannot be found, it returns fewer pieces, possibly just the
 * shape itself.
 *
 * It cuts at least `count` pieces. With a target size, it carries on cutting
 * the biggest piece until every piece is near that size, up to `most`
 * pieces, so the caller can keep the biggest and crumble the rest.
 *
 * @param view The direction towards the viewer, in the shape's own frame.
 * @param along The direction of the blow, in the shape's own frame.
 * @param target The size wanted, as the radius of a ball of the same bulk.
 */
export function breakShape(
  shape: RockShape, count: number, random: SeededRandom, settings: BreakSettings, at: number, view: Vec3, along: Vec3,
  target = Infinity, most = count,
): RockShape[] {
  const pieces = [shape];
  for (;;) {
    const biggest = pieces.reduce((best, piece, i) => (volumeOf(piece) > volumeOf(pieces[best] ?? piece) ? i : best), 0);
    const piece = pieces[biggest];
    if (!piece) break;
    const tooBig = equalRadius(piece) > target * 1.1 && pieces.length < most;
    if (pieces.length >= count && !tooBig) break;
    // Neither half may be a sliver.
    const smallest = volumeOf(piece) * 0.2;
    const middle = centreOf(piece);
    const size = equalRadius(piece);
    const spacing = averageEdge(shape) * settings.spacing;
    let done = false;
    for (let attempt = 0; attempt < 12 && !done; attempt++) {
      const lean = random.direction();
      // Across the blow for the first cut, any way for later ones; then mostly upright to the viewer.
      const across = pieces.length === 1 ? cross(along, view) : lean;
      const wobble: Vec3 = [across[0] + lean[0] * 0.3, across[1] + lean[1] * 0.3, across[2] + lean[2] * 0.3];
      const towards = dot(wobble, view) * 0.85;
      const normal: Vec3 = [wobble[0] - view[0] * towards, wobble[1] - view[1] * towards, wobble[2] - view[2] * towards];
      if (length(normal) < 0.2) continue;
      const shift = random.range(-0.15, 0.15) * size;
      const n = normalise(normal);
      const origin: Vec3 = [middle[0] + n[0] * shift, middle[1] + n[1] * shift, middle[2] + n[2] * shift];
      const halves = cut(piece, makeSheet(origin, n, spacing, settings.roughness, random), at);
      if (!halves || halves.some((half) => volumeOf(half) < smallest)) continue;
      pieces.splice(biggest, 1, ...halves);
      done = true;
    }
    if (!done) break;
  }
  return pieces;
}

/**
 * The same shape with the faces facing a direction marked as struck now, so
 * they glow and cool. The face that faces it most squarely always glows, and
 * so do any others nearly as square on.
 */
export function heatFaces(shape: RockShape, direction: Vec3, at: number, spread: number): RockShape {
  // No direction, no face to heat.
  if (Math.hypot(...direction) === 0) return shape;
  const d = normalise(direction);
  const facing = shape.faces.map(([i, j, k]) => {
    const a = vertex(shape.vertices, i);
    const b = vertex(shape.vertices, j);
    const c = vertex(shape.vertices, k);
    // How far out the face's middle reaches that way, and how squarely it faces it.
    const middle: Vec3 = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
    return dot(middle, d) * Math.max(0, dot(normalise(cross(subtract(b, a), subtract(c, a))), d));
  });
  const best = Math.max(...facing);
  if (!(best > 0)) return shape;
  return { ...shape, heatedAt: shape.heatedAt.map((t, f) => ((facing[f] ?? 0) >= best * (1 - spread) ? at : t)) };
}

function vertex(points: readonly Vec3[], i: number): Vec3 {
  const p = points[i];
  if (!p) throw new Error(`Missing corner ${i}`);
  return p;
}

function lerp(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function subtract(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function length(a: Vec3): number {
  return Math.hypot(a[0], a[1], a[2]);
}

function normalise(a: Vec3): Vec3 {
  const l = length(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
