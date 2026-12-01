// js/walkthrough.js
import viewer from './viewer.js';
import animController from './animation.js';

class OnboardingTour {
  constructor() {
    this.tourSteps = [
      {
        title: 'Welcome to AeroView!',
        text: 'This is a premium, high-performance offline viewer for CAD designs, 3D printing models, and keyframe animations. Let\'s take a 30-second tour!',
        target: 'body'
      },
      {
        title: 'Drag & Drop Center',
        text: 'Simply drag and drop any file (DXF, STEP, IGES, STL, OBJ, PLY, FBX, DAE, glTF) directly onto the viewer. Files are loaded instantly entirely inside your browser.',
        target: '#drop-zone'
      },
      {
        title: 'Model Tree Explorer',
        text: 'View structural layers and entities of your loaded model, examine metadata, and click nodes to highlight them in 3D.',
        target: '#sidebar'
      },
      {
        title: 'Action Toolbar',
        text: 'Control viewer aspects: Fit View, Camera Mode (2D Ortho/3D Persp), Toggle Grid, select Lighting presets, measure distances, slice model internals, or export screenshots.',
        target: '.toolbar'
      },
      {
        title: 'Keyboard Shortcuts',
        text: 'Quickly trigger functions: [R] Reset view, [C] Camera mode, [G] Grid toggle, [M] Ruler, [S] Slice, [Space] Animation playback, and [Esc] to exit tools.',
        target: 'body'
      }
    ];
    this.currentStep = 0;
    this.modal = null;

    this.init();
  }

  init() {
    // 1. Setup Keyboard Shortcuts
    this.setupShortcuts();

    // 2. Setup Walkthrough Tour UI
    this.setupWalkthroughDOM();

    // 3. Show tour on first visit
    if (!localStorage.getItem('aeroview-onboarded')) {
      setTimeout(() => this.showStep(0), 1000);
    }
  }

