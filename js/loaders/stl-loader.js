// js/loaders/stl-loader.js
import * as THREE from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';

export function loadSTLModel(file, viewer) {
  return new Promise((resolve, reject) => {
    const loader = new STLLoader();
    const url = URL.createObjectURL(file);

    loader.load(
      url,
      (geometry) => {
        URL.revokeObjectURL(url);

        // Center geometry
        geometry.center();
        geometry.computeVertexNormals();

        // Create standard material with subtle roughness & metallic qualities to look premium
        const material = new THREE.MeshStandardMaterial({
          color: 0x94a3b8, // sleek grey
          roughness: 0.4,
          metalness: 0.8,
          side: THREE.DoubleSide
        });

        const mesh = new THREE.Mesh(geometry, material);
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        // Wrap in a group for consistency
        const group = new THREE.Group();
        group.add(mesh);

        resolve(group);
      },
      (xhr) => {
        if (xhr.total > 0) {
          const percent = Math.round((xhr.loaded / xhr.total) * 100);
          viewer.updateLoaderProgress(percent, `Processing: ${percent}%`);
        } else {
          viewer.updateLoaderProgress(50, `Loading STL file...`);
        }
      },
      (error) => {
        URL.revokeObjectURL(url);
        reject(error);
      }
    );
  });
}
