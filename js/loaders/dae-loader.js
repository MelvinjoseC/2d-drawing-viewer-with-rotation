// js/loaders/dae-loader.js
import * as THREE from 'three';
import { ColladaLoader } from 'three/addons/loaders/ColladaLoader.js';

export function loadDAEModel(file, viewer) {
  return new Promise((resolve, reject) => {
    const loader = new ColladaLoader();
    const url = URL.createObjectURL(file);

    loader.load(
      url,
      (collada) => {
        URL.revokeObjectURL(url);
        const model = collada.scene;

        // Setup animations
        const animations = collada.animations || [];
        if (animations.length > 0) {
          const mixer = new THREE.AnimationMixer(model);
          viewer.animationMixers.push(mixer);

          model.userData.animations = animations;
          model.userData.mixer = mixer;
          model.userData.activeAction = mixer.clipAction(animations[0]);
          model.userData.activeAction.play();

          // Dispatch event to notify animation panel
          const event = new CustomEvent('model-animations-ready', {
            detail: {
              names: animations.map((clip, i) => clip.name || `Animation ${i + 1}`)
            }
          });
          window.dispatchEvent(event);
        }

        // Enable shadows and double-sided materials
        model.traverse((child) => {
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

        resolve(model);
      },
      (xhr) => {
        if (xhr.total > 0) {
          const percent = Math.round((xhr.loaded / xhr.total) * 100);
          viewer.updateLoaderProgress(percent, `Processing: ${percent}%`);
        } else {
          viewer.updateLoaderProgress(50, `Loading Collada file...`);
        }
      },
      (error) => {
        URL.revokeObjectURL(url);
        reject(error);
      }
    );
  });
}
