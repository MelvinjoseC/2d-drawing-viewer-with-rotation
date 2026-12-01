// js/utils/cad-math.js
/**
 * Pure 3D/2D CAD geometry, camera framing, and formatting utilities.
 * Zero external dependencies so it runs identically in Browser ESM and Node.js tests.
 */

export function calculateDistance3D(p1, p2) {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const dz = p2.z - p1.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export function calculateAngle3D(p1, vertex, p2) {
  const v1 = { x: p1.x - vertex.x, y: p1.y - vertex.y, z: p1.z - vertex.z };
  const v2 = { x: p2.x - vertex.x, y: p2.y - vertex.y, z: p2.z - vertex.z };

  const mag1 = Math.hypot(v1.x, v1.y, v1.z);
  const mag2 = Math.hypot(v2.x, v2.y, v2.z);
  if (mag1 < 1e-9 || mag2 < 1e-9) return 0;

  const dot = v1.x * v2.x + v1.y * v2.y + v1.z * v2.z;
  const cosTheta = Math.max(-1, Math.min(1, dot / (mag1 * mag2)));
  return (Math.acos(cosTheta) * 180) / Math.PI;
}

export function calculateCircleFrom3Points(p1, p2, p3) {
  const v1 = { x: p2.x - p1.x, y: p2.y - p1.y, z: p2.z - p1.z };
  const v2 = { x: p3.x - p1.x, y: p3.y - p1.y, z: p3.z - p1.z };

  const n = {
    x: v1.y * v2.z - v1.z * v2.y,
    y: v1.z * v2.x - v1.x * v2.z,
    z: v1.x * v2.y - v1.y * v2.x
  };
  const nSq = n.x * n.x + n.y * n.y + n.z * n.z;
  if (nSq < 1e-9) return null;

  const v1Sq = v1.x * v1.x + v1.y * v1.y + v1.z * v1.z;
  const v2Sq = v2.x * v2.x + v2.y * v2.y + v2.z * v2.z;

  const t1 = {
    x: (v2.y * n.z - v2.z * n.y) * v1Sq,
    y: (v2.z * n.x - v2.x * n.z) * v1Sq,
    z: (v2.x * n.y - v2.y * n.x) * v1Sq
  };
  const t2 = {
    x: (n.y * v1.z - n.z * v1.y) * v2Sq,
    y: (n.z * v1.x - n.x * v1.z) * v2Sq,
    z: (n.x * v1.y - n.y * v1.x) * v2Sq
  };

  const cx = p1.x + (t1.x + t2.x) / (2 * nSq);
  const cy = p1.y + (t1.y + t2.y) / (2 * nSq);
  const cz = p1.z + (t1.z + t2.z) / (2 * nSq);

  const center = { x: cx, y: cy, z: cz };
  const radius = calculateDistance3D(center, p1);
  const nMag = Math.sqrt(nSq);

  return {
    center,
    radius,
    diameter: radius * 2,
    circumference: 2 * Math.PI * radius,
    normal: { x: n.x / nMag, y: n.y / nMag, z: n.z / nMag }
  };
}

export function calculatePolygonAreaAndPerimeter(pts) {
  const n = pts ? pts.length : 0;
  if (n < 3) return { area: 0, perimeter: 0, normal: { x: 0, y: 1, z: 0 } };

  let nx = 0;
  let ny = 0;
  let nz = 0;
  let perimeter = 0;

  for (let i = 0; i < n; i++) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    nx += p1.y * p2.z - p1.z * p2.y;
    ny += p1.z * p2.x - p1.x * p2.z;
    nz += p1.x * p2.y - p1.y * p2.x;
    perimeter += calculateDistance3D(p1, p2);
  }

  const mag = Math.hypot(nx, ny, nz);
  return {
    area: 0.5 * mag,
    perimeter,
    normal: mag > 1e-9 ? { x: nx / mag, y: ny / mag, z: nz / mag } : { x: 0, y: 1, z: 0 }
  };
}

export function calculateScaleFactor(p1, p2, targetDistance) {
  const currentDist = calculateDistance3D(p1, p2);
  if (!Number.isFinite(currentDist) || currentDist <= 1e-9) return null;
  if (!Number.isFinite(targetDistance) || targetDistance <= 0) return null;
  return targetDistance / currentDist;
}

