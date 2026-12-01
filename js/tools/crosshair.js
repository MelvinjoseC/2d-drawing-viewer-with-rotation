// js/tools/crosshair.js
import * as THREE from 'three';
import viewer from '../viewer.js';

class CrosshairTool {
  constructor() {
    this.isActive = false;
    this.hudElement = null;
    this.reticleElement = null;
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); // Ground plane fallback

    this.init();
  }

  init() {
    this.createUI();
    this.bindEvents();
  }

  createUI() {
    // 1. Telemetry HUD badge
    this.hudElement = document.createElement('div');
    this.hudElement.id = 'coords-telemetry-hud';
    this.hudElement.className = 'coords-hud glass-panel hidden';
    this.hudElement.innerHTML = `
      <div class="coords-row"><span class="coord-label">X:</span> <span id="coord-x">0.000</span></div>
      <div class="coords-row"><span class="coord-label">Y:</span> <span id="coord-y">0.000</span></div>
      <div class="coords-row"><span class="coord-label">Z:</span> <span id="coord-z">0.000</span></div>
      <div class="coords-badge">CAD World Pos</div>
    `;

    // 2. Reticle overlay (full screen crosshair lines)
    this.reticleElement = document.createElement('div');
    this.reticleElement.id = 'crosshair-reticle';
    this.reticleElement.className = 'crosshair-reticle-overlay hidden';
    this.reticleElement.innerHTML = `
      <div class="reticle-line reticle-h"></div>
      <div class="reticle-line reticle-v"></div>
      <div class="reticle-ring"></div>
    `;

    const style = document.createElement('style');
    style.textContent = `
      .coords-hud {
        position: absolute;
        bottom: 24px;
        right: 24px;
        z-index: 55;
        padding: 8px 14px;
        display: flex;
        align-items: center;
        gap: 12px;
        font-family: monospace;
        font-size: 0.85rem;
        border-radius: 8px;
        pointer-events: none;
        user-select: none;
      }
      .coords-row {
        display: flex;
        gap: 4px;
        align-items: center;
      }
      .coord-label {
        color: var(--accent-primary);
        font-weight: bold;
      }
      .coords-badge {
        font-size: 0.65rem;
        background: rgba(45, 212, 191, 0.15);
        color: var(--accent-primary);
        padding: 2px 6px;
        border-radius: 4px;
        text-transform: uppercase;
        font-family: 'Outfit', sans-serif;
      }
      .crosshair-reticle-overlay {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
        z-index: 40;
        overflow: hidden;
      }
      .reticle-line {
        position: absolute;
        background: rgba(45, 212, 191, 0.4);
      }
      .reticle-h {
        left: 0;
        width: 100%;
        height: 1px;
        transform: translateY(-50%);
      }
      .reticle-v {
        top: 0;
        height: 100%;
        width: 1px;
        transform: translateX(-50%);
      }
      .reticle-ring {
        position: absolute;
        width: 24px;
        height: 24px;
        border: 1px solid var(--accent-primary);
        border-radius: 50%;
        transform: translate(-50%, -50%);
        box-shadow: 0 0 8px rgba(45, 212, 191, 0.4);
      }
    `;

    document.head.appendChild(style);
    viewer.container.appendChild(this.hudElement);
    viewer.container.appendChild(this.reticleElement);
  }

  bindEvents() {
    const btn = document.getElementById('tb-crosshair');
    if (btn) {
      btn.addEventListener('click', () => this.toggle());
    }

    viewer.container.addEventListener('mousemove', (e) => {
      this.handleMouseMove(e);
    });

    viewer.container.addEventListener('mouseleave', () => {
      if (this.isActive) {
        this.reticleElement.classList.add('hidden');
      }
    });

    viewer.container.addEventListener('mouseenter', () => {
      if (this.isActive) {
        this.reticleElement.classList.remove('hidden');
      }
    });
  }

  toggle() {
    this.isActive = !this.isActive;
    const btn = document.getElementById('tb-crosshair');
    if (btn) btn.classList.toggle('active', this.isActive);

    if (this.isActive) {
      this.hudElement.classList.remove('hidden');
      this.reticleElement.classList.remove('hidden');
      viewer.container.style.cursor = 'crosshair';
    } else {
      this.hudElement.classList.add('hidden');
      this.reticleElement.classList.add('hidden');
      viewer.container.style.cursor = 'default';
    }
  }

  handleMouseMove(e) {
    if (!this.isActive) return;

    const rect = viewer.renderer.domElement.getBoundingClientRect();
    const clientX = e.clientX - rect.left;
    const clientY = e.clientY - rect.top;

    // Update 2D Screen Reticle
    const hLine = this.reticleElement.querySelector('.reticle-h');
    const vLine = this.reticleElement.querySelector('.reticle-v');
    const ring = this.reticleElement.querySelector('.reticle-ring');

    if (hLine) hLine.style.top = `${clientY}px`;
    if (vLine) vLine.style.left = `${clientX}px`;
    if (ring) {
      ring.style.left = `${clientX}px`;
      ring.style.top = `${clientY}px`;
    }

    // Compute 3D Coordinates via Raycaster
    this.mouse.x = (clientX / rect.width) * 2 - 1;
    this.mouse.y = -(clientY / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.mouse, viewer.camera);

    let worldPoint = null;

    if (viewer.currentModel) {
      const intersects = this.raycaster.intersectObject(viewer.currentModel, true).filter((hit) => {
        let curr = hit.object;
        while (curr) {
          if (!curr.visible) return false;
          curr = curr.parent;
        }
        return true;
      });
      if (intersects.length > 0) {
        worldPoint = intersects[0].point;
      }
    }

    if (!worldPoint) {
      // Raycast to zero plane
      worldPoint = new THREE.Vector3();
      this.raycaster.ray.intersectPlane(this.plane, worldPoint);
    }

    if (worldPoint) {
      const elX = document.getElementById('coord-x');
      const elY = document.getElementById('coord-y');
      const elZ = document.getElementById('coord-z');
      if (elX) elX.textContent = worldPoint.x.toFixed(3);
      if (elY) elY.textContent = worldPoint.y.toFixed(3);
      if (elZ) elZ.textContent = worldPoint.z.toFixed(3);
    }
  }
}

const crosshairInstance = new CrosshairTool();
window.crosshairInstance = crosshairInstance;
export default crosshairInstance;
