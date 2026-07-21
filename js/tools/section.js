// js/tools/section.js
import * as THREE from 'three';
import viewer from '../viewer.js';

class SectionTool {
  constructor() {
    this.isActive = false;
    this.uiContainer = null;
    this.clipPlane = null;
    
    this.activeAxis = 'z'; // default Z clipping
    this.clipOffset = 0.0;
    this.bounds = { min: -10, max: 10 };

    this.init();
  }

  init() {
    const btn = document.getElementById('tb-section');
    if (btn) {
      btn.addEventListener('click', () => this.toggle());
    }

    this.createUI();

    // Reset clipping when a new model is loaded
    window.addEventListener('model-loaded', (e) => {
      this.resetClippingBounds(e.detail.object);
    });
  }

  createUI() {
    const panel = document.createElement('div');
    panel.id = 'section-panel';
    panel.className = 'section-panel glass-panel hidden';
    panel.innerHTML = `
      <div class="section-title">Section Plane Cutting</div>
      
      <div class="axis-select">
        <label><input type="radio" name="clip-axis" value="x"> X-Axis</label>
        <label><input type="radio" name="clip-axis" value="y"> Y-Axis</label>
        <label><input type="radio" name="clip-axis" value="z" checked> Z-Axis</label>
      </div>

      <div class="slider-container">
        <span class="slider-label">Plane Position:</span>
        <input type="range" id="clip-slider" min="-100" max="100" value="0" class="clip-slider">
      </div>
    `;
    
    // Inject stylesheet specifically for section plane panel
    const style = document.createElement('style');
    style.textContent = `
      .section-panel {
        position: absolute;
        bottom: 96px;
        right: 24px;
        z-index: 55;
        padding: 16px 20px;
        width: 280px;
        display: flex;
        flex-direction: column;
        gap: 12px;
        transition: opacity var(--transition-speed);
      }
      .section-title {
        font-size: 0.9rem;
        font-weight: 600;
        text-transform: uppercase;
        color: var(--accent-primary);
        letter-spacing: 0.5px;
      }
      .axis-select {
        display: flex;
        justify-content: space-between;
        font-size: 0.85rem;
      }
      .axis-select label {
        display: flex;
        align-items: center;
        gap: 4px;
        cursor: pointer;
      }
      .axis-select input {
        accent-color: var(--accent-primary);
      }
      .slider-container {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .slider-label {
        font-size: 0.8rem;
        color: var(--text-secondary);
      }
      .clip-slider {
        width: 100%;
        -webkit-appearance: none;
        appearance: none;
        background: rgba(255, 255, 255, 0.08);
        height: 6px;
        border-radius: 3px;
        outline: none;
        cursor: pointer;
      }
      .clip-slider::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 14px;
        height: 14px;
        border-radius: 50%;
        background: var(--accent-primary);
        cursor: pointer;
        box-shadow: 0 0 6px var(--glow-color);
      }
    `;
    
    document.head.appendChild(style);
    document.body.appendChild(panel);

    this.uiContainer = panel;

    // Bind UI events
    panel.querySelectorAll('input[name="clip-axis"]').forEach((radio) => {
      radio.addEventListener('change', (e) => {
        this.activeAxis = e.target.value;
        this.updateClippingPlane();
      });
    });

    const slider = panel.querySelector('#clip-slider');
    slider.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value); // -100 to 100 range
      const ratio = (val + 100) / 200; // 0 to 1
      this.clipOffset = this.bounds.min + ratio * (this.bounds.max - this.bounds.min);
      this.updateClippingPlane();
    });
  }

  toggle() {
    this.isActive = !this.isActive;
    const btn = document.getElementById('tb-section');
    if (btn) btn.classList.toggle('active', this.isActive);
    
    if (this.isActive) {
      this.uiContainer.classList.remove('hidden');
      viewer.renderer.localClippingEnabled = true;
      this.updateClippingPlane();
    } else {
      this.uiContainer.classList.add('hidden');
      // Clear clipping planes
      viewer.renderer.clippingPlanes = [];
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

  resetClippingBounds(object) {
    if (!object) return;
    const box = new THREE.Box3().setFromObject(object);
    
    // Default to active axis bounds
    this.updateBounds(box);
    
    // Set offset to middle of model
    this.clipOffset = (this.bounds.min + this.bounds.max) / 2;
    const slider = this.uiContainer.querySelector('#clip-slider');
    if (slider) slider.value = 0; // reset slider to center

    if (this.isActive) {
      this.updateClippingPlane();
    }
  }

  updateBounds(box) {
    if (this.activeAxis === 'x') {
      this.bounds = { min: box.min.x, max: box.max.x };
    } else if (this.activeAxis === 'y') {
      this.bounds = { min: box.min.y, max: box.max.y };
    } else {
      this.bounds = { min: box.min.z, max: box.max.z };
    }
  }

  updateClippingPlane() {
    if (!this.isActive) return;

    // Redetermine bounds from model bounding box to adjust range
    if (viewer.currentModel) {
      const box = new THREE.Box3().setFromObject(viewer.currentModel);
      this.updateBounds(box);
    }

    let normal;
    if (this.activeAxis === 'x') {
      normal = new THREE.Vector3(-1, 0, 0); // cut along X
    } else if (this.activeAxis === 'y') {
      normal = new THREE.Vector3(0, -1, 0); // cut along Y
    } else {
      normal = new THREE.Vector3(0, 0, -1); // cut along Z
    }

    // Define clipping plane
    // Constant is the distance from the origin along the normal vector
    // A clipping plane cuts away pixels that have negative distance: dot(point, normal) + constant < 0
    this.clipPlane = new THREE.Plane(normal, this.clipOffset);

    // Apply global clipping planes to renderer
    viewer.renderer.clippingPlanes = [this.clipPlane];
    
    // Apply local clipping planes to all model meshes
    viewer.scene.traverse((child) => {
      if (child.isMesh && child.material) {
        const applyClipping = (mat) => {
          mat.clippingPlanes = [this.clipPlane];
          mat.clipShadows = true;
        };
        
        if (Array.isArray(child.material)) {
          child.material.forEach(applyClipping);
        } else {
          applyClipping(child.material);
        }
      }
    });
  }
}

export default new SectionTool();
