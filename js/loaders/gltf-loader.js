// js/loaders/gltf-loader.js
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export function loadGLTFModel(file, viewer) {
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    const url = URL.createObjectURL(file);

    loader.load(
      url,
      (gltf) => {
        URL.revokeObjectURL(url);
        const model = gltf.scene;

        // Save animations
        if (gltf.animations && gltf.animations.length > 0) {
          const mixer = new THREE.AnimationMixer(model);
          viewer.animationMixers.push(mixer);

          model.userData.animations = gltf.animations;
          model.userData.mixer = mixer;
          model.userData.activeAction = mixer.clipAction(gltf.animations[0]);
          model.userData.activeAction.play();

          // Dispatch event to notify animation panel
          const event = new CustomEvent('model-animations-ready', {
            detail: {
              names: gltf.animations.map((clip, i) => clip.name || `Animation ${i + 1}`)
            }
          });
          window.dispatchEvent(event);
        }

        // Enable shadows
        model.traverse((child) => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
            
            // Fix double-sided materials if needed
            if (child.material) {
              child.material.side = THREE.DoubleSide;
            }
          }
        });

        resolve(model);
      },
      (xhr) => {
        if (xhr.total > 0) {
          const percent = Math.round((xhr.loaded / xhr.total) * 100);
          viewer.updateLoaderProgress(percent, `Processing: ${percent}%`);
        } else {
          viewer.updateLoaderProgress(50, `Loading geometry...`);
        }
      },
      (error) => {
        URL.revokeObjectURL(url);
        reject(error);
      }
    );
  });
}
