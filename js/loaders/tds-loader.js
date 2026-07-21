// js/loaders/tds-loader.js
import * as THREE from 'three';
import { TDSLoader } from 'three/addons/loaders/TDSLoader.js';

export function load3DSModel(file, viewer) {
  return new Promise((resolve, reject) => {
    const loader = new TDSLoader();
    const url = URL.createObjectURL(file);

    loader.load(
      url,
      (object) => {
        URL.revokeObjectURL(url);

        // Configure shadows and double-sided materials
        object.traverse((child) => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
            if (child.material) {
              if (Array.isArray(child.material)) {
                child.material.forEach(m => m.side = THREE.DoubleSide);
              } else {
                child.material.side = THREE.DoubleSide;
              }
            }
          }
        });

        resolve(object);
      },
      (xhr) => {
        if (xhr.total > 0) {
          const percent = Math.round((xhr.loaded / xhr.total) * 100);
          viewer.updateLoaderProgress(percent, `Processing: ${percent}%`);
        } else {
          viewer.updateLoaderProgress(50, `Loading 3DS file...`);
        }
      },
      (error) => {
        URL.revokeObjectURL(url);
        reject(error);
      }
    );
  });
}
