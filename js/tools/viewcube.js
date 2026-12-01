// js/tools/viewcube.js
import * as THREE from 'three';
import viewer from '../viewer.js';

class ViewCubeGizmo {
  constructor() {
    this.container = null;
    this.cubeScene = null;
    this.cubeCamera = null;
    this.cubeRenderer = null;
    this.cubeMesh = null;
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();
    this.hoveredFace = null;
    this.normalTextures = [];
    this.hoverTextures = [];
    this.isContextLost = false;
    
    this.faceNames = ['RIGHT', 'LEFT', 'TOP', 'BOTTOM', 'FRONT', 'BACK'];
    this.faceViews = ['right', 'left', 'top', 'bottom', 'front', 'back'];

    this.init();
  }

  init() {
    this.createDOM();
    this.createScene();
    this.bindEvents();
    this.animate();
  }

  createDOM() {
    const gizmoDiv = document.createElement('div');
    gizmoDiv.id = 'viewcube-container';
    gizmoDiv.className = 'viewcube-container glass-panel';
    gizmoDiv.innerHTML = `
      <div class="compass-ring">
        <span class="compass-label north">N</span>
        <span class="compass-label east">E</span>
        <span class="compass-label south">S</span>
        <span class="compass-label west">W</span>
      </div>
      <div id="viewcube-canvas"></div>
    `;

    const style = document.createElement('style');
    style.textContent = `
      .viewcube-container {
        position: absolute;
        top: 80px;
        right: 24px;
        width: 120px;
        height: 120px;
        z-index: 50;
        border-radius: 16px;
        overflow: visible;
        display: flex;
        align-items: center;
        justify-content: center;
        user-select: none;
        cursor: grab;
        transition: transform 0.2s ease, box-shadow 0.2s ease;
      }
      .viewcube-container:hover {
        box-shadow: 0 0 20px rgba(45, 212, 191, 0.25);
      }
      #viewcube-canvas {
        width: 100%;
        height: 100%;
        border-radius: 14px;
        overflow: hidden;
      }
      .compass-ring {
        position: absolute;
        width: 110px;
        height: 110px;
        border-radius: 50%;
        border: 1px dashed rgba(45, 212, 191, 0.25);
        pointer-events: none;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .compass-label {
        position: absolute;
        font-size: 10px;
        font-weight: 700;
        color: var(--accent-primary);
        opacity: 0.7;
      }
      .compass-label.north { top: 2px; }
      .compass-label.south { bottom: 2px; }
      .compass-label.east  { right: 4px; }
      .compass-label.west  { left: 4px; }
    `;
    document.head.appendChild(style);
    document.getElementById('viewer-container').appendChild(gizmoDiv);

    this.container = document.getElementById('viewcube-canvas');
  }

  createFaceCanvas(text, isHovered = false) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    // Background
    ctx.fillStyle = isHovered ? '#14b8a6' : '#1e293b';
    ctx.fillRect(0, 0, 128, 128);

    // Border
    ctx.strokeStyle = isHovered ? '#ffffff' : '#2dd4bf';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 122, 122);

    // Text
    ctx.fillStyle = isHovered ? '#080c10' : '#f8fafc';
    ctx.font = 'bold 24px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 64, 64);

    return new THREE.CanvasTexture(canvas);
  }

  createScene() {
    this.cubeScene = new THREE.Scene();
    
    // Orthographic camera for clean CAD ViewCube look
    const size = 2.4;
    this.cubeCamera = new THREE.OrthographicCamera(-size, size, size, -size, 0.1, 50);
    this.cubeCamera.position.set(0, 0, 5);

    this.cubeRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    this.cubeRenderer.setSize(120, 120);
    this.cubeRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.container.appendChild(this.cubeRenderer.domElement);

    // Pre-cache normal and hover textures to eliminate per-hover GPU texture leaks
    this.normalTextures = this.faceNames.map((name) => this.createFaceCanvas(name, false));
    this.hoverTextures = this.faceNames.map((name) => this.createFaceCanvas(name, true));

    // Create 6 textured materials for cube faces
    this.materials = this.normalTextures.map((tex) => {
      return new THREE.MeshBasicMaterial({
        map: tex,
        transparent: false
      });
    });

    const geometry = new THREE.BoxGeometry(2, 2, 2);
    this.cubeMesh = new THREE.Mesh(geometry, this.materials);
    this.cubeScene.add(this.cubeMesh);

    // Add subtle wireframe outline around ViewCube
    const edgeGeom = new THREE.EdgesGeometry(geometry);
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x475569, linewidth: 2 });
    const edgeLines = new THREE.LineSegments(edgeGeom, edgeMat);
    this.cubeMesh.add(edgeLines);
  }

  bindEvents() {
    const dom = this.cubeRenderer.domElement;
    let downX = 0;
    let downY = 0;

    dom.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.isContextLost = true;
    });

    dom.addEventListener('webglcontextrestored', () => {
      this.isContextLost = false;
    });

    dom.addEventListener('mousedown', (e) => {
      downX = e.clientX;
      downY = e.clientY;
    });

    dom.addEventListener('mousemove', (e) => {
      const rect = dom.getBoundingClientRect();
      this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.mouse, this.cubeCamera);
      const intersects = this.raycaster.intersectObject(this.cubeMesh);

      if (intersects.length > 0) {
        const faceIndex = intersects[0].face.materialIndex;
        if (this.hoveredFace !== faceIndex) {
          this.resetFaceHighlights();
          this.hoveredFace = faceIndex;
          this.materials[faceIndex].map = this.hoverTextures[faceIndex];
          this.materials[faceIndex].needsUpdate = true;
          dom.style.cursor = 'pointer';
        }
      } else if (this.hoveredFace !== null) {
        this.resetFaceHighlights();
        this.hoveredFace = null;
        dom.style.cursor = 'default';
      }
    });

    dom.addEventListener('mouseleave', () => {
      this.resetFaceHighlights();
      this.hoveredFace = null;
      dom.style.cursor = 'default';
    });

    dom.addEventListener('click', (e) => {
      const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (moved > 5) return;
      if (this.hoveredFace !== null) {
        const viewName = this.faceViews[this.hoveredFace];
        viewer.setViewOrientation(viewName);
      }
    });
  }

  resetFaceHighlights() {
    if (this.hoveredFace !== null && this.materials[this.hoveredFace]) {
      this.materials[this.hoveredFace].map = this.normalTextures[this.hoveredFace];
      this.materials[this.hoveredFace].needsUpdate = true;
    }
  }

  animate() {
    requestAnimationFrame(() => this.animate());

    if (this.isContextLost || viewer.isContextLost || document.hidden) return;
    if (!viewer.camera || !this.cubeCamera) return;

    // Synchronize ViewCube camera position to match main viewer camera's orientation vector
    const dir = new THREE.Vector3();
    viewer.camera.getWorldDirection(dir);
    
    // Position cubeCamera on the unit sphere looking at origin
    this.cubeCamera.position.copy(dir).multiplyScalar(-4);
    this.cubeCamera.up.copy(viewer.camera.up);
    this.cubeCamera.lookAt(0, 0, 0);

    this.cubeRenderer.render(this.cubeScene, this.cubeCamera);
  }
}

const viewCubeInstance = new ViewCubeGizmo();
window.viewCubeInstance = viewCubeInstance;
export default viewCubeInstance;
