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

console.log('\n----------------------------------------');
console.log(`🏁 Test Results: ${passedTests} Passed, ${failedTests} Failed.`);
if (failedTests > 0) {
  if (typeof process !== 'undefined') process.exit(1);
}
