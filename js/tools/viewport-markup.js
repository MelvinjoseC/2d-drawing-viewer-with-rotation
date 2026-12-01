// js/tools/viewport-markup.js
import viewer from '../viewer.js';

class ViewportMarkupTool {
  constructor() {
    this.isActive = false;
    this.mode = 'pen'; // 'pen', 'arrow', 'rect'
    this.color = '#f43f5e'; // redlining default
    this.lineWidth = 3;
    this.history = [];
    this.currentPath = [];
    this.isDrawing = false;
    this.dpr = 1;

    this.canvas = null;
    this.ctx = null;
    this.panelElement = null;

    this.init();
  }

  init() {
    this.createCanvas();
    this.createUI();
    this.bindEvents();
  }

  createCanvas() {
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'markup-canvas-overlay';
    this.canvas.className = 'markup-canvas hidden';
    this.ctx = this.canvas.getContext('2d');

    const style = document.createElement('style');
    style.textContent = `
      .markup-canvas {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        z-index: 45;
        cursor: crosshair;
        pointer-events: auto;
        touch-action: none;
      }
      .markup-panel {
        position: absolute;
        top: 80px;
        left: 24px;
        z-index: 60;
        padding: 10px 14px;
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }
      .color-dot {
        width: 20px;
        height: 20px;
        border-radius: 50%;
        cursor: pointer;
        border: 2px solid transparent;
        transition: transform 0.15s, border-color 0.15s;
      }
      .color-dot.active {
        border-color: #ffffff;
        transform: scale(1.2);
      }
    `;

    document.head.appendChild(style);
    viewer.container.appendChild(this.canvas);
    this.resizeCanvas();
  }

  createUI() {
    const panel = document.createElement('div');
    panel.id = 'markup-toolbar-panel';
    panel.className = 'markup-panel glass-panel hidden';
    panel.innerHTML = `
      <span style="font-size: 0.8rem; font-weight: 600; color: var(--accent-primary);">✏️ 2D Redline</span>
      <div style="display: flex; gap: 6px; align-items: center;">
        <div class="color-dot active" data-color="#f43f5e" style="background: #f43f5e;"></div>
        <div class="color-dot" data-color="#2dd4bf" style="background: #2dd4bf;"></div>
        <div class="color-dot" data-color="#eab308" style="background: #eab308;"></div>
        <div class="color-dot" data-color="#ffffff" style="background: #ffffff;"></div>
      </div>
      <select id="markup-tool-mode" class="anim-select" style="min-width: 90px; padding: 4px 8px; font-size: 0.75rem;">
        <option value="pen">Pen</option>
        <option value="arrow">Arrow</option>
        <option value="rect">Box</option>
      </select>
      <button id="markup-undo-btn" class="btn-chip" style="padding: 2px 8px;">Undo</button>
      <button id="markup-clear-btn" class="btn-chip" style="padding: 2px 8px; color: var(--accent-danger);">Clear</button>
      <button id="markup-close-btn" class="btn-chip" style="padding: 2px 6px;">✕</button>
    `;

    viewer.container.appendChild(panel);
    this.panelElement = panel;
  }

