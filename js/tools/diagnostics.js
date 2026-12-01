// js/tools/diagnostics.js
import viewer from '../viewer.js';

class DiagnosticsMonitor {
  constructor() {
    this.isVisible = true;
    this.container = null;
    this.frameCount = 0;
    this.lastTime = performance.now();
    this.fps = 60;
    this.frameTime = 16.6;
    
    this.init();
  }

  init() {
    this.createUI();
    this.detectGPU();
    this.startLoop();
  }

  createUI() {
    const hud = document.createElement('div');
    hud.id = 'diagnostics-hud';
    hud.className = 'diagnostics-hud glass-panel';
    hud.innerHTML = `
      <div class="hud-header">
        <span class="hud-title">⚡ WebGL Telemetry</span>
        <button id="hud-minimize-btn" class="hud-min-btn">&minus;</button>
      </div>
      <div id="hud-body" class="hud-body">
        <div class="hud-metric">
          <span class="hud-label">FPS:</span>
          <span id="hud-fps" class="hud-val-bold">60</span>
        </div>
        <div class="hud-metric">
          <span class="hud-label">Frame Time:</span>
          <span id="hud-time" class="hud-val">16.6 ms</span>
        </div>
        <div class="hud-metric">
          <span class="hud-label">Draw Calls:</span>
          <span id="hud-calls" class="hud-val">0</span>
        </div>
        <div class="hud-metric">
          <span class="hud-label">Triangles:</span>
          <span id="hud-triangles" class="hud-val">0</span>
        </div>
        <div class="hud-metric">
          <span class="hud-label">Geometries:</span>
          <span id="hud-geoms" class="hud-val">0</span>
        </div>
        <div class="hud-metric hud-gpu-row">
          <span class="hud-label">GPU:</span>
          <span id="hud-gpu" class="hud-val hud-gpu-text">Detecting...</span>
        </div>
      </div>
    `;

    const style = document.createElement('style');
    style.textContent = `
      .diagnostics-hud {
        position: absolute;
        bottom: 24px;
        left: 24px;
        z-index: 45;
        padding: 10px 14px;
        border-radius: 12px;
        min-width: 190px;
        font-size: 0.75rem;
        display: flex;
        flex-direction: column;
        gap: 6px;
        user-select: none;
        box-shadow: 0 4px 20px rgba(0, 0, 0, 0.4);
      }
      .hud-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        border-bottom: 1px solid var(--border-color);
        padding-bottom: 4px;
      }
      .hud-title {
        font-weight: 700;
        color: var(--accent-primary);
        font-size: 0.75rem;
        letter-spacing: 0.5px;
      }
      .hud-min-btn {
        background: none;
        border: none;
        color: var(--text-secondary);
        cursor: pointer;
        font-size: 1rem;
        line-height: 1;
      }
      .hud-body {
        display: flex;
        flex-direction: column;
        gap: 3px;
      }
      .hud-metric {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .hud-label {
        color: var(--text-muted);
      }
      .hud-val {
        color: var(--text-secondary);
        font-family: monospace;
      }
      .hud-val-bold {
        color: var(--accent-primary);
        font-weight: 700;
        font-family: monospace;
      }
      .hud-gpu-row {
        margin-top: 2px;
        padding-top: 4px;
        border-top: 1px dashed var(--border-color);
      }
      .hud-gpu-text {
        max-width: 120px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 0.7rem;
      }
    `;
    document.head.appendChild(style);
    document.getElementById('viewer-container').appendChild(hud);

    this.container = hud;

    const minBtn = hud.querySelector('#hud-minimize-btn');
    const body = hud.querySelector('#hud-body');
    minBtn.addEventListener('click', () => {
      body.classList.toggle('hidden');
      minBtn.innerHTML = body.classList.contains('hidden') ? '+' : '&minus;';
    });
  }

  detectGPU() {
    try {
      const gl = viewer.renderer.getContext();
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = debugInfo
        ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)
        : gl.getParameter(gl.RENDERER);
      const gpuSpan = document.getElementById('hud-gpu');
      if (gpuSpan && renderer) {
        gpuSpan.textContent = String(renderer).replace(/(ANGLE|Direct3D11 vs_5_0 ps_5_0|\(R\)|\(TM\))/gi, '').trim();
        gpuSpan.title = renderer;
      }
    } catch (e) {
      console.warn('Could not detect WebGL GPU info', e);
    }
  }

  startLoop() {
    const updateStats = () => {
      requestAnimationFrame(updateStats);
      if (viewer.isContextLost || document.hidden || !this.isVisible) {
        this.lastTime = performance.now();
        this.frameCount = 0;
        return;
      }

      this.frameCount++;
      const now = performance.now();
      const delta = now - this.lastTime;

      if (delta >= 500) {
        this.fps = Math.round((this.frameCount * 1000) / delta);
        this.frameTime = (delta / this.frameCount).toFixed(1);
        this.frameCount = 0;
        this.lastTime = now;

        const fpsEl = document.getElementById('hud-fps');
        const timeEl = document.getElementById('hud-time');
        const callsEl = document.getElementById('hud-calls');
        const trisEl = document.getElementById('hud-triangles');
        const geomsEl = document.getElementById('hud-geoms');

        if (fpsEl) {
          fpsEl.textContent = this.fps;
          fpsEl.style.color = this.fps >= 50 ? 'var(--accent-primary)' : (this.fps >= 30 ? '#f59e0b' : 'var(--accent-danger)');
        }
        if (timeEl) timeEl.textContent = `${this.frameTime} ms`;

        if (viewer.renderer && viewer.renderer.info) {
          const info = viewer.renderer.info;
          if (callsEl) callsEl.textContent = info.render.calls.toLocaleString();
          if (trisEl) trisEl.textContent = info.render.triangles.toLocaleString();
          if (geomsEl) geomsEl.textContent = info.memory.geometries.toLocaleString();
        }
      }
    };

    updateStats();
  }

  toggle() {
    this.isVisible = !this.isVisible;
    if (this.container) {
      this.container.classList.toggle('hidden', !this.isVisible);
    }
  }
}

const diagnosticsInstance = new DiagnosticsMonitor();
window.diagnosticsInstance = diagnosticsInstance;
export default diagnosticsInstance;
