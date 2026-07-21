// js/loaders/fbx-loader.js
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';

export function loadFBXModel(file, viewer) {
  return new Promise((resolve, reject) => {
    const loader = new FBXLoader();
    const url = URL.createObjectURL(file);

    loader.load(
      url,
      (fbx) => {
        URL.revokeObjectURL(url);

        // Setup animations
        if (fbx.animations && fbx.animations.length > 0) {
          const mixer = new THREE.AnimationMixer(fbx);
          viewer.animationMixers.push(mixer);

          fbx.userData.animations = fbx.animations;
          fbx.userData.mixer = mixer;
          fbx.userData.activeAction = mixer.clipAction(fbx.animations[0]);
          fbx.userData.activeAction.play();

          // Dispatch event to notify animation panel
          const event = new CustomEvent('model-animations-ready', {
            detail: {
              names: fbx.animations.map((clip, i) => clip.name || `Animation ${i + 1}`)
            }
          });
          window.dispatchEvent(event);
        }

        // Enable shadows and double-sided materials
        fbx.traverse((child) => {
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

        resolve(fbx);
      },
      (xhr) => {
        if (xhr.total > 0) {
          const percent = Math.round((xhr.loaded / xhr.total) * 100);
          viewer.updateLoaderProgress(percent, `Processing: ${percent}%`);
        } else {
          viewer.updateLoaderProgress(50, `Loading FBX file...`);
        }
      },
      (error) => {
        URL.revokeObjectURL(url);
        reject(error);
      }
    );
  });
}
