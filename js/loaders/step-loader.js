// js/loaders/step-loader.js
import * as THREE from 'three';

function loadScript(url) {
  return new Promise((resolve, reject) => {
    if (window.occtimportjs) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = url;
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

export async function loadSTEPOrIGESModel(file, viewer) {
  // Load occt-import-js from CDN
  viewer.updateLoaderProgress(10, 'Loading OCCT CAD kernel...');
  await loadScript('https://cdn.jsdelivr.net/npm/occt-import-js@0.0.12/dist/occt-import-js.js');

  viewer.updateLoaderProgress(25, 'Initializing WebAssembly CAD parser...');
  // occtimportjs uses a promise to return the module instance
  const occt = await window.occtimportjs({
    locateFile: (name) => `https://cdn.jsdelivr.net/npm/occt-import-js@0.0.12/dist/${name}`
  });

  viewer.updateLoaderProgress(40, 'Reading CAD file binary...');
  const buffer = await file.arrayBuffer();
  const uint8 = new Uint8Array(buffer);

  viewer.updateLoaderProgress(60, 'Tessellating boundary representations...');
  const name = file.name.toLowerCase();
  let result;
  
  if (name.endsWith('.step') || name.endsWith('.stp')) {
    result = occt.ReadStepFile(uint8, null);
  } else {
    result = occt.ReadIgesFile(uint8, null);
  }

  if (!result || !result.success) {
    throw new Error('CAD kernel parsing failed. The file format might be invalid or unsupported.');
  }

  viewer.updateLoaderProgress(85, 'Assembling Three.js geometries...');
  const group = new THREE.Group();

  result.meshes.forEach((meshData, idx) => {
    const geometry = new THREE.BufferGeometry();
    
    // Set position attribute
    const posAttr = new THREE.BufferAttribute(new Float32Array(meshData.attributes.position.array), 3);
    geometry.setAttribute('position', posAttr);

    // Set normal attribute
    if (meshData.attributes.normal && meshData.attributes.normal.array.length > 0) {
      const normAttr = new THREE.BufferAttribute(new Float32Array(meshData.attributes.normal.array), 3);
      geometry.setAttribute('normal', normAttr);
    } else {
      geometry.computeVertexNormals();
    }

    // Set indices
    if (meshData.index && meshData.index.array.length > 0) {
      const indexAttr = new THREE.BufferAttribute(new Uint32Array(meshData.index.array), 1);
      geometry.setIndex(indexAttr);
    }

    // Determine material color
    let color = new THREE.Color('#94a3b8'); // premium gray
    if (meshData.color && meshData.color.length === 3) {
      color.setRGB(meshData.color[0], meshData.color[1], meshData.color[2]);
    }

    const material = new THREE.MeshStandardMaterial({
      color: color,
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
