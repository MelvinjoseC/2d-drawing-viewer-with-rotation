// js/tools/section.js
import * as THREE from 'three';
import viewer from '../viewer.js';

class SectionTool {
  constructor() {
    this.isActive = false;
    this.uiContainer = null;
    this.planesState = {
      x: { enabled: false, offsetRatio: 0, invert: false },
      y: { enabled: false, offsetRatio: 0, invert: false },
      z: { enabled: true, offsetRatio: 0, invert: false }
    };
    this.helpersGroup = new THREE.Group();
    this.helpersGroup.name = 'sectionHelpersGroup';

    this.init();
  }

  init() {
    viewer.scene.add(this.helpersGroup);

    const btn = document.getElementById('tb-section');
    if (btn) {
      btn.addEventListener('click', () => this.toggle());
    }

    this.createUI();

    window.addEventListener('model-loaded', (e) => {
      this.resetClippingBounds(e.detail.object);
    });
  }

  createUI() {
    const panel = document.createElement('div');
    panel.id = 'section-panel';
    panel.className = 'section-panel glass-panel hidden';
    panel.innerHTML = `
      <div class="section-title">Tri-Axial Section Clipping</div>
      
      <!-- Axis X -->
      <div class="axis-control-block">
        <div class="axis-row-header">
          <label><input type="checkbox" id="clip-enable-x"> <strong>X-Plane</strong></label>
          <label class="flip-label"><input type="checkbox" id="clip-flip-x"> Invert</label>
        </div>
        <input type="range" id="clip-slider-x" min="-100" max="100" value="0" class="clip-slider" disabled>
      </div>

      <!-- Axis Y -->
      <div class="axis-control-block">
        <div class="axis-row-header">
          <label><input type="checkbox" id="clip-enable-y"> <strong>Y-Plane</strong></label>
          <label class="flip-label"><input type="checkbox" id="clip-flip-y"> Invert</label>
        </div>
        <input type="range" id="clip-slider-y" min="-100" max="100" value="0" class="clip-slider" disabled>
      </div>

      <!-- Axis Z -->
      <div class="axis-control-block">
        <div class="axis-row-header">
          <label><input type="checkbox" id="clip-enable-z" checked> <strong>Z-Plane</strong></label>
          <label class="flip-label"><input type="checkbox" id="clip-flip-z"> Invert</label>
        </div>
        <input type="range" id="clip-slider-z" min="-100" max="100" value="0" class="clip-slider">
      </div>
    `;

    const style = document.createElement('style');
    style.textContent = `
      .section-panel {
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
      .section-title {
        font-size: 0.85rem;
        font-weight: 600;
        text-transform: uppercase;
        color: var(--accent-primary);
        letter-spacing: 0.5px;
        border-bottom: 1px solid var(--border-color);
        padding-bottom: 6px;
      }
      .axis-control-block {
        display: flex;
        flex-direction: column;
        gap: 6px;
        background: rgba(255, 255, 255, 0.03);
        padding: 8px 10px;
        border-radius: 8px;
        border: 1px solid var(--border-color);
      }
      .axis-row-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 0.82rem;
      }
      .axis-row-header label {
        display: flex;
        align-items: center;
        gap: 5px;
        cursor: pointer;
      }
      .flip-label {
        font-size: 0.75rem;
        color: var(--text-muted);
      }
      .clip-slider {
        width: 100%;
        -webkit-appearance: none;
        appearance: none;
        background: rgba(255, 255, 255, 0.08);
        height: 5px;
        border-radius: 3px;
        outline: none;
        cursor: pointer;
      }
      .clip-slider:disabled {
        opacity: 0.3;
        cursor: not-allowed;
      }
      .clip-slider::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 14px;
        height: 14px;
        border-radius: 50%;
        background: var(--accent-primary);
        cursor: pointer;
      }
    `;

    document.head.appendChild(style);
    viewer.container.appendChild(panel);
    this.uiContainer = panel;

    // Bind Axis controls
    ['x', 'y', 'z'].forEach(axis => {
      const enableCb = panel.querySelector(`#clip-enable-${axis}`);
      const flipCb = panel.querySelector(`#clip-flip-${axis}`);
      const slider = panel.querySelector(`#clip-slider-${axis}`);

      if (enableCb) {
        enableCb.addEventListener('change', (e) => {
          this.planesState[axis].enabled = e.target.checked;
          if (slider) slider.disabled = !e.target.checked;
          this.updateClippingPlanes();
        });
      }

      if (flipCb) {
        flipCb.addEventListener('change', (e) => {
          this.planesState[axis].invert = e.target.checked;
          this.updateClippingPlanes();
        });
      }

      if (slider) {
        slider.addEventListener('input', (e) => {
          const val = parseFloat(e.target.value);
          this.planesState[axis].offsetRatio = val / 100; // -1 to 1
          this.updateClippingPlanes();
        });
      }
    });
  }

