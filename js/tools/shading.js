// js/tools/shading.js
import * as THREE from 'three';
import viewer from '../viewer.js';

class ShadingManager {
  constructor() {
    this.currentMode = 'default';
    this.edgeGroup = new THREE.Group();
    this.edgeGroup.name = 'shadingEdgesGroup';
    
    this.init();
  }

  init() {
    viewer.scene.add(this.edgeGroup);

    // Bind dropdown menu items
    const shadingLinks = document.querySelectorAll('.shading-mode-item');
    shadingLinks.forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        shadingLinks.forEach(l => l.classList.remove('active'));
        link.classList.add('active');
        
        const mode = link.dataset.mode;
        this.setRenderMode(mode);
      });
    });

    // Reset shading state when new model is loaded
    window.addEventListener('model-loaded', () => {
      this.clearEdges();
      this.currentMode = 'default';
      const defaultItem = document.querySelector('.shading-mode-item[data-mode="default"]');
      if (defaultItem) {
        document.querySelectorAll('.shading-mode-item').forEach(l => l.classList.remove('active'));
        defaultItem.classList.add('active');
      }
    });
  }

  clearEdges() {
    while (this.edgeGroup.children.length > 0) {
      const child = this.edgeGroup.children[0];
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
      this.edgeGroup.remove(child);
    }
  }

  setRenderMode(mode) {
    if (!viewer.currentModel) {
      this.currentMode = mode;
      return;
    }

    this.currentMode = mode;
    this.clearEdges();

    viewer.currentModel.traverse((child) => {
      if (!child.isMesh) return;

      // 1. Backup original material
      if (!child.userData.originalMaterial) {
        child.userData.originalMaterial = child.material;
      }

      const origMat = child.userData.originalMaterial;

      switch (mode) {
        case 'wireframe': {
          child.visible = true;
          if (Array.isArray(origMat)) {
            child.material = origMat.map(m => {
              const clone = m.clone();
              clone.wireframe = true;
              return clone;
            });
          } else {
            const clone = origMat.clone();
            clone.wireframe = true;
            child.material = clone;
          }
          break;
        }

        case 'shaded-edges': {
          child.visible = true;
          child.material = origMat;

          // Generate sharp feature edges
          try {
            const edgesGeom = new THREE.EdgesGeometry(child.geometry, 20); // 20-degree threshold
            const edgeMat = new THREE.LineBasicMaterial({
              color: 0x0f172a,
              linewidth: 1.5,
              depthTest: true
            });
            const line = new THREE.LineSegments(edgesGeom, edgeMat);
            line.matrixAutoUpdate = false;
            line.matrix.copy(child.matrixWorld);
            this.edgeGroup.add(line);
          } catch (e) {
            console.warn('Could not generate edges for mesh', e);
          }
          break;
        }

        case 'xray': {
          child.visible = true;
          const xrayMat = new THREE.MeshPhysicalMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.35,
            roughness: 0.2,
            metalness: 0.1,
            clearcoat: 0.5,
            side: THREE.DoubleSide,
            depthWrite: false
          });
          child.material = xrayMat;
          break;
        }

        case 'clay': {
          child.visible = true;
          const clayMat = new THREE.MeshStandardMaterial({
            color: 0xd4d4d8,
            roughness: 0.85,
            metalness: 0.05,
            flatShading: false,
            side: THREE.DoubleSide
          });
          child.material = clayMat;
          break;
        }

        case 'normals': {
          child.visible = true;
          child.material = new THREE.MeshNormalMaterial({
            side: THREE.DoubleSide
          });
          break;
        }

        case 'hidden-line': {
          child.visible = true;
          const baseMat = new THREE.MeshBasicMaterial({
            color: 0x080c10,
            polygonOffset: true,
            polygonOffsetFactor: 1,
            polygonOffsetUnits: 1
          });
          child.material = baseMat;

          try {
            const edgesGeom = new THREE.EdgesGeometry(child.geometry, 15);
            const edgeMat = new THREE.LineBasicMaterial({ color: 0x2dd4bf });
            const line = new THREE.LineSegments(edgesGeom, edgeMat);
            line.matrixAutoUpdate = false;
            line.matrix.copy(child.matrixWorld);
            this.edgeGroup.add(line);
          } catch (e) {
            console.warn('Could not generate hidden line edges', e);
          }
          break;
        }

        case 'default':
        default: {
          child.visible = true;
          child.material = origMat;
          break;
        }
      }
    });
  }

  toggleWireframe() {
    const nextMode = this.currentMode === 'wireframe' ? 'default' : 'wireframe';
    const link = document.querySelector(`.shading-mode-item[data-mode="${nextMode}"]`);
    if (link) link.click();
    else this.setRenderMode(nextMode);
  }
}

const shadingInstance = new ShadingManager();
window.shadingInstance = shadingInstance;
export default shadingInstance;
