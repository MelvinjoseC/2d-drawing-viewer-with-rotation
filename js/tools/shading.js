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

    const resetState = () => {
      this.clearEdges();
      this.currentMode = 'default';
      this.updateElevationLegend('default', 0, 0);
      const defaultItem = document.querySelector('.shading-mode-item[data-mode="default"]');
      if (defaultItem) {
        document.querySelectorAll('.shading-mode-item').forEach(l => l.classList.remove('active'));
        defaultItem.classList.add('active');
      }
    };

    window.addEventListener('model-loaded', resetState);
    window.addEventListener('model-cleared', resetState);
  }

  clearEdges() {
    while (this.edgeGroup.children.length > 0) {
      const child = this.edgeGroup.children[0];
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
      this.edgeGroup.remove(child);
    }
  }

  disposeTempResources(child) {
    if (child.userData.tempMaterial) {
      const disposeMat = (m) => m && typeof m.dispose === 'function' && m.dispose();
      if (Array.isArray(child.userData.tempMaterial)) {
        child.userData.tempMaterial.forEach(disposeMat);
      } else {
        disposeMat(child.userData.tempMaterial);
      }
      child.userData.tempMaterial = null;
    }

    if (child.userData.tempElevationGeom) {
      if (child.userData.originalGeometry) {
        child.geometry = child.userData.originalGeometry;
      }
      child.userData.tempElevationGeom.dispose();
      child.userData.tempElevationGeom = null;
    }
  }

  setRenderMode(mode) {
    if (!viewer.currentModel) {
      this.currentMode = mode;
      return;
    }

    this.currentMode = mode;
    this.clearEdges();

    viewer.currentModel.updateMatrixWorld(true);
    const modelBox = new THREE.Box3().setFromObject(viewer.currentModel);
    const minY = modelBox.isEmpty() ? 0 : modelBox.min.y;
    const maxY = modelBox.isEmpty() ? 1 : modelBox.max.y;
    const rangeY = Math.max(0.0001, maxY - minY);
    this.updateElevationLegend(mode, minY, maxY);

    viewer.currentModel.traverse((child) => {
      if (!child.isMesh) return;

      // Backup original material & geometry on first pass
      if (!child.userData.originalMaterial) {
        child.userData.originalMaterial = child.material;
      }
      if (!child.userData.originalGeometry) {
        child.userData.originalGeometry = child.geometry;
      }

      // Clean up any temporary GPU resources from previous shading mode
      this.disposeTempResources(child);

      const origMat = child.userData.originalMaterial;

      switch (mode) {
        case 'wireframe': {
          let tempMat;
          if (Array.isArray(origMat)) {
            tempMat = origMat.map(m => {
              const clone = m.clone();
              clone.wireframe = true;
              return clone;
            });
          } else {
            tempMat = origMat.clone();
            tempMat.wireframe = true;
          }
          child.userData.tempMaterial = tempMat;
          child.material = tempMat;
          break;
        }

        case 'shaded-edges': {
          child.material = origMat;

          try {
            const edgesGeom = new THREE.EdgesGeometry(child.geometry, 20);
            const edgeMat = new THREE.LineBasicMaterial({
              color: 0x0f172a,
              linewidth: 1.5,
              depthTest: true
            });
            const line = new THREE.LineSegments(edgesGeom, edgeMat);
            line.visible = child.visible;
            line.matrixAutoUpdate = false;
            line.matrix.copy(child.matrixWorld);
            this.edgeGroup.add(line);
          } catch (e) {
            console.warn('Could not generate edges for mesh', e);
          }
          break;
        }

        case 'xray': {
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
          child.userData.tempMaterial = xrayMat;
          child.material = xrayMat;
          break;
        }

        case 'clay': {
          const clayMat = new THREE.MeshStandardMaterial({
            color: 0xd4d4d8,
            roughness: 0.85,
            metalness: 0.05,
            flatShading: false,
            side: THREE.DoubleSide
          });
          child.userData.tempMaterial = clayMat;
          child.material = clayMat;
          break;
        }

        case 'normals': {
          const normMat = new THREE.MeshNormalMaterial({
            side: THREE.DoubleSide
          });
          child.userData.tempMaterial = normMat;
          child.material = normMat;
          break;
        }

        case 'hidden-line': {
          const baseMat = new THREE.MeshBasicMaterial({
            color: 0x080c10,
            polygonOffset: true,
            polygonOffsetFactor: 1,
            polygonOffsetUnits: 1
          });
          child.userData.tempMaterial = baseMat;
          child.material = baseMat;

          try {
            const edgesGeom = new THREE.EdgesGeometry(child.geometry, 15);
            const edgeMat = new THREE.LineBasicMaterial({ color: 0x2dd4bf });
            const line = new THREE.LineSegments(edgesGeom, edgeMat);
            line.visible = child.visible;
            line.matrixAutoUpdate = false;
            line.matrix.copy(child.matrixWorld);
            this.edgeGroup.add(line);
          } catch (e) {
            console.warn('Could not generate hidden line edges', e);
          }
          break;
        }

        case 'elevation': {
          if (child.geometry && child.geometry.attributes.position) {
            const pos = child.geometry.attributes.position;
            const count = pos.count;
            const colors = new Float32Array(count * 3);
            const color = new THREE.Color();
            const worldPos = new THREE.Vector3();

            for (let i = 0; i < count; i++) {
              worldPos.fromBufferAttribute(pos, i).applyMatrix4(child.matrixWorld);
              const t = Math.max(0, Math.min(1, (worldPos.y - minY) / rangeY));
              color.setHSL((1 - t) * 0.66, 1.0, 0.5);
              colors[i * 3] = color.r;
              colors[i * 3 + 1] = color.g;
              colors[i * 3 + 2] = color.b;
            }

            const elevGeom = child.geometry.clone();
            elevGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
            const elevMat = new THREE.MeshStandardMaterial({
              vertexColors: true,
              roughness: 0.35,
              metalness: 0.1,
              side: THREE.DoubleSide
            });
            child.userData.tempElevationGeom = elevGeom;
            child.userData.tempMaterial = elevMat;
            child.geometry = elevGeom;
            child.material = elevMat;
          }
          break;
        }

        case 'blueprint-tech': {
          const bpMat = new THREE.MeshBasicMaterial({
            color: 0x0f2238,
            polygonOffset: true,
            polygonOffsetFactor: 1,
            polygonOffsetUnits: 1
          });
          child.userData.tempMaterial = bpMat;
          child.material = bpMat;

          try {
            const edgesGeom = new THREE.EdgesGeometry(child.geometry, 12);
            const edgeMat = new THREE.LineBasicMaterial({ color: 0x67e8f9, linewidth: 2 });
            const line = new THREE.LineSegments(edgesGeom, edgeMat);
            line.visible = child.visible;
            line.matrixAutoUpdate = false;
            line.matrix.copy(child.matrixWorld);
            this.edgeGroup.add(line);
          } catch (e) {
            console.warn('Could not generate blueprint edges', e);
          }
          break;
        }

        case 'default':
        default: {
          child.material = origMat;
          break;
        }
      }
    });
  }

  updateElevationLegend(mode, minY, maxY) {
    let legend = document.getElementById('elevation-legend');
    if (mode === 'elevation') {
      if (!legend) {
        legend = document.createElement('div');
        legend.id = 'elevation-legend';
        legend.className = 'glass-panel';
        legend.style.cssText = `
          position: absolute;
          top: 80px;
          left: 340px;
          z-index: 50;
          padding: 10px 14px;
          display: flex;
          flex-direction: column;
          gap: 6px;
          font-size: 0.75rem;
          color: var(--text-primary);
        `;
        legend.innerHTML = `
          <div style="font-weight: 600; color: var(--accent-primary);">Elevation Contour (Y)</div>
          <div style="display: flex; align-items: center; gap: 8px;">
            <span id="elev-max-lbl" style="min-width: 45px; text-align: right;">+0.0</span>
            <div style="width: 140px; height: 10px; border-radius: 5px; background: linear-gradient(90deg, #3b82f6, #10b981, #eab308, #ef4444); border: 1px solid rgba(255,255,255,0.2);"></div>
            <span id="elev-min-lbl" style="min-width: 45px;">-0.0</span>
          </div>
        `;
        viewer.container.appendChild(legend);
      }
      legend.style.display = 'flex';
      const maxLbl = document.getElementById('elev-max-lbl');
      const minLbl = document.getElementById('elev-min-lbl');
      if (maxLbl) maxLbl.textContent = maxY.toFixed(2);
      if (minLbl) minLbl.textContent = minY.toFixed(2);
    } else if (legend) {
      legend.style.display = 'none';
    }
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