  toggle() {
    this.isActive = !this.isActive;
    const btn = document.getElementById('tb-section');
    if (btn) btn.classList.toggle('active', this.isActive);

    if (this.isActive) {
      this.uiContainer.classList.remove('hidden');
      viewer.renderer.localClippingEnabled = true;
      this.updateClippingPlanes();
    } else {
      this.uiContainer.classList.add('hidden');
      viewer.renderer.clippingPlanes = [];
      this.clearHelpers();
      viewer.scene.traverse((child) => {
        if (child.isMesh && child.material) {
          if (Array.isArray(child.material)) {
            child.material.forEach(m => m.clippingPlanes = []);
          } else {
            child.material.clippingPlanes = [];
          }
        }
      });
    }
  }

  clearHelpers() {
    while (this.helpersGroup.children.length > 0) {
      const c = this.helpersGroup.children[0];
      if (c.geometry) c.geometry.dispose();
      if (c.material) c.material.dispose();
      this.helpersGroup.remove(c);
    }
  }

  resetClippingBounds(object) {
    if (!object) return;
    this.planesState.x.offsetRatio = 0;
    this.planesState.y.offsetRatio = 0;
    this.planesState.z.offsetRatio = 0;

    ['x', 'y', 'z'].forEach(axis => {
      const slider = this.uiContainer.querySelector(`#clip-slider-${axis}`);
      if (slider) slider.value = 0;
    });

    if (this.isActive) {
      this.updateClippingPlanes();
    }
  }

  updateClippingPlanes() {
    if (!this.isActive || !viewer.currentModel) return;

    this.clearHelpers();
    const box = new THREE.Box3().setFromObject(viewer.currentModel);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);

    const activePlanes = [];

    ['x', 'y', 'z'].forEach(axis => {
      const state = this.planesState[axis];
      if (!state.enabled) return;

      let normal = new THREE.Vector3();
      let pos = center[axis] + (state.offsetRatio * (size[axis] / 2));

      if (axis === 'x') normal.set(-1, 0, 0);
      else if (axis === 'y') normal.set(0, -1, 0);
      else normal.set(0, 0, -1);

      if (state.invert) normal.negate();

      // Plane equation: dot(P, normal) + constant = 0 => constant = -dot(P_on_plane, normal)
      const ptOnPlane = center.clone();
      ptOnPlane[axis] = pos;
      const constant = -ptOnPlane.dot(normal);

      const plane = new THREE.Plane(normal, constant);
      activePlanes.push(plane);

      // Add visual section helper
      const planeHelper = new THREE.PlaneHelper(plane, maxDim * 1.2, axis === 'x' ? 0xf43f5e : (axis === 'y' ? 0x2dd4bf : 0xa855f7));
      this.helpersGroup.add(planeHelper);
    });

    viewer.renderer.clippingPlanes = activePlanes;

    viewer.scene.traverse((child) => {
      if (child.isMesh && child.material) {
        const applyPlanes = (mat) => {
          mat.clippingPlanes = activePlanes;
          mat.clipShadows = true;
        };
        if (Array.isArray(child.material)) child.material.forEach(applyPlanes);
        else applyPlanes(child.material);
      }
    });
  }
}

export default new SectionTool();
