// tests/viewer.test.js
/**
 * AeroView CAD Viewer - Core Mathematical & Structural Test Suite
 */

let passedTests = 0;
let failedTests = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ PASS: ${message}`);
    passedTests++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
    failedTests++;
  }
}

function assertApprox(val, expected, tolerance = 0.001, message = '') {
  const diff = Math.abs(val - expected);
  assert(diff <= tolerance, `${message} (expected ~${expected}, got ${val})`);
}

console.log('🧪 Running AeroView Test Suite...\n');

// 1. Vector Math & Distance Calculation
console.log('[Suite 1: Vector Math & Distance Calculation]');
{
  const p1 = { x: 0, y: 0, z: 0 };
  const p2 = { x: 3, y: 4, z: 0 };
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const dz = p2.z - p1.z;
  const dist3D = Math.sqrt(dx * dx + dy * dy + dz * dz);
  assertApprox(dist3D, 5.0, 0.001, 'Euclidean 3D distance between (0,0,0) and (3,4,0)');
}

// 2. 3-Point Angle Calculation
console.log('\n[Suite 2: 3-Point Angular Calculation]');
{
  // Right angle: p1=(1,0,0), vertex=(0,0,0), p2=(0,1,0)
  const p1 = { x: 1, y: 0, z: 0 };
  const vertex = { x: 0, y: 0, z: 0 };
  const p2 = { x: 0, y: 1, z: 0 };

  const v1 = { x: p1.x - vertex.x, y: p1.y - vertex.y, z: p1.z - vertex.z };
  const v2 = { x: p2.x - vertex.x, y: p2.y - vertex.y, z: p2.z - vertex.z };

  const dot = v1.x * v2.x + v1.y * v2.y + v1.z * v2.z;
  const mag1 = Math.sqrt(v1.x * v1.x + v1.y * v1.y + v1.z * v1.z);
  const mag2 = Math.sqrt(v2.x * v2.x + v2.y * v2.y + v2.z * v2.z);

  const cosTheta = Math.max(-1, Math.min(1, dot / (mag1 * mag2)));
  const angleDeg = (Math.acos(cosTheta) * 180) / Math.PI;

  assertApprox(angleDeg, 90.0, 0.001, 'Perpendicular rays form 90.0° angle');
}

// 3. 2D Screen Rotation Angle Normalization
console.log('\n[Suite 3: 2D View Rotation Matrix]');
{
  function rotate2DPoint(x, y, degrees) {
    const rad = (degrees * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return {
      x: x * cos - y * sin,
      y: x * sin + y * cos
    };
  }

  const rotated90 = rotate2DPoint(1, 0, 90);
  assertApprox(rotated90.x, 0, 0.001, 'Rotate (1,0) 90° -> X = 0');
  assertApprox(rotated90.y, 1, 0.001, 'Rotate (1,0) 90° -> Y = 1');

  const rotated180 = rotate2DPoint(1, 0, 180);
  assertApprox(rotated180.x, -1, 0.001, 'Rotate (1,0) 180° -> X = -1');
  assertApprox(rotated180.y, 0, 0.001, 'Rotate (1,0) 180° -> Y = 0');
}

// 4. Bounding Box & Volume Computation
console.log('\n[Suite 4: Bounding Box & Volume Calculations]');
{
  const min = { x: -5, y: -2, z: -3 };
  const max = { x: 5, y: 2, z: 3 };

  const size = { x: max.x - min.x, y: max.y - min.y, z: max.z - min.z };
  const center = { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2, z: (min.z + max.z) / 2 };
  const volume = size.x * size.y * size.z;

  assert(size.x === 10 && size.y === 4 && size.z === 6, 'Bounding box dimensions: 10x4x6');
  assert(center.x === 0 && center.y === 0 && center.z === 0, 'Bounding box center at (0,0,0)');
  assert(volume === 240, 'Bounding box volume = 240 units³');
}

// 5. Explode Assembly Dispersion Math
console.log('\n[Suite 5: Assembly Explode Radial Dispersion]');
{
  const modelCenter = { x: 0, y: 0, z: 0 };
  const partCenter = { x: 2, y: 0, z: 0 };
  const origPosition = { x: 2, y: 0, z: 0 };

  const dirX = partCenter.x - modelCenter.x;
  const dirY = partCenter.y - modelCenter.y;
  const dirZ = partCenter.z - modelCenter.z;
  const mag = Math.sqrt(dirX * dirX + dirY * dirY + dirZ * dirZ);
  const normDir = { x: dirX / mag, y: dirY / mag, z: dirZ / mag };

  const factor = 1.5; // 150%
  const distance = 10;
  const offset = distance * factor;

  const explodedPos = {
    x: origPosition.x + normDir.x * offset,
    y: origPosition.y + normDir.y * offset,
    z: origPosition.z + normDir.z * offset
  };

  assertApprox(explodedPos.x, 17.0, 0.001, 'Part exploded along X axis to correct radial position');
}

// 6. Byte Size Formatting
console.log('\n[Suite 6: File Size Unit Formatter]');
{
  function formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  assert(formatBytes(1024) === '1 KB', '1024 bytes -> 1 KB');
  assert(formatBytes(1048576 * 2.5) === '2.5 MB', '2.5 MB formatted accurately');
}

// 7. 3-Point Circumcircle & Diameter Fitting
console.log('\n[Suite 7: 3-Point Circle & Arc Fitting]');
{
  function calculateCircle3P(p1, p2, p3) {
    const v1 = { x: p2.x - p1.x, y: p2.y - p1.y, z: p2.z - p1.z };
    const v2 = { x: p3.x - p1.x, y: p3.y - p1.y, z: p3.z - p1.z };
    
    // Cross product v1 x v2
    const n = {
      x: v1.y * v2.z - v1.z * v2.y,
      y: v1.z * v2.x - v1.x * v2.z,
      z: v1.x * v2.y - v1.y * v2.x
    };
    const nSq = n.x * n.x + n.y * n.y + n.z * n.z;
    if (nSq < 1e-10) return null;

    const v1Sq = v1.x * v1.x + v1.y * v1.y + v1.z * v1.z;
    const v2Sq = v2.x * v2.x + v2.y * v2.y + v2.z * v2.z;

    // t1 = (v2 x n) * v1Sq
    const t1 = {
      x: (v2.y * n.z - v2.z * n.y) * v1Sq,
      y: (v2.z * n.x - v2.x * n.z) * v1Sq,
      z: (v2.x * n.y - v2.y * n.x) * v1Sq
    };
    // t2 = (n x v1) * v2Sq
    const t2 = {
      x: (n.y * v1.z - n.z * v1.y) * v2Sq,
      y: (n.z * v1.x - n.x * v1.z) * v2Sq,
      z: (n.x * v1.y - n.y * v1.x) * v2Sq
    };

    const cx = p1.x + (t1.x + t2.x) / (2 * nSq);
    const cy = p1.y + (t1.y + t2.y) / (2 * nSq);
    const cz = p1.z + (t1.z + t2.z) / (2 * nSq);

    const radius = Math.sqrt((cx - p1.x) ** 2 + (cy - p1.y) ** 2 + (cz - p1.z) ** 2);
    return { center: { x: cx, y: cy, z: cz }, radius, diameter: radius * 2 };
  }

  const p1 = { x: 5, y: 0, z: 0 };
  const p2 = { x: 0, y: 5, z: 0 };
  const p3 = { x: -5, y: 0, z: 0 };

  const res = calculateCircle3P(p1, p2, p3);
  assertApprox(res.center.x, 0, 0.001, 'Circumcircle Center X is 0');
  assertApprox(res.center.y, 0, 0.001, 'Circumcircle Center Y is 0');
  assertApprox(res.radius, 5.0, 0.001, 'Circumcircle Radius = 5.0');
  assertApprox(res.diameter, 10.0, 0.001, 'Circumcircle Diameter = 10.0');
}

// 8. 3D Planar Polygon Shoelace Area Calculation
console.log('\n[Suite 8: 3D Planar Polygon Area & Perimeter]');
{
  function computePolygonArea(pts) {
    let nx = 0, ny = 0, nz = 0;
    let perimeter = 0;
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      nx += p1.y * p2.z - p1.z * p2.y;
      ny += p1.z * p2.x - p1.x * p2.z;
      nz += p1.x * p2.y - p1.y * p2.x;

      const d = Math.sqrt((p2.x - p1.x) ** 2 + (p2.y - p1.y) ** 2 + (p2.z - p1.z) ** 2);
      perimeter += d;
    }
    const area = 0.5 * Math.sqrt(nx * nx + ny * ny + nz * nz);
    return { area, perimeter };
  }

  const rectPts = [
    { x: 0, y: 0, z: 0 },
    { x: 10, y: 0, z: 0 },
    { x: 10, y: 5, z: 0 },
    { x: 0, y: 5, z: 0 }
  ];

  const polyRes = computePolygonArea(rectPts);
  assertApprox(polyRes.area, 50.0, 0.001, '10x5 Rectangle Planar Area = 50.0');
  assertApprox(polyRes.perimeter, 30.0, 0.001, '10x5 Rectangle Perimeter = 30.0');
}

// 9. Dimensional Scale Calibration Math
console.log('\n[Suite 9: Scale Factor Calibration]');
{
  function computeScaleFactor(p1, p2, targetDistance) {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dz = p2.z - p1.z;
    const currentDist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    return targetDistance / currentDist;
  }

  const p1 = { x: 0, y: 0, z: 0 };
  const p2 = { x: 4, y: 0, z: 0 };
  const factor = computeScaleFactor(p1, p2, 100.0);
  assertApprox(factor, 25.0, 0.001, 'Calibration scale factor from 4 -> 100 is 25.0x');
}

// 10. 2D Mirror Flip Matrix Inversions
console.log('\n[Suite 10: 2D Mirror Flip Transformations]');
{
  const testPoint = { x: 12.5, y: 8.0, z: 0.0 };
  const flippedH = { x: -testPoint.x, y: testPoint.y, z: testPoint.z };
  const flippedV = { x: testPoint.x, y: -testPoint.y, z: testPoint.z };

  assertApprox(flippedH.x, -12.5, 0.001, 'Horizontal mirror inverts X axis');
  assertApprox(flippedH.y, 8.0, 0.001, 'Horizontal mirror preserves Y axis');
  assertApprox(flippedV.x, 12.5, 0.001, 'Vertical mirror preserves X axis');
  assertApprox(flippedV.y, -8.0, 0.001, 'Vertical mirror inverts Y axis');
}

console.log('\n----------------------------------------');
console.log(`🏁 Test Results: ${passedTests} Passed, ${failedTests} Failed.`);
if (failedTests > 0) {
  if (typeof process !== 'undefined') process.exit(1);
}
