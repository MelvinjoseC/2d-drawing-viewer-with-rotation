// js/tools/explode.js
import * as THREE from 'three';
import viewer from '../viewer.js';

class ExplodeTool {
  constructor() {
    this.isActive = false;
    this.uiContainer = null;
    this.explodeFactor = 0.0;
    this.explodeAxis = 'radial'; // 'radial', 'x', 'y', 'z'
    this.meshData = [];

    this.init();
  }

  init() {
    this.createUI();

    const btn = document.getElementById('tb-explode');
    if (btn) {
      btn.addEventListener('click', () => this.toggle());
    }

    // Reset when new model loaded or cleared
    window.addEventListener('model-loaded', () => {
      this.cacheModelMeshes();
      if (this.isActive) {
        this.resetExplosion();
      }
    });

    window.addEventListener('model-cleared', () => {
      this.meshData = [];
      this.explodeFactor = 0;
      const slider = this.uiContainer?.querySelector('#explode-slider');
      const valText = this.uiContainer?.querySelector('#explode-val');
      if (slider) slider.value = 0;
      if (valText) valText.textContent = '0%';
    });
  }

  createUI() {
    const panel = document.createElement('div');
    panel.id = 'explode-panel';
    panel.className = 'explode-panel glass-panel hidden';
    panel.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center;">
        <div class="explode-title">Explode Assembly</div>
        <button id="explode-close-btn" class="btn-chip" title="Close Explode Panel" style="padding: 2px 8px;">✕</button>
      </div>
      
      <div class="axis-select">
        <label><input type="radio" name="explode-axis" value="radial" checked> Radial</label>
        <label><input type="radio" name="explode-axis" value="x"> X-Axis</label>
        <label><input type="radio" name="explode-axis" value="y"> Y-Axis</label>
        <label><input type="radio" name="explode-axis" value="z"> Z-Axis</label>
      </div>

      <div class="slider-container">
        <div class="slider-header-row">
          <span class="slider-label">Dispersal Factor:</span>
          <span id="explode-val" class="slider-val">0%</span>
        </div>
        <input type="range" id="explode-slider" min="0" max="200" value="0" class="clip-slider">
      </div>
      <button id="explode-reset-btn" class="btn-secondary">Reset Parts</button>
    `;

    const style = document.createElement('style');
    style.textContent = `
      .explode-panel {
        position: absolute;
        bottom: 96px;
        right: 24px;
        z-index: 55;
        padding: 16px 20px;
        width: 290px;
        display: flex;
        flex-direction: column;
        gap: 12px;
        transition: opacity var(--transition-speed);
      }
      .explode-title {
        font-size: 0.9rem;
        font-weight: 600;
        text-transform: uppercase;
        color: var(--accent-primary);
        letter-spacing: 0.5px;
      }
      .slider-header-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .slider-val {
        font-size: 0.8rem;
        font-weight: 600;
        color: var(--accent-primary);
      }
      .btn-secondary {
        padding: 6px 14px;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid var(--border-color);
        border-radius: 8px;
        color: var(--text-secondary);
        font-size: 0.8rem;
        cursor: pointer;
        transition: all 0.2s;
      }
      .btn-secondary:hover {
        background: rgba(45, 212, 191, 0.15);
        color: var(--text-primary);
        border-color: var(--accent-primary);
      }
    `;
    document.head.appendChild(style);
    document.body.appendChild(panel);

    this.uiContainer = panel;

    // Events
    panel.querySelectorAll('input[name="explode-axis"]').forEach((radio) => {
      radio.addEventListener('change', (e) => {
        this.explodeAxis = e.target.value;
        this.applyExplosion();
      });
    });

    const slider = panel.querySelector('#explode-slider');
    const valText = panel.querySelector('#explode-val');
    slider.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      this.explodeFactor = val / 100;
      valText.textContent = `${val}%`;
      this.applyExplosion();
    });

    const resetBtn = panel.querySelector('#explode-reset-btn');
    resetBtn.addEventListener('click', () => {
      this.resetExplosion();
    });

    const closeBtn = panel.querySelector('#explode-close-btn');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => this.toggle(false));
    }
  }

  toggle(visible) {
    this.isActive = visible !== undefined ? visible : !this.isActive;
    const btn = document.getElementById('tb-explode');
    if (btn) btn.classList.toggle('active', this.isActive);

    if (this.isActive) {
      this.cacheModelMeshes();
      this.uiContainer.classList.remove('hidden');
    } else {
      this.uiContainer.classList.add('hidden');
      this.resetExplosion();
    }
  }

  cacheModelMeshes() {
    this.meshData = [];
    if (!viewer.currentModel) return;

    viewer.currentModel.updateMatrixWorld(true);
    const modelBox = new THREE.Box3().setFromObject(viewer.currentModel);
    if (modelBox.isEmpty()) return;

    const modelCenter = modelBox.getCenter(new THREE.Vector3());
    const modelSize = modelBox.getSize(new THREE.Vector3());
    const maxDim = Math.max(modelSize.x, modelSize.y, modelSize.z) || 10;

    let index = 0;
    viewer.currentModel.traverse((child) => {
      if (child.isMesh) {
        if (!child.userData.origPosition) {
          child.userData.origPosition = child.position.clone();
        }

        const meshBox = new THREE.Box3().setFromObject(child);
        const meshCenter = meshBox.isEmpty() ? modelCenter.clone() : meshBox.getCenter(new THREE.Vector3());

        const direction = meshCenter.clone().sub(modelCenter);
        if (direction.lengthSq() < 0.001) {
          const theta = (index * 137.5 * Math.PI) / 180;
          direction.set(Math.cos(theta), Math.sin(theta) * 0.5, Math.sin(theta));
        }
        direction.normalize();

        this.meshData.push({
          mesh: child,
          origPosition: child.userData.origPosition.clone(),
          direction,
          distance: maxDim * 0.8
        });
        index++;
      }
    });
  }

  applyExplosion() {
    if (!viewer.currentModel) return;
    if (this.meshData.length === 0) {
      this.cacheModelMeshes();
    }

    viewer.currentModel.updateMatrixWorld(true);

    this.meshData.forEach((item) => {
      const { mesh, origPosition, direction, distance } = item;
      const offsetMag = distance * this.explodeFactor;
      const worldDelta = new THREE.Vector3();

      if (this.explodeAxis === 'radial') {
        worldDelta.copy(direction).multiplyScalar(offsetMag);
      } else if (this.explodeAxis === 'x') {
        worldDelta.x = (direction.x >= 0 ? 1 : -1) * offsetMag;
      } else if (this.explodeAxis === 'y') {
        worldDelta.y = (direction.y >= 0 ? 1 : -1) * offsetMag;
      } else if (this.explodeAxis === 'z') {
        worldDelta.z = (direction.z >= 0 ? 1 : -1) * offsetMag;
      }

      const worldTarget = origPosition.clone();
      if (mesh.parent) {
        worldTarget.applyMatrix4(mesh.parent.matrixWorld);
        worldTarget.add(worldDelta);
        mesh.parent.worldToLocal(worldTarget);
      } else {
        worldTarget.add(worldDelta);
      }

      mesh.position.copy(worldTarget);
    });
  }

  resetExplosion() {
    this.explodeFactor = 0;
    const slider = this.uiContainer.querySelector('#explode-slider');
    const valText = this.uiContainer.querySelector('#explode-val');
    if (slider) slider.value = 0;
    if (valText) valText.textContent = '0%';

    this.meshData.forEach((item) => {
      item.mesh.position.copy(item.origPosition);
    });
  }
}

const explodeInstance = new ExplodeTool();
window.explodeInstance = explodeInstance;
export default explodeInstance;
