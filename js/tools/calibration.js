// js/tools/calibration.js
import * as THREE from 'three';
import viewer from '../viewer.js';
import { notify } from './notifications.js';
import { calculateScaleFactor } from '../utils/cad-math.js';

class CalibrationTool {
  constructor() {
    this.isActive = false;
    this.points = [];
    this.markers = [];
    this.tempLine = null;
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();
    this.calibrationGroup = new THREE.Group();
    this.calibrationGroup.name = 'calibrationGroup';

    this.panelElement = null;
    this.init();
  }

  init() {
    viewer.scene.add(this.calibrationGroup);
    this.createUI();
    this.bindEvents();
  }

  createUI() {
    const panel = document.createElement('div');
    panel.id = 'calibration-panel';
    panel.className = 'calibration-panel glass-panel hidden';
    panel.innerHTML = `
      <div class="calib-header">
        <span class="calib-title">📐 Drawing Scale Calibration</span>
        <button id="calib-close" class="btn-chip" style="padding: 2px 8px;">✕</button>
      </div>
      <p id="calib-instruction" class="calib-instruction">Click 2 points across a known dimension on your 2D drawing or model.</p>
      <div id="calib-form" class="calib-form hidden">
        <div class="calib-row">
          <span>Current Distance:</span>
          <strong id="calib-current-dist">0.000</strong>
        </div>
        <div class="calib-row">
          <label>Target Real Dimension:</label>
          <div style="display: flex; gap: 6px;">
            <input type="number" id="calib-target-input" value="100.0" step="any" class="anim-select" style="flex: 1; min-width: 0;">
            <select id="calib-unit-select" class="anim-select" style="width: 75px;">
              <option value="mm">mm</option>
              <option value="cm">cm</option>
              <option value="m">m</option>
              <option value="in">in</option>
              <option value="ft">ft</option>
            </select>
          </div>
        </div>
        <button id="calib-apply-btn" class="btn-chip" style="background: rgba(45, 212, 191, 0.25); color: var(--accent-primary); width: 100%; margin-top: 6px;">
          Calibrate & Rescale
        </button>
      </div>
    `;

    const style = document.createElement('style');
    style.textContent = `
      .calibration-panel {
        position: absolute;
        bottom: 96px;
        left: 24px;
        z-index: 56;
        padding: 16px;
        width: 320px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .calib-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        border-bottom: 1px solid var(--border-color);
        padding-bottom: 8px;
      }
      .calib-title {
        font-weight: 600;
        font-size: 0.9rem;
        color: var(--accent-primary);
      }
      .calib-instruction {
        font-size: 0.8rem;
        color: var(--text-muted);
        line-height: 1.4;
      }
      .calib-form {
        display: flex;
        flex-direction: column;
        gap: 8px;
        font-size: 0.85rem;
      }
      .calib-row {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
    `;

    document.head.appendChild(style);
    viewer.container.appendChild(panel);
    this.panelElement = panel;
  }

  bindEvents() {
    const btn = document.getElementById('tb-calibrate');
    if (btn) {
      btn.addEventListener('click', () => this.toggle());
    }

    const closeBtn = document.getElementById('calib-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => this.toggle(false));
    }

    let downX = 0;
    let downY = 0;

    viewer.container.addEventListener('mousedown', (e) => {
      downX = e.clientX;
      downY = e.clientY;
    });

    viewer.container.addEventListener('click', (e) => {
      if (!this.isActive) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;
      this.handleClick(e);
    });

    window.addEventListener('model-loaded', () => this.clearAll());
    window.addEventListener('model-cleared', () => this.clearAll());

    const applyBtn = document.getElementById('calib-apply-btn');
    if (applyBtn) {
      applyBtn.addEventListener('click', () => this.applyCalibration());
    }
  }

  toggle(visible) {
    this.isActive = visible !== undefined ? visible : !this.isActive;
    const btn = document.getElementById('tb-calibrate');
    if (btn) btn.classList.toggle('active', this.isActive);

    viewer.container.style.cursor = this.isActive ? 'crosshair' : 'default';

    if (this.panelElement) {
      this.panelElement.classList.toggle('hidden', !this.isActive);
    }

    if (!this.isActive) {
      this.clearAll();
    }
  }

  getIntersection(e) {
    const rect = viewer.renderer.domElement.getBoundingClientRect();
    this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.mouse, viewer.camera);

