// js/tools/annotations.js
import * as THREE from 'three';
import viewer from '../viewer.js';
import { notify } from './notifications.js';

class AnnotationManager {
  constructor() {
    this.isActive = false;
    this.annotations = [];
    this.annotationGroup = new THREE.Group();
    this.annotationGroup.name = 'annotationGroup';
    
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();
    this.nextId = 1;

    this.init();
  }

  init() {
    viewer.scene.add(this.annotationGroup);

    this.createUI();
    this.bindEvents();

    // Reset annotations when new model loaded
    window.addEventListener('model-loaded', () => {
      this.clearAll();
    });
  }

  createUI() {
    // 1. Add Annotation Toolbar Button
    const toolbar = document.querySelector('.toolbar');
    const exportWrapper = toolbar.querySelector('.dropdown-wrapper:last-child');
    
    const annotBtn = document.createElement('button');
    annotBtn.id = 'tb-annotate';
    annotBtn.className = 'tb-btn';
    annotBtn.title = 'Add 3D Spatial Annotation Pin';
    annotBtn.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
    `;
    
    if (exportWrapper) {
      toolbar.insertBefore(annotBtn, exportWrapper);
    } else {
      toolbar.appendChild(annotBtn);
    }

    // 2. Add Annotation Modal Dialog
    const modal = document.createElement('div');
    modal.id = 'annotation-modal';
    modal.className = 'annotation-modal glass-panel hidden';
    modal.innerHTML = `
      <div class="annot-modal-header">
        <h4 id="annot-modal-title">New 3D Annotation</h4>
        <button id="annot-modal-close" class="tour-close-btn">&times;</button>
      </div>
      <div class="annot-modal-body">
        <label class="annot-label">Title / Issue Summary:
          <input type="text" id="annot-input-title" class="annot-input" placeholder="e.g. Clearance Tolerance Issue" maxlength="60">
        </label>
        <label class="annot-label">Severity:
          <select id="annot-input-severity" class="annot-select">
            <option value="info">ℹ️ Informational Note</option>
            <option value="warning" selected>⚠️ Warning / Review Needed</option>
            <option value="critical">🚨 Critical Defect / Reject</option>
          </select>
        </label>
        <label class="annot-label">Detailed Description:
          <textarea id="annot-input-desc" class="annot-textarea" rows="3" placeholder="Describe engineering details or inspection notes..."></textarea>
        </label>
      </div>
      <div class="annot-modal-footer">
        <button id="annot-cancel-btn" class="btn-secondary">Cancel</button>
        <button id="annot-save-btn" class="btn-primary">Save Pin</button>
      </div>
    `;

    // 3. Add Annotation List Drawer / Sidebar Tab
    const sidebar = document.getElementById('sidebar');
    const annotSection = document.createElement('div');
    annotSection.className = 'sidebar-section';
    annotSection.id = 'sidebar-annotations-section';
    annotSection.innerHTML = `
      <div class="section-header" style="justify-content: space-between;">
        <div style="display: flex; align-items: center; gap: 8px;">
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
          <h3>Annotations (<span id="annot-count">0</span>)</h3>
        </div>
        <button id="annot-export-json" class="btn-chip" title="Export Annotations to JSON">JSON</button>
      </div>
      <div id="annot-list" class="annot-list-container">
        <span class="inspector-placeholder">No annotations placed yet. Click Pin tool to add.</span>
      </div>
    `;

    sidebar.appendChild(annotSection);

    const style = document.createElement('style');
    style.textContent = `
      .annotation-modal {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        width: 360px;
        z-index: 200;
        padding: 20px;
        display: flex;
        flex-direction: column;
        gap: 14px;
        box-shadow: 0 25px 60px rgba(0, 0, 0, 0.8);
      }
      .annot-modal-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .annot-modal-header h4 {
        font-size: 1rem;
        font-weight: 600;
        color: var(--accent-primary);
      }
      .annot-modal-body {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .annot-label {
        font-size: 0.8rem;
        color: var(--text-secondary);
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .annot-input, .annot-select, .annot-textarea {
        background: rgba(15, 23, 42, 0.8);
        border: 1px solid var(--border-color);
        border-radius: 8px;
        padding: 8px 10px;
        color: var(--text-primary);
        font-size: 0.85rem;
        outline: none;
      }
      .annot-input:focus, .annot-select:focus, .annot-textarea:focus {
        border-color: var(--accent-primary);
      }
      .annot-modal-footer {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
      }
      .btn-chip {
        background: rgba(45, 212, 191, 0.1);
        border: 1px solid var(--accent-primary);
        color: var(--accent-primary);
        padding: 2px 8px;
        border-radius: 6px;
        font-size: 0.75rem;
        cursor: pointer;
      }
      .btn-chip:hover {
        background: var(--accent-primary);
        color: #000;
      }
      .annot-list-container {
        display: flex;
        flex-direction: column;
        gap: 8px;
        max-height: 180px;
        overflow-y: auto;
      }
      .annot-item-card {
        background: rgba(30, 41, 59, 0.4);
        border: 1px solid var(--border-color);
        border-radius: 8px;
        padding: 8px 10px;
        cursor: pointer;
        transition: all 0.2s;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .annot-item-card:hover {
        background: rgba(45, 212, 191, 0.1);
        border-color: var(--accent-primary);
      }
      .annot-item-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .annot-badge {
        font-size: 0.75rem;
        font-weight: 700;
        padding: 2px 6px;
        border-radius: 4px;
      }
      .annot-badge.info { background: #0284c7; color: #fff; }
      .annot-badge.warning { background: #d97706; color: #fff; }
      .annot-badge.critical { background: #e11d48; color: #fff; }
      .annot-item-title {
        font-size: 0.85rem;
        font-weight: 600;
        color: var(--text-primary);
      }
      .annot-item-desc {
        font-size: 0.75rem;
        color: var(--text-secondary);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
    `;
    document.head.appendChild(style);
    document.body.appendChild(modal);

    this.modal = modal;
  }

  bindEvents() {
    const annotBtn = document.getElementById('tb-annotate');
    if (annotBtn) {
      annotBtn.addEventListener('click', () => this.toggle());
    }

    // Modal events
    const closeBtn = document.getElementById('annot-modal-close');
    const cancelBtn = document.getElementById('annot-cancel-btn');
    const saveBtn = document.getElementById('annot-save-btn');

    closeBtn.addEventListener('click', () => this.closeModal());
    cancelBtn.addEventListener('click', () => this.closeModal());
    saveBtn.addEventListener('click', () => this.saveCurrentAnnotation());

    // JSON export
    const exportJsonBtn = document.getElementById('annot-export-json');
    if (exportJsonBtn) {
      exportJsonBtn.addEventListener('click', () => this.exportJSON());
    }

    // Canvas click raycast
    viewer.container.addEventListener('click', (e) => {
      if (!this.isActive) return;
      this.handleCanvasClick(e);
    });
  }

  toggle() {
    this.isActive = !this.isActive;
    const btn = document.getElementById('tb-annotate');
    if (btn) btn.classList.toggle('active', this.isActive);

    viewer.container.style.cursor = this.isActive ? 'crosshair' : 'default';
  }

  handleCanvasClick(e) {
    const rect = viewer.renderer.domElement.getBoundingClientRect();
    this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.mouse, viewer.camera);
    if (!viewer.currentModel) return;

    const intersects = this.raycaster.intersectObjects(viewer.currentModel.children, true);
    if (intersects.length > 0) {
      const hitPoint = intersects[0].point;
      this.pendingPoint = hitPoint;
      this.openModal(hitPoint);
    }
  }

  openModal(point) {
    this.modal.classList.remove('hidden');
    document.getElementById('annot-input-title').value = `Inspection Point #${this.nextId}`;
    document.getElementById('annot-input-desc').value = '';
    document.getElementById('annot-input-title').focus();
  }

  closeModal() {
    this.modal.classList.add('hidden');
    this.pendingPoint = null;
  }

  saveCurrentAnnotation() {
    if (!this.pendingPoint) return;

    const title = document.getElementById('annot-input-title').value.trim() || `Point #${this.nextId}`;
    const severity = document.getElementById('annot-input-severity').value;
    const desc = document.getElementById('annot-input-desc').value.trim() || 'No description provided.';
    const id = this.nextId++;

    const item = {
      id: id,
      title: title,
      severity: severity,
      description: desc,
      position: {
        x: this.pendingPoint.x,
        y: this.pendingPoint.y,
        z: this.pendingPoint.z
      },
      createdAt: new Date().toISOString()
    };

    this.annotations.push(item);
    this.createPinSprite(item, this.pendingPoint);
    this.updateSidebarList();
    this.closeModal();
  }

  createPinSprite(item, position) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    // Pin circle
    let bgColor = '#0284c7';
    if (item.severity === 'warning') bgColor = '#d97706';
    if (item.severity === 'critical') bgColor = '#e11d48';

    ctx.beginPath();
    ctx.arc(64, 64, 52, 0, Math.PI * 2);
    ctx.fillStyle = bgColor;
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Number text
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 52px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`#${item.id}`, 64, 64);

    const texture = new THREE.CanvasTexture(canvas);
    const spriteMat = new THREE.SpriteMaterial({ map: texture, depthTest: false, depthWrite: false });
    const sprite = new THREE.Sprite(spriteMat);

    // Scaling
    let scale = 1.0;
    if (viewer.currentModel) {
      const box = new THREE.Box3().setFromObject(viewer.currentModel);
      const size = box.getSize(new THREE.Vector3());
      scale = Math.max(size.x, size.y, size.z) * 0.08;
    }
    sprite.scale.set(scale, scale, 1);
    sprite.position.copy(position);
    sprite.userData = { annotationId: item.id };

    this.annotationGroup.add(sprite);
  }

  updateSidebarList() {
    const list = document.getElementById('annot-list');
    const countSpan = document.getElementById('annot-count');
    if (countSpan) countSpan.textContent = this.annotations.length;

    if (this.annotations.length === 0) {
      list.innerHTML = `<span class="inspector-placeholder">No annotations placed yet.</span>`;
      return;
    }

    list.innerHTML = '';
    const allowedSeverities = new Set(['info', 'warning', 'critical']);
    this.annotations.forEach((item) => {
      const safeSeverity = allowedSeverities.has(item.severity) ? item.severity : 'info';
      const card = document.createElement('div');
      card.className = 'annot-item-card';

      const header = document.createElement('div');
      header.className = 'annot-item-header';

      const badge = document.createElement('span');
      badge.className = `annot-badge ${safeSeverity}`;
      badge.textContent = `#${item.id} ${safeSeverity.toUpperCase()}`;

      const titleEl = document.createElement('span');
      titleEl.className = 'annot-item-title';
      titleEl.textContent = item.title;

      header.appendChild(badge);
      header.appendChild(titleEl);

      const descEl = document.createElement('div');
      descEl.className = 'annot-item-desc';
      descEl.textContent = item.description;

      card.appendChild(header);
      card.appendChild(descEl);

      card.addEventListener('click', () => {
        this.focusAnnotation(item);
      });

      list.appendChild(card);
    });
  }

  focusAnnotation(item) {
    const target = new THREE.Vector3(item.position.x, item.position.y, item.position.z);
    const dir = viewer.camera.position.clone().sub(viewer.controls.target).normalize();
    let dist = 10;
    if (viewer.currentModel) {
      const box = new THREE.Box3().setFromObject(viewer.currentModel);
      dist = Math.max(box.getSize(new THREE.Vector3()).x, 5) * 0.6;
    }
    const newCamPos = target.clone().addScaledVector(dir, dist);
    viewer.animateCamera(newCamPos, target, new THREE.Vector3(0, 1, 0), 400);
  }

  exportJSON() {
    if (this.annotations.length === 0) {
      notify('No annotations available to export.', 'warning');
      return;
    }

    const data = JSON.stringify(this.annotations, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aeroview_annotations_${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  clearAll() {
    while (this.annotationGroup.children.length > 0) {
      const child = this.annotationGroup.children[0];
      if (child.material) {
        if (child.material.map) child.material.map.dispose();
        child.material.dispose();
      }
      this.annotationGroup.remove(child);
    }
    this.annotations = [];
    this.nextId = 1;
    this.updateSidebarList();
  }
}

const annotationInstance = new AnnotationManager();
window.annotationInstance = annotationInstance;
export default annotationInstance;
