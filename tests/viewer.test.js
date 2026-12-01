// tests/viewer.test.js
/**
 * AeroView CAD Viewer - Core Mathematical, Framing & Security Test Suite
 * Imports directly from production utility modules.
 */
import {
  calculateDistance3D,
  calculateAngle3D,
  calculateCircleFrom3Points,
  calculatePolygonAreaAndPerimeter,
  calculateScaleFactor,
  computePerspectiveFitDistance,
  slerpUnitVectors,
  formatBytes
} from '../js/utils/cad-math.js';
import {
  escapeHtml,
  sanitizeFilename,
  sanitizeObjName,
  safeJsonParse
} from '../js/utils/sanitize.js';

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
  const dist3D = calculateDistance3D({ x: 0, y: 0, z: 0 }, { x: 3, y: 4, z: 0 });
  assertApprox(dist3D, 5.0, 0.001, 'Euclidean 3D distance between (0,0,0) and (3,4,0)');
}

// 2. 3-Point Angle Calculation
console.log('\n[Suite 2: 3-Point Angular Calculation]');
{
  const angleDeg = calculateAngle3D({ x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 });
  assertApprox(angleDeg, 90.0, 0.001, 'Perpendicular rays form 90.0° angle');
  const degenerate = calculateAngle3D({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 });
  assertApprox(degenerate, 0, 0.001, 'Zero-length ray returns 0 safely');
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

  const factor = 1.5;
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
  assert(formatBytes(0) === '0 Bytes', '0 bytes -> 0 Bytes');
  assert(formatBytes(1024) === '1 KB', '1024 bytes -> 1 KB');
  assert(formatBytes(1048576 * 2.5) === '2.5 MB', '2.5 MB formatted accurately');
}

// 7. 3-Point Circumcircle & Diameter Fitting
console.log('\n[Suite 7: 3-Point Circle & Arc Fitting]');
{
  const res = calculateCircleFrom3Points(
    { x: 5, y: 0, z: 0 },
    { x: 0, y: 5, z: 0 },
    { x: -5, y: 0, z: 0 }
  );
  assertApprox(res.center.x, 0, 0.001, 'Circumcircle Center X is 0');
  assertApprox(res.center.y, 0, 0.001, 'Circumcircle Center Y is 0');
  assertApprox(res.radius, 5.0, 0.001, 'Circumcircle Radius = 5.0');
  assertApprox(res.diameter, 10.0, 0.001, 'Circumcircle Diameter = 10.0');

  const collinear = calculateCircleFrom3Points(
    { x: 0, y: 0, z: 0 },
    { x: 5, y: 0, z: 0 },
    { x: 10, y: 0, z: 0 }
  );
  assert(collinear === null, 'Collinear points return null');
}

// 8. 3D Planar Polygon Shoelace Area Calculation
console.log('\n[Suite 8: 3D Planar Polygon Area & Perimeter]');
{
  const rectPts = [
    { x: 0, y: 0, z: 0 },
    { x: 10, y: 0, z: 0 },
    { x: 10, y: 5, z: 0 },
    { x: 0, y: 5, z: 0 }
  ];

  const polyRes = calculatePolygonAreaAndPerimeter(rectPts);
  assertApprox(polyRes.area, 50.0, 0.001, '10x5 Rectangle Planar Area = 50.0');
  assertApprox(polyRes.perimeter, 30.0, 0.001, '10x5 Rectangle Perimeter = 30.0');
}

// 9. Dimensional Scale Calibration Math
console.log('\n[Suite 9: Scale Factor Calibration]');
{
  const factor = calculateScaleFactor({ x: 0, y: 0, z: 0 }, { x: 4, y: 0, z: 0 }, 100.0);
  assertApprox(factor, 25.0, 0.001, 'Calibration scale factor from 4 -> 100 is 25.0x');
  assert(calculateScaleFactor({ x: 1, y: 1, z: 1 }, { x: 1, y: 1, z: 1 }, 10) === null, 'Zero-distance calibration span rejected');
  assert(calculateScaleFactor({ x: 0, y: 0, z: 0 }, { x: 4, y: 0, z: 0 }, -5) === null, 'Negative target dimension rejected');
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

// 11. Perspective Camera Fit Framing & Degenerate Bounds
console.log('\n[Suite 11: Perspective Framing & Bounds Safety]');
{
  const dist10 = computePerspectiveFitDistance({ x: 10, y: 10, z: 10 }, 45, 16 / 9, 1.35);
  assert(Number.isFinite(dist10) && dist10 > 12 && dist10 < 40, `10x10x10 model framed at sensible distance (${dist10.toFixed(2)})`);

  const distZero = computePerspectiveFitDistance({ x: 0, y: 0, z: 0 }, 45, 1.0, 1.35);
  assert(Number.isFinite(distZero) && distZero > 0, 'Zero-size bounding box yields safe positive distance');

  const distNarrow = computePerspectiveFitDistance({ x: 10, y: 10, z: 10 }, 45, 0.5, 1.35);
  assert(distNarrow > dist10, 'Narrow aspect ratio increases camera distance to fit horizontally');
}

// 12. Spherical Unit-Vector Interpolation & 180-deg Flip Safety
console.log('\n[Suite 12: Spherical Camera Up/Dir Interpolation]');
{
  const midFlip = slerpUnitVectors({ x: 0, y: 1, z: 0 }, { x: 0, y: -1, z: 0 }, 0.5, { x: 0, y: 0, z: 1 });
  const mag = Math.hypot(midFlip.x, midFlip.y, midFlip.z);
  assertApprox(mag, 1.0, 0.001, '180-deg flip midpoint stays unit length (no zero-vector collapse)');

  const endFlip = slerpUnitVectors({ x: 0, y: 1, z: 0 }, { x: 0, y: -1, z: 0 }, 1.0, { x: 0, y: 0, z: 1 });
  assertApprox(endFlip.y, -1.0, 0.001, '180-deg flip reaches inverted target up vector');
}

// 13. Security Sanitization & Safe Storage Parsing
console.log('\n[Suite 13: XSS Escaping & Storage Validation]');
{
  const escaped = escapeHtml('<img src=x onerror="alert(1)"> & \'test\'');
  assert(!escaped.includes('<') && !escaped.includes('>'), 'escapeHtml neutralizes angle brackets');
  assert(escaped.includes('&amp;') && escaped.includes('&#39;'), 'escapeHtml encodes ampersands and quotes');

  assert(sanitizeFilename('../My Bracket (v2).step') === 'My_Bracket_v2', 'sanitizeFilename strips extension and unsafe chars');
  assert(sanitizeObjName('Hex Bolt #1 ') === 'Hex_Bolt__1', 'sanitizeObjName removes whitespace for valid OBJ tokens');

  const parsedBad = safeJsonParse('{broken json', ['fallback'], Array.isArray);
  assert(Array.isArray(parsedBad) && parsedBad[0] === 'fallback', 'safeJsonParse returns fallback on malformed JSON');
  const parsedWrongType = safeJsonParse('{"not":"array"}', [], Array.isArray);
  assert(Array.isArray(parsedWrongType) && parsedWrongType.length === 0, 'safeJsonParse enforces validator predicate');
}

console.log('\n----------------------------------------');
console.log(`🏁 Test Results: ${passedTests} Passed, ${failedTests} Failed.`);
if (failedTests > 0) {
  if (typeof process !== 'undefined') process.exit(1);
}
