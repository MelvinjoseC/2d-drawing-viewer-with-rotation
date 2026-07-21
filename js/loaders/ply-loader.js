// js/loaders/ply-loader.js
import * as THREE from 'three';
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';

export function loadPLYModel(file, viewer) {
  return new Promise((resolve, reject) => {
    const loader = new PLYLoader();
    const url = URL.createObjectURL(file);

    loader.load(
      url,
      (geometry) => {
        URL.revokeObjectURL(url);

        geometry.center();
        geometry.computeVertexNormals();

        let object;

        // Check if the geometry has faces (indices)
        const hasFaces = geometry.index !== null || (geometry.attributes.position && geometry.attributes.position.count % 3 === 0);

        if (hasFaces) {
          // Render as solid mesh
          const material = new THREE.MeshStandardMaterial({
            color: 0x2dd4bf, // brand teal
            roughness: 0.5,
            metalness: 0.2,
            side: THREE.DoubleSide
          });
          const mesh = new THREE.Mesh(geometry, material);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          object = mesh;
        } else {
          // Render as point cloud
          const material = new THREE.PointsMaterial({
            color: 0x2dd4bf,
            size: 0.1,
            sizeAttenuation: true,
            transparent: true,
            opacity: 0.8
          });
          const points = new THREE.Points(geometry, material);
          object = points;
        }

        const group = new THREE.Group();
        group.add(object);

        resolve(group);
      },
      (xhr) => {
        if (xhr.total > 0) {
          const percent = Math.round((xhr.loaded / xhr.total) * 100);
          viewer.updateLoaderProgress(percent, `Processing: ${percent}%`);
        } else {
          viewer.updateLoaderProgress(50, `Loading PLY file...`);
        }
      },
      (error) => {
        URL.revokeObjectURL(url);
        reject(error);
      }
    );
  });
}