/**
 * Compute camera distance to fit a bounding box of `size` inside a perspective frustum.
 * Guards against degenerate/zero-size bounds and narrow viewports.
 */
export function computePerspectiveFitDistance(size, fovDeg = 45, aspect = 1, padding = 1.35) {
  const sx = Number.isFinite(size?.x) ? Math.max(0, size.x) : 0;
  const sy = Number.isFinite(size?.y) ? Math.max(0, size.y) : 0;
  const sz = Number.isFinite(size?.z) ? Math.max(0, size.z) : 0;
  const maxDim = Math.max(sx, sy, sz, 0.1);

  const safeFov = Math.max(10, Math.min(120, fovDeg || 45));
  const halfFovRad = (safeFov * Math.PI) / 360;
  const safeAspect = Number.isFinite(aspect) && aspect > 0.05 ? aspect : 1;

  const tanHalf = Math.tan(halfFovRad);
  const fitHeight = (maxDim / 2) / tanHalf;
  const fitWidth = fitHeight / Math.min(1, safeAspect);
  return Math.max(fitHeight, fitWidth, maxDim * 1.2) * padding;
}

/**
 * Spherical linear interpolation between two unit vectors, safely handling 180-degree flips
 * without collapsing to the zero vector.
 */
export function slerpUnitVectors(a, b, t, fallbackAxis = { x: 0, y: 0, z: 1 }) {
  const aMag = Math.hypot(a.x, a.y, a.z) || 1;
  const bMag = Math.hypot(b.x, b.y, b.z) || 1;
  const ua = { x: a.x / aMag, y: a.y / aMag, z: a.z / aMag };
  const ub = { x: b.x / bMag, y: b.y / bMag, z: b.z / bMag };

  const dot = Math.max(-1, Math.min(1, ua.x * ub.x + ua.y * ub.y + ua.z * ub.z));

  if (dot > 0.9995) {
    const x = ua.x + (ub.x - ua.x) * t;
    const y = ua.y + (ub.y - ua.y) * t;
    const z = ua.z + (ub.z - ua.z) * t;
    const m = Math.hypot(x, y, z) || 1;
    return { x: x / m, y: y / m, z: z / m };
  }

  let axis;
  let theta;
  if (dot < -0.9995) {
    theta = Math.PI;
    // Choose a deterministic orthogonal axis for 180-degree rotation
    const cand = Math.abs(ua.x) < 0.9
      ? { x: 1, y: 0, z: 0 }
      : { x: 0, y: 1, z: 0 };
    const useAxis = fallbackAxis && Math.abs(ua.x * fallbackAxis.x + ua.y * fallbackAxis.y + ua.z * fallbackAxis.z) < 0.9
      ? fallbackAxis
      : cand;
    const cx = ua.y * useAxis.z - ua.z * useAxis.y;
    const cy = ua.z * useAxis.x - ua.x * useAxis.z;
    const cz = ua.x * useAxis.y - ua.y * useAxis.x;
    const cm = Math.hypot(cx, cy, cz) || 1;
    axis = { x: cx / cm, y: cy / cm, z: cz / cm };
  } else {
    theta = Math.acos(dot);
    const cx = ua.y * ub.z - ua.z * ub.y;
    const cy = ua.z * ub.x - ua.x * ub.z;
    const cz = ua.x * ub.y - ua.y * ub.x;
    const cm = Math.hypot(cx, cy, cz) || 1;
    axis = { x: cx / cm, y: cy / cm, z: cz / cm };
  }

  const angle = theta * t;
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  // Rodrigues' rotation formula: v_rot = v*cosA + (k x v)*sinA + k*(k.v)*(1 - cosA)
  const kDotV = axis.x * ua.x + axis.y * ua.y + axis.z * ua.z;
  const kCrossV = {
    x: axis.y * ua.z - axis.z * ua.y,
    y: axis.z * ua.x - axis.x * ua.z,
    z: axis.x * ua.y - axis.y * ua.x
  };

  const rx = ua.x * cosA + kCrossV.x * sinA + axis.x * kDotV * (1 - cosA);
  const ry = ua.y * cosA + kCrossV.y * sinA + axis.y * kDotV * (1 - cosA);
  const rz = ua.z * cosA + kCrossV.z * sinA + axis.z * kDotV * (1 - cosA);
  const rm = Math.hypot(rx, ry, rz) || 1;
  return { x: rx / rm, y: ry / rm, z: rz / rm };
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}
