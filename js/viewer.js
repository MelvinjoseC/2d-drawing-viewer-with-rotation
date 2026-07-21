// js/viewer.js
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

class CADViewer {
  constructor() {
    this.container = document.getElementById('canvas-container');
    this.scene = null;
    this.renderer = null;
    this.camera = null;
    this.cameraPersp = null;
    this.cameraOrtho = null;
    this.controls = null;
    this.currentModel = null;
    this.animationMixers = [];
    this.clock = new THREE.Clock();
    
    this.init();
  }

  init() {
    // 1. Create Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#080c10');
    
    // 2. Setup Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.container.appendChild(this.renderer.domElement);
    
    // 3. Setup Cameras
    const aspect = this.container.clientWidth / this.container.clientHeight;
    
    // Perspective Camera
    this.cameraPersp = new THREE.PerspectiveCamera(45, aspect, 0.1, 1000);
    this.cameraPersp.position.set(10, 10, 10);
    
    // Orthographic Camera
    const frustumSize = 20;
    this.cameraOrtho = new THREE.OrthographicCamera(
      -frustumSize * aspect / 2, frustumSize * aspect / 2,
      frustumSize / 2, -frustumSize / 2,
      0.1, 1000
    );
    this.cameraOrtho.position.set(0, 0, 20);
    this.cameraOrtho.lookAt(0, 0, 0);
    
    // Default camera is Perspective
    this.camera = this.cameraPersp;
    
    // 4. Setup Orbit Controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.screenSpacePanning = true;
    
    // 5. Event Listeners
    window.addEventListener('resize', () => this.onWindowResize());
    
    // 6. Start Render Loop
    this.animate();
  }

  onWindowResize() {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    const aspect = width / height;
    
    // Update Perspective Camera
    this.cameraPersp.aspect = aspect;
    this.cameraPersp.updateProjectionMatrix();
    
    // Update Orthographic Camera
    const frustumSize = this.cameraOrtho.top - this.cameraOrtho.bottom; // preserve height frustum
    this.cameraOrtho.left = -frustumSize * aspect / 2;
    this.cameraOrtho.right = frustumSize * aspect / 2;
    this.cameraOrtho.updateProjectionMatrix();
    
    this.renderer.setSize(width, height);
  }

  setCameraMode(mode) {
    const oldPosition = this.camera.position.clone();
    const oldTarget = this.controls.target.clone();
    
    if (mode === 'orthographic') {
      this.camera = this.cameraOrtho;
    } else {
      this.camera = this.cameraPersp;
    }
    
    this.camera.position.copy(oldPosition);
    this.controls.object = this.camera;
    this.controls.target.copy(oldTarget);
    this.controls.update();
  }

  fitToView(object) {
    if (!object) return;
    
    const box = new THREE.Box3().setFromObject(object);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    
    // Reset controls target
    this.controls.target.copy(center);
    
    const maxDim = Math.max(size.x, size.y, size.z);
    
    if (this.camera instanceof THREE.PerspectiveCamera) {
      const fov = this.camera.fov * (Math.PI / 180);
      let cameraZ = Math.abs(maxDim / 4 * Math.tan(fov * 2));
      
      // Keep camera distance proportional
      cameraZ = Math.max(cameraZ, maxDim * 1.5);
      
      this.camera.position.set(center.x + cameraZ, center.y + cameraZ, center.z + cameraZ);
      this.camera.lookAt(center);
      
      // Update camera clip planes to encompass the bounding box
      const minDistance = maxDim / 100;
      this.camera.near = Math.max(0.1, minDistance);
      this.camera.far = cameraZ * 10;
      this.camera.updateProjectionMatrix();
    } else {
      // Orthographic camera sizing
      const aspect = this.container.clientWidth / this.container.clientHeight;
      const padding = 1.2;
      const frustumSize = maxDim * padding;
      
      this.cameraOrtho.left = -frustumSize * aspect / 2;
      this.cameraOrtho.right = frustumSize * aspect / 2;
      this.cameraOrtho.top = frustumSize / 2;
      this.cameraOrtho.bottom = -frustumSize / 2;
      this.cameraOrtho.near = 0.1;
      this.cameraOrtho.far = maxDim * 10;
      
      this.cameraOrtho.position.set(center.x, center.y, center.z + maxDim * 2);
      this.cameraOrtho.lookAt(center);
      this.cameraOrtho.updateProjectionMatrix();
    }
    
    this.controls.update();
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    
    const delta = this.clock.getDelta();
    
    // Update animations
    this.animationMixers.forEach(mixer => mixer.update(delta));
    
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}

// Instantiate and attach to window for access in other files
window.viewerInstance = new CADViewer();
export default window.viewerInstance;
