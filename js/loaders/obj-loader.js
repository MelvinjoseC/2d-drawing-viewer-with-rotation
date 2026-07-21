// js/loaders/obj-loader.js
import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';

export function loadOBJModel(objFile, mtlFile, viewer) {
  return new Promise(async (resolve, reject) => {
    try {
      let materialCreator = null;

      // 1. If companion MTL file is provided, parse it first
      if (mtlFile) {
        viewer.updateLoaderProgress(10, 'Parsing material file (.mtl)...');
        const mtlText = await mtlFile.text();
        const mtlLoader = new MTLLoader();
        materialCreator = mtlLoader.parse(mtlText, '');
        materialCreator.preload();
      }

      // 2. Load the OBJ file
      viewer.updateLoaderProgress(30, 'Loading OBJ geometry...');
      const objLoader = new OBJLoader();
      if (materialCreator) {
        objLoader.setMaterials(materialCreator);
      }

      const url = URL.createObjectURL(objFile);
      objLoader.load(
        url,
        (object) => {
          URL.revokeObjectURL(url);

          // Apply standard properties to child meshes
          object.traverse((child) => {
            if (child.isMesh) {
              child.castShadow = true;
              child.receiveShadow = true;
              
              // Ensure material is visible from both sides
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
            viewer.updateLoaderProgress(30 + percent * 0.7, `Processing geometry: ${percent}%`);
          }
        },
        (error) => {
          URL.revokeObjectURL(url);
          reject(error);
        }
      );
    } catch (err) {
      reject(err);
    }
  });
}