  resizeCanvas() {
    if (!this.canvas || !this.ctx) return;
    const width = Math.max(1, viewer.container.clientWidth);
    const height = Math.max(1, viewer.container.clientHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.floor(width * this.dpr);
    this.canvas.height = Math.floor(height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.redrawAll();
  }

  bindEvents() {
    window.addEventListener('resize', () => this.resizeCanvas());
    window.addEventListener('model-loaded', () => this.clear());
    window.addEventListener('model-cleared', () => this.clear());

    const btn = document.getElementById('tb-pen');
    if (btn) {
      btn.addEventListener('click', () => this.toggle());
    }

    const closeBtn = document.getElementById('markup-close-btn');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => this.toggle(false));
    }

    // Color dots
    this.panelElement.querySelectorAll('.color-dot').forEach(dot => {
      dot.addEventListener('click', () => {
        this.panelElement.querySelectorAll('.color-dot').forEach(d => d.classList.remove('active'));
        dot.classList.add('active');
        this.color = dot.dataset.color;
      });
    });

    const modeSelect = document.getElementById('markup-tool-mode');
    if (modeSelect) {
      modeSelect.addEventListener('change', (e) => {
        this.mode = e.target.value;
      });
    }

    const undoBtn = document.getElementById('markup-undo-btn');
    if (undoBtn) {
      undoBtn.addEventListener('click', () => this.undo());
    }

    const clearBtn = document.getElementById('markup-clear-btn');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => this.clear());
    }

    // Pointer drawing (mouse + touch + stylus)
    let startX = 0;
    let startY = 0;

    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.isActive) return;
      this.isDrawing = true;
      if (this.canvas.setPointerCapture) {
        try {
          this.canvas.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if synthetic event has no active pointer
        }
      }
      const rect = this.canvas.getBoundingClientRect();
      startX = e.clientX - rect.left;
      startY = e.clientY - rect.top;

      if (this.mode === 'pen') {
        this.currentPath = [{ x: startX, y: startY }];
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.isDrawing || !this.isActive) return;
      const rect = this.canvas.getBoundingClientRect();
      const currX = e.clientX - rect.left;
      const currY = e.clientY - rect.top;

      if (this.mode === 'pen') {
        this.currentPath.push({ x: currX, y: currY });
        this.redrawAll();
        this.drawPath(this.currentPath, this.color, this.lineWidth);
      } else if (this.mode === 'arrow' || this.mode === 'rect') {
        this.redrawAll();
        if (this.mode === 'arrow') this.drawArrow(startX, startY, currX, currY, this.color, this.lineWidth);
        else this.drawRect(startX, startY, currX, currY, this.color, this.lineWidth);
      }
    });

    const endDraw = (e) => {
      if (!this.isDrawing || !this.isActive) return;
      this.isDrawing = false;
      const rect = this.canvas.getBoundingClientRect();
      const endX = Number.isFinite(e.clientX) ? e.clientX - rect.left : startX;
      const endY = Number.isFinite(e.clientY) ? e.clientY - rect.top : startY;

      if (this.mode === 'pen') {
        if (this.currentPath.length > 1) {
          this.history.push({ type: 'pen', path: [...this.currentPath], color: this.color, width: this.lineWidth });
        }
        this.currentPath = [];
      } else if (Math.hypot(endX - startX, endY - startY) >= 3) {
        if (this.mode === 'arrow') {
          this.history.push({ type: 'arrow', x1: startX, y1: startY, x2: endX, y2: endY, color: this.color, width: this.lineWidth });
        } else if (this.mode === 'rect') {
          this.history.push({ type: 'rect', x1: startX, y1: startY, x2: endX, y2: endY, color: this.color, width: this.lineWidth });
        }
      }
      this.redrawAll();
    };

    this.canvas.addEventListener('pointerup', endDraw);
    this.canvas.addEventListener('pointercancel', endDraw);
  }

  toggle(visible) {
    this.isActive = visible !== undefined ? visible : !this.isActive;
    const btn = document.getElementById('tb-pen');
    if (btn) btn.classList.toggle('active', this.isActive);

    if (this.canvas) this.canvas.classList.toggle('hidden', !this.isActive);
    if (this.panelElement) this.panelElement.classList.toggle('hidden', !this.isActive);
    if (this.isActive) this.resizeCanvas();
  }

  drawPath(path, color, width) {
    if (path.length < 2) return;
    this.ctx.beginPath();
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = width;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.ctx.moveTo(path[0].x, path[0].y);
    for (let i = 1; i < path.length; i++) {
      this.ctx.lineTo(path[i].x, path[i].y);
    }
    this.ctx.stroke();
  }

  drawArrow(x1, y1, x2, y2, color, width) {
    const headlen = 14;
    const angle = Math.atan2(y2 - y1, x2 - x1);
    this.ctx.beginPath();
    this.ctx.strokeStyle = color;
    this.ctx.fillStyle = color;
    this.ctx.lineWidth = width;
    this.ctx.moveTo(x1, y1);
    this.ctx.lineTo(x2, y2);
    this.ctx.stroke();

    // Arrowhead
    this.ctx.beginPath();
    this.ctx.moveTo(x2, y2);
    this.ctx.lineTo(x2 - headlen * Math.cos(angle - Math.PI / 6), y2 - headlen * Math.sin(angle - Math.PI / 6));
    this.ctx.lineTo(x2 - headlen * Math.cos(angle + Math.PI / 6), y2 - headlen * Math.sin(angle + Math.PI / 6));
    this.ctx.closePath();
    this.ctx.fill();
  }

  drawRect(x1, y1, x2, y2, color, width) {
    this.ctx.beginPath();
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = width;
    this.ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
  }

  redrawAll() {
    if (!this.ctx || !this.canvas) return;
    const width = this.canvas.width / (this.dpr || 1);
    const height = this.canvas.height / (this.dpr || 1);
    this.ctx.clearRect(0, 0, width, height);
    this.history.forEach(item => {
      if (item.type === 'pen') this.drawPath(item.path, item.color, item.width);
      else if (item.type === 'arrow') this.drawArrow(item.x1, item.y1, item.x2, item.y2, item.color, item.width);
      else if (item.type === 'rect') this.drawRect(item.x1, item.y1, item.x2, item.y2, item.color, item.width);
    });
  }

  undo() {
    this.history.pop();
    this.redrawAll();
  }

  clear() {
    this.history = [];
    this.currentPath = [];
    this.redrawAll();
  }
}

const markupInstance = new ViewportMarkupTool();
window.markupInstance = markupInstance;
export default markupInstance;
