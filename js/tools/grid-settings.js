// js/tools/grid-settings.js
import * as THREE from 'three';
import viewer from '../viewer.js';

class GridSettingsTool {
  constructor() {
    this.unit = localStorage.getItem('aeroview-grid-unit') || 'mm';
    this.size = parseFloat(localStorage.getItem('aeroview-grid-size')) || 50;
    this.divisions = parseInt(localStorage.getItem('aeroview-grid-divs')) || 50;
    this.unitMultipliers = {
      mm: 1.0,
      cm: 10.0,
      m: 1000.0,
      in: 25.4,
      ft: 304.8
    };

    this.panelElement = null;
    this.init();
  }

  init() {
    this.createUI();
    this.bindEvents();
  }

  createUI() {
    const panel = document.createElement('div');
    panel.id = 'grid-settings-panel';
    panel.className = 'grid-settings-panel glass-panel hidden';
    panel.innerHTML = `
      <div class="grid-settings-header">
        <h4>CAD Grid & Metrology Units</h4>
        <button id="grid-settings-close" class="btn-chip" style="padding: 2px 8px;">✕</button>
      </div>
      <div class="grid-field">
        <label>Unit Standard:</label>
        <select id="grid-unit-select" class="anim-select" style="min-width: 140px;">
          <option value="mm" ${this.unit === 'mm' ? 'selected' : ''}>Millimeters (mm)</option>
          <option value="cm" ${this.unit === 'cm' ? 'selected' : ''}>Centimeters (cm)</option>
          <option value="m" ${this.unit === 'm' ? 'selected' : ''}>Meters (m)</option>
          <option value="in" ${this.unit === 'in' ? 'selected' : ''}>Inches (in)</option>
          <option value="ft" ${this.unit === 'ft' ? 'selected' : ''}>Feet (ft)</option>
        </select>
      </div>
      <div class="grid-field">
        <label>Grid Extent: <span id="grid-size-val">${this.size}</span> <span class="grid-unit-lbl">${this.unit}</span></label>
        <input type="range" id="grid-size-slider" min="10" max="500" step="10" value="${this.size}" class="timeline-slider">
      </div>
      <div class="grid-field">
        <label>Subdivisions: <span id="grid-divs-val">${this.divisions}</span></label>
        <input type="range" id="grid-divs-slider" min="10" max="100" step="5" value="${this.divisions}" class="timeline-slider">
      </div>
      <div class="grid-footer">
        <span class="grid-spacing-tag">Pitch: <strong id="grid-pitch-tag">${(this.size / this.divisions).toFixed(2)}</strong> <span class="grid-unit-lbl">${this.unit}</span>/div</span>
      </div>
    `;

    const style = document.createElement('style');
    style.textContent = `
      .grid-settings-panel {
        position: absolute;
        top: 80px;
        left: 340px;
        z-index: 60;
        padding: 16px;
        width: 290px;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .grid-settings-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        border-bottom: 1px solid var(--border-color);
        padding-bottom: 8px;
      }
      .grid-settings-header h4 {
        font-size: 0.95rem;
        color: var(--accent-primary);
        font-weight: 600;
      }
      .grid-field {
        display: flex;
        flex-direction: column;
        gap: 6px;
        font-size: 0.85rem;
        color: var(--text-secondary);
      }
      .grid-footer {
        border-top: 1px solid var(--border-color);
        padding-top: 8px;
        display: flex;
        justify-content: space-between;
        font-size: 0.8rem;
      }
      .grid-spacing-tag {
        color: var(--accent-primary);
        font-family: monospace;
      }
    `;

    document.head.appendChild(style);
    viewer.container.appendChild(panel);
    this.panelElement = panel;
  }

  bindEvents() {
    // Add contextmenu / double click on grid button to open settings
    const gridBtn = document.getElementById('tb-grid');
    if (gridBtn) {
      gridBtn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        this.toggle();
      });
    }

    const closeBtn = document.getElementById('grid-settings-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => this.toggle(false));
    }

    const unitSelect = document.getElementById('grid-unit-select');
    if (unitSelect) {
      unitSelect.addEventListener('change', (e) => {
        this.unit = e.target.value;
        localStorage.setItem('aeroview-grid-unit', this.unit);
        this.rebuildGrid();
        this.updateLabels();
      });
    }

    const sizeSlider = document.getElementById('grid-size-slider');
    if (sizeSlider) {
      sizeSlider.addEventListener('input', (e) => {
        this.size = parseFloat(e.target.value);
        localStorage.setItem('aeroview-grid-size', this.size);
        this.rebuildGrid();
        this.updateLabels();
      });
    }

    const divsSlider = document.getElementById('grid-divs-slider');
    if (divsSlider) {
      divsSlider.addEventListener('input', (e) => {
        this.divisions = parseInt(e.target.value);
        localStorage.setItem('aeroview-grid-divs', this.divisions);
        this.rebuildGrid();
        this.updateLabels();
      });
    }
  }

  toggle(visible) {
    if (this.panelElement) {
      if (visible !== undefined) {
        this.panelElement.classList.toggle('hidden', !visible);
      } else {
        this.panelElement.classList.toggle('hidden');
      }
    }
  }

  updateLabels() {
    const sizeVal = document.getElementById('grid-size-val');
    const divsVal = document.getElementById('grid-divs-val');
    const pitchTag = document.getElementById('grid-pitch-tag');

    if (sizeVal) sizeVal.textContent = this.size;
    if (divsVal) divsVal.textContent = this.divisions;
    if (pitchTag) pitchTag.textContent = (this.size / this.divisions).toFixed(2);
    this.panelElement?.querySelectorAll('.grid-unit-lbl').forEach((el) => {
      el.textContent = this.unit;
    });
  }

  rebuildGrid() {
    if (!viewer.helpersGroup || !viewer.grid) return;

    const wasVisible = viewer.grid.visible;
    viewer.helpersGroup.remove(viewer.grid);
    if (viewer.grid.geometry) viewer.grid.geometry.dispose();
    if (viewer.grid.material) {
      if (Array.isArray(viewer.grid.material)) viewer.grid.material.forEach(m => m.dispose());
      else viewer.grid.material.dispose();
    }

    // Primary/secondary colors matching active themeInstance
    const themeInst = window.themeInstance;
    const theme = themeInst ? themeInst.themes[themeInst.currentTheme] : null;
    const colorPrimary = theme ? theme.gridPrimary : '#2dd4bf';
    const colorSecondary = theme ? theme.gridSecondary : '#1e293b';

    viewer.grid = new THREE.GridHelper(this.size, this.divisions, colorPrimary, colorSecondary);
    viewer.grid.position.y = -0.01;
    viewer.grid.visible = wasVisible;
    viewer.helpersGroup.add(viewer.grid);
  }
}

const gridSettingsInstance = new GridSettingsTool();
window.gridSettingsInstance = gridSettingsInstance;
export default gridSettingsInstance;
