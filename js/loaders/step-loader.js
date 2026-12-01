// js/loaders/step-loader.js
import * as THREE from 'three';

let occtScriptPromise = null;
let occtInstancePromise = null;

function loadScript(url) {
  if (window.occtimportjs) return Promise.resolve();
  if (occtScriptPromise) return occtScriptPromise;

  occtScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = url;
    script.onload = resolve;
    script.onerror = (err) => {
      occtScriptPromise = null;
      reject(new Error(`Failed to load OCCT CAD kernel: ${err?.message || url}`));
    };
    document.head.appendChild(script);
  });
  return occtScriptPromise;
}

async function getOcctInstance() {
  if (!occtInstancePromise) {
    occtInstancePromise = window.occtimportjs({
      locateFile: (name) => `https://cdn.jsdelivr.net/npm/occt-import-js@0.0.12/dist/${name}`
    }).catch((err) => {
      occtInstancePromise = null;
      throw err;
    });
  }
  return occtInstancePromise;
}

export async function loadSTEPOrIGESModel(file, viewer) {
  if (!file || file.size === 0) {
    throw new Error('STEP/IGES file is empty.');
  }

  viewer.updateLoaderProgress(10, 'Loading OCCT CAD kernel...');
  await loadScript('https://cdn.jsdelivr.net/npm/occt-import-js@0.0.12/dist/occt-import-js.js');

  viewer.updateLoaderProgress(25, 'Initializing WebAssembly CAD parser...');
  const occt = await getOcctInstance();

  viewer.updateLoaderProgress(40, 'Reading CAD file binary...');
  const buffer = await file.arrayBuffer();
  const uint8 = new Uint8Array(buffer);
  if (uint8.length === 0) {
    throw new Error('CAD file binary buffer is empty.');
  }

  viewer.updateLoaderProgress(60, 'Tessellating boundary representations...');
  const name = file.name.toLowerCase();
  const result = (name.endsWith('.step') || name.endsWith('.stp'))
    ? occt.ReadStepFile(uint8, null)
    : occt.ReadIgesFile(uint8, null);

  if (!result || !result.success || !Array.isArray(result.meshes)) {
    throw new Error('CAD kernel parsing failed. The file format might be invalid or unsupported.');
  }

  viewer.updateLoaderProgress(85, 'Assembling Three.js geometries...');
  const group = new THREE.Group();
  group.name = file.name || 'CAD Assembly';

  result.meshes.forEach((meshData, idx) => {
    if (!meshData?.attributes?.position?.array) return;

    const geometry = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(new Float32Array(meshData.attributes.position.array), 3);
    geometry.setAttribute('position', posAttr);

    if (meshData.attributes.normal && meshData.attributes.normal.array.length > 0) {
      const normAttr = new THREE.BufferAttribute(new Float32Array(meshData.attributes.normal.array), 3);
      geometry.setAttribute('normal', normAttr);
    } else {
      geometry.computeVertexNormals();
    }

    if (meshData.index && meshData.index.array.length > 0) {
      const indexAttr = new THREE.BufferAttribute(new Uint32Array(meshData.index.array), 1);
      geometry.setIndex(indexAttr);
    }

    const color = new THREE.Color('#94a3b8');
    if (meshData.color && meshData.color.length === 3) {
      color.setRGB(meshData.color[0], meshData.color[1], meshData.color[2]);
    }

    const material = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.5,
      metalness: 0.4,
      side: THREE.DoubleSide
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = meshData.name || `CAD Layer ${idx + 1}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  });

  if (group.children.length === 0) {
    throw new Error('No renderable meshes found inside STEP/IGES file.');
  }

  return group;
}