  setupShortcuts() {
    const deactivatePointerTools = (exceptId = null) => {
      ['tb-measure', 'tb-calibrate', 'tb-annotate', 'tb-pen'].forEach((id) => {
        if (id === exceptId) return;
        const btn = document.getElementById(id);
        if (btn && btn.classList.contains('active')) {
          btn.click();
        }
      });
    };

    // Enforce mutual exclusion when user clicks pointer tools directly
    ['tb-measure', 'tb-calibrate', 'tb-annotate', 'tb-pen'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('click', () => {
          if (el.classList.contains('active')) {
            deactivatePointerTools(id);
          }
        });
      }
    });

    window.addEventListener('keydown', (e) => {
      // Ignore shortcut if user typing in inputs/selects
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;

      const key = e.key.toLowerCase();

      if (key === 'o') {
        const openBtn = document.getElementById('tb-open');
        if (openBtn) openBtn.click();
      }
      else if (key === 'r') {
        // Reset View
        if (viewer.currentModel) viewer.fitToView(viewer.currentModel);
      } 
      else if (key === 'q') {
        // Rotate 90 deg CCW
        viewer.rotateView2D(-90);
      }
      else if (key === 'e') {
        // Rotate 90 deg CW
        viewer.rotateView2D(90);
      }
      else if (key === 'h') {
        viewer.flipHorizontal();
      }
      else if (key === 'v') {
        viewer.flipVertical();
      }
      else if (key === '1') {
        viewer.setViewOrientation('top');
      }
      else if (key === '2') {
        viewer.setViewOrientation('front');
      }
      else if (key === '3') {
        viewer.setViewOrientation('right');
      }
      else if (key === '4') {
        viewer.setViewOrientation('isometric');
      } 
      else if (key === 'w') {
        // Toggle Wireframe Mode
        if (window.shadingInstance) {
          window.shadingInstance.toggleWireframe();
        }
      }
      else if (key === 'g') {
        // Toggle Grid
        viewer.toggleGrid();
        const gridBtn = document.getElementById('tb-grid');
        if (gridBtn) gridBtn.classList.toggle('active', viewer.grid.visible);
      } 
      else if (key === 'c') {
        // Toggle Camera Mode
        const currentMode = viewer.camera === viewer.cameraPersp ? 'orthographic' : 'perspective';
        viewer.setCameraMode(currentMode);
      } 
      else if (key === 'm') {
        // Toggle Measurement Ruler
        const btn = document.getElementById('tb-measure');
        if (btn) btn.click();
      }
      else if (key === 'k') {
        // Toggle Scale Calibration
        const btn = document.getElementById('tb-calibrate');
        if (btn) btn.click();
      }
      else if (key === 'p') {
        // Toggle 2D Redline Pen
        const btn = document.getElementById('tb-pen');
        if (btn) btn.click();
      }
      else if (key === 'b') {
        // Toggle Viewpoint Bookmarks
        const btn = document.getElementById('tb-bookmarks');
        if (btn) btn.click();
      }
      else if (key === 's') {
        // Toggle Section Slicing
        const btn = document.getElementById('tb-section');
        if (btn) btn.click();
      } 
      else if (key === 'x') {
        // Toggle Explode Assembly
        const btn = document.getElementById('tb-explode');
        if (btn) btn.click();
      }
      else if (key === 'a') {
        // Toggle 3D Annotations
        const btn = document.getElementById('tb-annotate');
        if (btn) btn.click();
      }
      else if (key === 'f') {
        // Toggle Performance Diagnostics HUD
        if (window.diagnosticsInstance) {
          window.diagnosticsInstance.toggle();
        }
      }
      else if (key === 't') {
        // Cycle Themes
        if (window.themeInstance) {
          const keys = Object.keys(window.themeInstance.themes);
          const nextIdx = (keys.indexOf(window.themeInstance.currentTheme) + 1) % keys.length;
          window.themeInstance.applyTheme(keys[nextIdx]);
        }
      }
      else if (e.key === ' ') {
        // Play/Pause animations
        e.preventDefault(); // prevent page scroll
        animController.togglePlay();
      } 
      else if (e.key === 'Escape') {
        // Close modals & drop-zone (when model loaded) and deactivate all active tools
        const dropZone = document.getElementById('drop-zone');
        if (dropZone && dropZone.classList.contains('active') && viewer.currentModel) {
          dropZone.classList.remove('active');
        }
        if (window.annotationInstance && !window.annotationInstance.modal.classList.contains('hidden')) {
          window.annotationInstance.closeModal();
        }
        if (window.gridSettingsInstance) window.gridSettingsInstance.toggle(false);
        if (window.bookmarksInstance) window.bookmarksInstance.toggle(false);

        ['tb-measure', 'tb-calibrate', 'tb-annotate', 'tb-pen', 'tb-section', 'tb-explode', 'tb-crosshair'].forEach((id) => {
          const btn = document.getElementById(id);
          if (btn && btn.classList.contains('active')) {
            btn.click();
          }
        });
      }
    });
  }

  setupWalkthroughDOM() {
    const modal = document.createElement('div');
    modal.id = 'tour-modal';
    modal.className = 'tour-modal glass-panel hidden';
    modal.innerHTML = `
      <div class="tour-header">
        <h4 id="tour-title"></h4>
        <button id="tour-close" class="tour-close-btn">&times;</button>
      </div>
      <div class="tour-body">
        <p id="tour-text"></p>
      </div>
      <div class="tour-footer">
        <span id="tour-progress">1 / 5</span>
        <button id="tour-next" class="btn-primary">Next Step</button>
      </div>
    `;

    const style = document.createElement('style');
    style.textContent = `
      .tour-modal {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        z-index: 1000;
        padding: 24px;
        width: 380px;
        max-width: 90%;
        display: flex;
        flex-direction: column;
        gap: 16px;
        box-shadow: 0 20px 50px rgba(0,0,0,0.6);
        transition: opacity var(--transition-speed);
      }
      .tour-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .tour-header h4 {
        font-size: 1.1rem;
        font-weight: 600;
        color: var(--accent-primary);
      }
      .tour-close-btn {
        background: none;
        border: none;
        color: var(--text-secondary);
        font-size: 1.5rem;
        cursor: pointer;
      }
      .tour-body p {
        font-size: 0.9rem;
        color: var(--text-secondary);
        line-height: 1.5;
      }
      .tour-footer {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-top: 8px;
      }
      #tour-progress {
        font-size: 0.8rem;
        color: var(--text-muted);
      }
      .tour-highlight {
        outline: 2px solid var(--accent-primary) !important;
        box-shadow: 0 0 20px var(--glow-color) !important;
      }
    `;

    document.head.appendChild(style);
    document.body.appendChild(modal);

    this.modal = modal;

    // Events
    modal.querySelector('#tour-close').addEventListener('click', () => this.endTour());
    modal.querySelector('#tour-next').addEventListener('click', () => this.nextStep());
  }

  showStep(idx) {
    this.currentStep = idx;
    const step = this.tourSteps[idx];
    
    // Clear previous highlight
    document.querySelectorAll('.tour-highlight').forEach((el) => {
      el.classList.remove('tour-highlight');
    });

    // Apply new highlight if targeted
    if (step.target !== 'body') {
      const targetEl = document.querySelector(step.target);
      if (targetEl) {
        targetEl.classList.add('tour-highlight');
      }
    }

    this.modal.querySelector('#tour-title').textContent = step.title;
    this.modal.querySelector('#tour-text').textContent = step.text;
    this.modal.querySelector('#tour-progress').textContent = `${idx + 1} / ${this.tourSteps.length}`;
    
    const nextBtn = this.modal.querySelector('#tour-next');
    if (idx === this.tourSteps.length - 1) {
      nextBtn.textContent = 'Get Started';
    } else {
      nextBtn.textContent = 'Next Step';
    }

    this.modal.classList.remove('hidden');
  }

  nextStep() {
    if (this.currentStep < this.tourSteps.length - 1) {
      this.showStep(this.currentStep + 1);
    } else {
      this.endTour();
    }
  }

  endTour() {
    this.modal.classList.add('hidden');
    document.querySelectorAll('.tour-highlight').forEach((el) => {
      el.classList.remove('tour-highlight');
    });
    localStorage.setItem('aeroview-onboarded', 'true');
  }
}

// Instantiate
export default new OnboardingTour();