    if (viewer.currentModel) {
      const hits = this.raycaster.intersectObjects(viewer.currentModel.children, true);
      if (hits.length > 0) return hits[0].point;
    }

    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const pt = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(ground, pt) ? pt : null;
  }

  getMarkerRadius() {
    if (!viewer.currentModel) return 0.25;
    const box = new THREE.Box3().setFromObject(viewer.currentModel);
    if (box.isEmpty()) return 0.25;
    const size = box.getSize(new THREE.Vector3());
    return Math.max(0.02, Math.max(size.x, size.y, size.z) * 0.015);
  }

  handleClick(e) {
    if (this.points.length >= 2) return;
    const pt = this.getIntersection(e);
    if (!pt) return;

    this.points.push(pt);
    this.addMarker(pt);

    if (this.points.length === 1) {
      const instr = document.getElementById('calib-instruction');
      if (instr) instr.textContent = 'Point 1 selected. Click second point to measure reference span.';
    } else if (this.points.length === 2) {
      this.showCalibrationForm();
    }
  }

  addMarker(position) {
    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(this.getMarkerRadius(), 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e })
    );
    marker.position.copy(position);
    this.calibrationGroup.add(marker);
    this.markers.push(marker);
  }

  showCalibrationForm() {
    const p1 = this.points[0];
    const p2 = this.points[1];
    const currentDist = p1.distanceTo(p2);

    // Draw reference line
    const geom = new THREE.BufferGeometry().setFromPoints([p1, p2]);
    const line = new THREE.Line(geom, new THREE.LineBasicMaterial({ color: 0xf43f5e, linewidth: 2 }));
    this.calibrationGroup.add(line);

    const distEl = document.getElementById('calib-current-dist');
    if (distEl) distEl.textContent = currentDist.toFixed(4);

    const form = document.getElementById('calib-form');
    if (form) form.classList.remove('hidden');

    const instr = document.getElementById('calib-instruction');
    if (instr) instr.textContent = 'Enter known real-world dimension below:';
  }

  applyCalibration() {
    if (this.points.length < 2 || !viewer.currentModel) return;

    const targetInput = document.getElementById('calib-target-input');
    const unitSelect = document.getElementById('calib-unit-select');
    const targetVal = parseFloat(targetInput ? targetInput.value : 0);
    const unit = unitSelect ? unitSelect.value : 'mm';

    const scaleFactor = calculateScaleFactor(this.points[0], this.points[1], targetVal);
    if (!scaleFactor) {
      notify('Enter a valid positive target dimension and non-zero span.', 'warning');
      return;
    }

    viewer.currentModel.scale.multiplyScalar(scaleFactor);
    viewer.currentModel.updateMatrixWorld(true);

    if (window.gridSettingsInstance) {
      window.gridSettingsInstance.unit = unit;
      const gridSelect = document.getElementById('grid-unit-select');
      if (gridSelect) gridSelect.value = unit;
      localStorage.setItem('aeroview-grid-unit', unit);
      window.gridSettingsInstance.updateLabels();
    }

    if (window.explodeInstance) {
      window.explodeInstance.cacheModelMeshes();
    }

    viewer.fitToView(viewer.currentModel);
    viewer.updateShadowCamera(viewer.currentModel);
    this.clearAll();
    this.toggle(false);

    notify(`Model calibrated (${scaleFactor.toFixed(3)}x) in ${unit}.`, 'success');

    // Dispatch update event
    window.dispatchEvent(new CustomEvent('model-rescaled', {
      detail: { scaleFactor, targetVal, unit }
    }));
  }

  clearAll() {
    while (this.calibrationGroup.children.length > 0) {
      const c = this.calibrationGroup.children[0];
      if (c.geometry) c.geometry.dispose();
      if (c.material) c.material.dispose();
      this.calibrationGroup.remove(c);
    }
    this.points = [];
    this.markers = [];
    const form = document.getElementById('calib-form');
    if (form) form.classList.add('hidden');
    const instr = document.getElementById('calib-instruction');
    if (instr) instr.textContent = 'Click 2 points across a known dimension on your 2D drawing or model.';
  }
}

const calibrationInstance = new CalibrationTool();
window.calibrationInstance = calibrationInstance;
export default calibrationInstance;
