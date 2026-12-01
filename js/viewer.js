// js/viewer.js
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadGLTFModel } from './loaders/gltf-loader.js';
import { loadSTLModel } from './loaders/stl-loader.js';
import { loadOBJModel } from './loaders/obj-loader.js';
import { loadPLYModel } from './loaders/ply-loader.js';
import { loadFBXModel } from './loaders/fbx-loader.js';
import { loadDAEModel } from './loaders/dae-loader.js';
import { load3DSModel } from './loaders/tds-loader.js';
import { loadDXFModel } from './loaders/dxf-loader.js';
import { loadSTEPOrIGESModel } from './loaders/step-loader.js';
import { computePerspectiveFitDistance, slerpUnitVectors } from './utils/cad-math.js';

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
    this.isTurntableActive = false;
    this.turntableSpeed = 1.5;
    this.turntableDirection = 1;
    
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
    
    // 5. Setup Lighting & Scene Helpers
    this.setupLighting();
    this.setupHelpers();
    
    // 6. Setup Drag & Drop Handlers
    this.initUploadHandlers();
    
    // 7. Setup Raycasting Selection
    this.initSelection();

    // 8. Setup Action Toolbar
    this.initToolbar();
    
    // 9. Event Listeners
    window.addEventListener('resize', () => this.onWindowResize());
    
    // WebGL Context Loss & Recovery safeguards
    this.isContextLost = false;
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      console.warn('WebGL context lost. Halting render loop and awaiting GPU restoration.');
      this.isContextLost = true;
      this.showLoader('GPU Reset', 'WebGL context lost. Restoring graphics pipeline...');
    });

    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      console.info('WebGL context successfully restored.');
      this.isContextLost = false;
      this.hideLoader();
      this.disposeSceneGroups();
      this.setupLighting();
      this.setupHelpers();
      if (this.currentModel) {
        this.fitToView(this.currentModel);
        this.updateShadowCamera(this.currentModel);
      }
    });

    // 10. Start Render Loop
    this.animate();
  }

  disposeSceneGroups() {
    if (this.lightsGroup) {
      this.scene.remove(this.lightsGroup);
      this.lightsGroup = null;
    }
    if (this.helpersGroup) {
      this.helpersGroup.traverse((child) => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
          if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
          else child.material.dispose();
        }
      });
      this.scene.remove(this.helpersGroup);
      this.helpersGroup = null;
    }
  }

  initUploadHandlers() {
    const dropZone = document.getElementById('drop-zone');
    const fileInput = document.getElementById('file-input');
    const browseBtn = document.querySelector('#drop-zone .btn-primary');

    if (browseBtn && fileInput) {
      browseBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        fileInput.click();
      });
      fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
          this.loadFiles(Array.from(e.target.files));
          e.target.value = '';
        }
      });
    }

    if (!dropZone) return;

    // Allow dismissing the overlay if a model is already loaded
    dropZone.addEventListener('click', (e) => {
      if (e.target === dropZone && this.currentModel) {
        dropZone.classList.remove('active');
      }
    });

    // Drag-and-drop zone events with depth counter to eliminate child-element flicker
    let dragDepth = 0;

    window.addEventListener('dragenter', (e) => {
      e.preventDefault();
      dragDepth++;
      dropZone.classList.add('active');
    });

    window.addEventListener('dragover', (e) => {
      e.preventDefault();
    });

    window.addEventListener('dragleave', (e) => {
      e.preventDefault();
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0 && this.currentModel) {
        dropZone.classList.remove('active');
      }
    });

    window.addEventListener('drop', (e) => {
      e.preventDefault();
      dragDepth = 0;
      dropZone.classList.remove('active');
      if (e.dataTransfer && e.dataTransfer.files.length > 0) {
        this.loadFiles(Array.from(e.dataTransfer.files));
      } else if (!this.currentModel) {
        dropZone.classList.add('active');
      }
    });
  }

  // Loader UI helpers
  showLoader(title, status = '') {
    const loader = document.getElementById('loader');
    const lTitle = document.getElementById('loader-title');
    const lStatus = document.getElementById('loader-status');
    const lProgress = document.getElementById('loader-progress');
    
    if (lTitle) lTitle.textContent = title;
    if (lStatus) lStatus.textContent = status;
    if (lProgress) lProgress.style.width = '0%';
    if (loader) loader.classList.remove('hidden');
  }

  updateLoaderProgress(percent, status = '') {
    const lProgress = document.getElementById('loader-progress');
    const lStatus = document.getElementById('loader-status');
    if (lProgress) lProgress.style.width = `${percent}%`;
    if (lStatus && status) lStatus.textContent = status;
  }

  hideLoader() {
    const loader = document.getElementById('loader');
    if (loader) loader.classList.add('hidden');
  }

  showError(title, message) {
    this.showLoader(title, message);
    const lProgress = document.getElementById('loader-progress');
    if (lProgress) {
      lProgress.style.width = '100%';
      lProgress.style.background = 'var(--accent-danger)';
    }
    // Close error box on click
    const loader = document.getElementById('loader');
    if (loader) {
      const clickHandler = () => {
        this.hideLoader();
        if (lProgress) lProgress.style.background = 'linear-gradient(90deg, var(--accent-primary), var(--accent-secondary))';
        loader.removeEventListener('click', clickHandler);
      };
      loader.addEventListener('click', clickHandler);
    }
  }

  clearCurrentModel() {
    if (this._cameraAnimation) {
      cancelAnimationFrame(this._cameraAnimation);
      this._cameraAnimation = null;
    }

    // Stop and uncache animation mixers before disposing model
    this.animationMixers.forEach((mixer) => {
      mixer.stopAllAction();
      if (typeof mixer.uncacheRoot === 'function' && mixer.getRoot) {
        mixer.uncacheRoot(mixer.getRoot());
      }
    });
    this.animationMixers = [];

    if (this.currentModel) {
      this.scene.remove(this.currentModel);
      this.currentModel.traverse((child) => {
        if (child.geometry) {
          child.geometry.dispose();
        }
        if (child.material) {
          const disposeMat = (m) => {
            [
              'map', 'normalMap', 'roughnessMap', 'metalnessMap',
              'bumpMap', 'alphaMap', 'aoMap', 'emissiveMap', 'envMap'
            ].forEach((texKey) => {
              if (m[texKey] && typeof m[texKey].dispose === 'function') {
                m[texKey].dispose();
              }
            });
            m.dispose();
          };
          if (Array.isArray(child.material)) child.material.forEach(disposeMat);
          else disposeMat(child.material);
        }
      });
      this.currentModel = null;
    }

    if (this.renderer && this.renderer.renderLists) {
      this.renderer.renderLists.dispose();
    }

    window.dispatchEvent(new CustomEvent('model-cleared'));
  }

  updateShadowCamera(object) {
    if (!object || !this.keyLight) return;
    object.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty()) return;

    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 1);

    // Reposition keylight relative to model size
    this.keyLight.position.set(center.x + maxDim, center.y + maxDim * 1.5, center.z + maxDim);
    this.keyLight.target.position.copy(center);
    this.keyLight.target.updateMatrixWorld();
    this.keyLight.shadow.camera.left = -maxDim;
    this.keyLight.shadow.camera.right = maxDim;
    this.keyLight.shadow.camera.top = maxDim;
    this.keyLight.shadow.camera.bottom = -maxDim;
    this.keyLight.shadow.camera.near = Math.max(0.1, maxDim / 100);
    this.keyLight.shadow.camera.far = Math.max(50, maxDim * 6);
    this.keyLight.shadow.camera.updateProjectionMatrix();
  }

  async loadFiles(files) {
    if (!files || files.length === 0) return;

    const supportedExts = [
      '.gltf', '.glb', '.stl', '.obj', '.ply',
      '.fbx', '.dae', '.3ds', '.dxf', '.step', '.stp', '.iges', '.igs'
    ];
    const getExt = (filename) => {
      const idx = filename.lastIndexOf('.');
      return idx >= 0 ? filename.substring(idx).toLowerCase() : '';
    };

    // Prefer the primary CAD/3D file if companion files (e.g. .mtl) were selected first
    const primaryFile = files.find((f) => supportedExts.includes(getExt(f.name))) || files[0];
    const extension = getExt(primaryFile.name);

    if (!supportedExts.includes(extension)) {
      this.showError('Unsupported Format', `File format "${extension || 'unknown'}" is not supported.`);
      if (!this.currentModel) {
        const dropZone = document.getElementById('drop-zone');
        if (dropZone) dropZone.classList.add('active');
      }
      return;
    }

    const dropZone = document.getElementById('drop-zone');
    if (dropZone) dropZone.classList.remove('active');

    this.showLoader(`Loading ${primaryFile.name}...`, 'Reading file...');
    this.clearCurrentModel();

    try {
      let loadedObject = null;

      if (extension === '.gltf' || extension === '.glb') {
        loadedObject = await this.loadGLTF(primaryFile);
      } else if (extension === '.stl') {
        loadedObject = await this.loadSTL(primaryFile);
      } else if (extension === '.obj') {
        const mtlFile = files.find(f => f.name.toLowerCase().endsWith('.mtl'));
        loadedObject = await this.loadOBJ(primaryFile, mtlFile);
      } else if (extension === '.ply') {
        loadedObject = await this.loadPLY(primaryFile);
      } else if (extension === '.fbx') {
        loadedObject = await this.loadFBX(primaryFile);
      } else if (extension === '.dae') {
        loadedObject = await this.loadDAE(primaryFile);
      } else if (extension === '.3ds') {
        loadedObject = await this.load3DS(primaryFile);
      } else if (extension === '.dxf') {
        loadedObject = await this.loadDXF(primaryFile);
      } else if (['.step', '.stp', '.iges', '.igs'].includes(extension)) {
        loadedObject = await this.loadSTEPOrIGES(primaryFile);
      }

      if (loadedObject) {
        this.scene.add(loadedObject);
        this.currentModel = loadedObject;
        this.fitToView(loadedObject);
        this.updateShadowCamera(loadedObject);

        const event = new CustomEvent('model-loaded', {
          detail: {
            filename: primaryFile.name,
            size: primaryFile.size,
            object: loadedObject
          }
        });
        window.dispatchEvent(event);

        this.hideLoader();
      } else {
        throw new Error('Loader did not return a valid 3D Object.');
      }
    } catch (error) {
      console.error(error);
      this.showError('Load Failed', error.message || 'Could not parse model file.');
      if (!this.currentModel && dropZone) {
        dropZone.classList.add('active');
      }
    }
  }

  initSelection() {
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();
    
    let isDragging = false;
    let startX = 0;
    let startY = 0;

    this.container.addEventListener('mousedown', (e) => {
      isDragging = false;
      startX = e.clientX;
      startY = e.clientY;
    });

    this.container.addEventListener('mouseup', (e) => {
      const deltaX = Math.abs(e.clientX - startX);
      const deltaY = Math.abs(e.clientY - startY);
      if (deltaX > 5 || deltaY > 5) {
        isDragging = true;
      }
      
      if (!isDragging) {
        // Skip mesh selection when an interactive pointer tool owns viewport clicks
        const isPointerToolActive =
          window.measurementInstance?.isActive ||
          window.calibrationInstance?.isActive ||
          window.annotationInstance?.isActive ||
          window.markupInstance?.isActive;
        if (isPointerToolActive) return;

        // It was a click, not a drag! Run selection
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        this.raycaster.setFromCamera(this.mouse, this.camera);
        
        if (!this.currentModel) return;

        // Raycast against all visible objects in our model group
        const intersects = this.raycaster.intersectObjects(this.currentModel.children, true)
          .filter((hit) => {
            let curr = hit.object;
            while (curr) {
              if (!curr.visible) return false;
              curr = curr.parent;
            }
            return true;
          });

        if (intersects.length > 0) {
          // Find the Mesh or specific Object3D
          const selectedObj = intersects[0].object;
          
          // Dispatch object selection event
          const event = new CustomEvent('viewer-object-selected', {
            detail: { object: selectedObj }
          });
          window.dispatchEvent(event);
        }
      }
    });
  }

  initToolbar() {
    const openBtn = document.getElementById('tb-open');
    const sidebarToggle = document.getElementById('sidebar-toggle');
    const sidebar = document.getElementById('sidebar');
    const dropZone = document.getElementById('drop-zone');
    const fitBtn = document.getElementById('tb-fit');
    const cameraBtn = document.getElementById('tb-camera');
    const gridBtn = document.getElementById('tb-grid');
    const lightPresetLinks = document.querySelectorAll('.light-preset-item');

    if (openBtn && dropZone) {
      openBtn.addEventListener('click', () => {
        if (this.currentModel) {
          dropZone.classList.toggle('active');
        } else {
          dropZone.classList.add('active');
        }
      });
    }

    if (sidebarToggle && sidebar) {
      sidebarToggle.addEventListener('click', () => {
        sidebar.classList.toggle('active');
      });
    }

    if (fitBtn) {
      fitBtn.addEventListener('click', () => {
        if (this.currentModel) this.fitToView(this.currentModel);
      });
    }

    if (cameraBtn) {
      cameraBtn.addEventListener('click', () => {
        const currentMode = this.camera === this.cameraPersp ? 'orthographic' : 'perspective';
        this.setCameraMode(currentMode);
        cameraBtn.classList.toggle('active', currentMode === 'orthographic');
      });
    }

    if (gridBtn) {
      gridBtn.addEventListener('click', () => {
        this.toggleGrid();
        gridBtn.classList.toggle('active', this.grid.visible);
      });
    }

    const rotCcwBtn = document.getElementById('tb-rot-ccw');
    const rotCwBtn = document.getElementById('tb-rot-cw');
    const flipHBtn = document.getElementById('tb-flip-h');
    const flipVBtn = document.getElementById('tb-flip-v');
    const turntableBtn = document.getElementById('tb-turntable');
    const viewPresetLinks = document.querySelectorAll('.view-preset-item');

    if (turntableBtn) {
      turntableBtn.addEventListener('click', () => {
        this.toggleTurntable();
      });
    }

    if (rotCcwBtn) {
      rotCcwBtn.addEventListener('click', () => {
        this.rotateView2D(-90);
      });
    }

    if (rotCwBtn) {
      rotCwBtn.addEventListener('click', () => {
        this.rotateView2D(90);
      });
    }

    if (flipHBtn) {
      flipHBtn.addEventListener('click', () => {
        this.flipHorizontal();
      });
    }

    if (flipVBtn) {
      flipVBtn.addEventListener('click', () => {
        this.flipVertical();
      });
    }

    viewPresetLinks.forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const view = link.dataset.view;
        this.setViewOrientation(view);
      });
    });

    lightPresetLinks.forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        lightPresetLinks.forEach(l => l.classList.remove('active'));
        link.classList.add('active');
        
        const preset = link.dataset.preset;
        this.setLightingPreset(preset);
      });
    });
  }

  setLightingPreset(preset) {
    if (!this.keyLight || !this.ambientLight || !this.fillLight || !this.rimLight) return;
    
    if (preset === 'bright') {
      this.ambientLight.color.setHex(0xffffff);
      this.ambientLight.intensity = 1.0;
      this.keyLight.intensity = 0.8;
      this.keyLight.color.setHex(0xffffff);
      this.keyLight.castShadow = false;
      this.fillLight.intensity = 0.5;
      this.rimLight.intensity = 0.2;
    } else if (preset === 'dramatic') {
      this.ambientLight.color.setHex(0xffffff);
      this.ambientLight.intensity = 0.2;
      this.keyLight.intensity = 2.0;
      this.keyLight.color.setHex(0xffe6c4); // Warm keylight
      this.keyLight.castShadow = true;
      this.fillLight.intensity = 0.2;
      this.rimLight.intensity = 0.5;
    } else if (preset === 'blueprint') {
      this.ambientLight.color.setHex(0x0c1e30); // deep blue ambient
      this.ambientLight.intensity = 0.6;
      this.keyLight.intensity = 1.5;
      this.keyLight.color.setHex(0x2dd4bf); // cyan keylight
      this.keyLight.castShadow = false;
      this.fillLight.intensity = 0.2;
      this.rimLight.intensity = 0.1;
    } else {
      // 'default'
      this.ambientLight.color.setHex(0xffffff);
      this.ambientLight.intensity = 0.6;
      this.keyLight.intensity = 1.0;
      this.keyLight.color.setHex(0xffffff);
      this.keyLight.castShadow = true;
      this.fillLight.intensity = 0.4;
      this.rimLight.intensity = 0.3;
    }
  }

  // Placeholder methods for loader implementations
  async loadGLTF(file) {
    return await loadGLTFModel(file, this);
  }
  async loadSTL(file) {
    return await loadSTLModel(file, this);
  }
  async loadOBJ(file, mtlFile) {
    return await loadOBJModel(file, mtlFile, this);
  }
  async loadPLY(file) {
    return await loadPLYModel(file, this);
  }
  async loadFBX(file) {
    return await loadFBXModel(file, this);
  }
  async loadDAE(file) {
    return await loadDAEModel(file, this);
  }
  async load3DS(file) {
    return await load3DSModel(file, this);
  }
  async loadDXF(file) {
    return await loadDXFModel(file, this);
  }
  async loadSTEPOrIGES(file) {
    return await loadSTEPOrIGESModel(file, this);
  }

  setupLighting() {
    this.lightsGroup = new THREE.Group();
    this.scene.add(this.lightsGroup);

    // Ambient light
    this.ambientLight = new THREE.AmbientLight('#ffffff', 0.6);
    this.lightsGroup.add(this.ambientLight);

    // Key Light (Directional)
    this.keyLight = new THREE.DirectionalLight('#ffffff', 1.0);
    this.keyLight.position.set(20, 40, 20);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.width = 2048;
    this.keyLight.shadow.mapSize.height = 2048;
    this.keyLight.shadow.bias = -0.0001;
    this.lightsGroup.add(this.keyLight);

    // Fill Light (Directional)
    this.fillLight = new THREE.DirectionalLight('#79c5ff', 0.4);
    this.fillLight.position.set(-20, 20, -20);
    this.lightsGroup.add(this.fillLight);

    // Rim Light (Directional)
    this.rimLight = new THREE.DirectionalLight('#b55fe6', 0.3);
    this.rimLight.position.set(0, -30, 0);
    this.lightsGroup.add(this.rimLight);
  }

  setupHelpers() {
    this.helpersGroup = new THREE.Group();
    this.scene.add(this.helpersGroup);

    // Grid helper
    this.grid = new THREE.GridHelper(50, 50, '#2dd4bf', '#1e293b');
    this.grid.position.y = -0.01; // Slightly below zero plane to prevent z-fighting
    this.helpersGroup.add(this.grid);

    // Axis helper
    this.axes = new THREE.AxesHelper(10);
    this.axes.position.y = 0.01;
    // Customize axis colors to fit theme
    const colors = this.axes.geometry.attributes.color;
    colors.setXYZ(0, 0.96, 0.25, 0.37); // X-axis red-ish (accent-danger)
    colors.setXYZ(1, 0.96, 0.25, 0.37);
    colors.setXYZ(2, 0.17, 0.83, 0.75); // Y-axis teal
    colors.setXYZ(3, 0.17, 0.83, 0.75);
    colors.setXYZ(4, 0.66, 0.37, 0.90); // Z-axis violet
    colors.setXYZ(5, 0.66, 0.37, 0.90);
    this.helpersGroup.add(this.axes);
  }

  toggleGrid(visible) {
    if (this.grid) this.grid.visible = visible !== undefined ? visible : !this.grid.visible;
  }

  toggleAxes(visible) {
    if (this.axes) this.axes.visible = visible !== undefined ? visible : !this.axes.visible;
  }

  onWindowResize() {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const aspect = width / height;
    
    // Update Perspective Camera
    this.cameraPersp.aspect = aspect;
    this.cameraPersp.updateProjectionMatrix();
    
    // Update Orthographic Camera
    const frustumSize = Math.max(0.1, this.cameraOrtho.top - this.cameraOrtho.bottom);
    this.cameraOrtho.left = -frustumSize * aspect / 2;
    this.cameraOrtho.right = frustumSize * aspect / 2;
    this.cameraOrtho.updateProjectionMatrix();
    
    this.renderer.setSize(width, height);
  }

  setCameraMode(mode) {
    if (this._cameraAnimation) {
      cancelAnimationFrame(this._cameraAnimation);
      this._cameraAnimation = null;
    }

    const oldPosition = this.camera.position.clone();
    const oldTarget = this.controls.target.clone();
    const oldUp = this.camera.up.clone();
    const aspect = Math.max(1, this.container.clientWidth) / Math.max(1, this.container.clientHeight);

    if (mode === 'orthographic') {
      const dist = Math.max(0.1, oldPosition.distanceTo(oldTarget));
      const fovRad = (this.cameraPersp.fov * Math.PI) / 180;
      const frustumSize = Math.max(0.5, 2 * dist * Math.tan(fovRad / 2));

      this.cameraOrtho.left = -frustumSize * aspect / 2;
      this.cameraOrtho.right = frustumSize * aspect / 2;
      this.cameraOrtho.top = frustumSize / 2;
      this.cameraOrtho.bottom = -frustumSize / 2;
      this.cameraOrtho.zoom = 1;
      this.cameraOrtho.near = 0.01;
      this.cameraOrtho.far = Math.max(1000, dist * 20);
      this.cameraOrtho.updateProjectionMatrix();
      this.camera = this.cameraOrtho;
    } else {
      this.cameraPersp.aspect = aspect;
      this.cameraPersp.updateProjectionMatrix();
      this.camera = this.cameraPersp;
    }

    this.camera.position.copy(oldPosition);
    this.camera.up.copy(oldUp);
    this.camera.lookAt(oldTarget);
    this.controls.object = this.camera;
    this.controls.target.copy(oldTarget);
    this.controls.update();

    const cameraBtn = document.getElementById('tb-camera');
    if (cameraBtn) {
      cameraBtn.classList.toggle('active', mode === 'orthographic');
    }
  }

  fitToView(object) {
    if (!object) return;

    object.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(object);
    const isEmpty = box.isEmpty();
    const size = isEmpty ? new THREE.Vector3(10, 10, 10) : box.getSize(new THREE.Vector3());
    const center = isEmpty ? new THREE.Vector3(0, 0, 0) : box.getCenter(new THREE.Vector3());

    // Reset controls target
    this.controls.target.copy(center);
    this.camera.up.set(0, 1, 0);

    const maxDim = Math.max(size.x, size.y, size.z, 0.1);
    const aspect = Math.max(1, this.container.clientWidth) / Math.max(1, this.container.clientHeight);

    if (this.camera instanceof THREE.PerspectiveCamera) {
      const cameraDist = computePerspectiveFitDistance(size, this.camera.fov, aspect, 1.35);
      const offsetDir = new THREE.Vector3(1, 0.8, 1).normalize();
      this.camera.position.copy(center).addScaledVector(offsetDir, cameraDist);
      this.camera.lookAt(center);

      this.camera.near = Math.max(0.01, maxDim / 200);
      this.camera.far = Math.max(1000, cameraDist * 20);
      this.camera.updateProjectionMatrix();
    } else {
      const padding = 1.3;
      const frustumSize = maxDim * padding;

      this.cameraOrtho.left = -frustumSize * aspect / 2;
      this.cameraOrtho.right = frustumSize * aspect / 2;
      this.cameraOrtho.top = frustumSize / 2;
      this.cameraOrtho.bottom = -frustumSize / 2;
      this.cameraOrtho.zoom = 1;
      this.cameraOrtho.near = 0.01;
      this.cameraOrtho.far = Math.max(1000, maxDim * 20);

      this.cameraOrtho.position.set(center.x, center.y, center.z + maxDim * 2);
      this.cameraOrtho.lookAt(center);
      this.cameraOrtho.updateProjectionMatrix();
    }

    this.controls.update();
  }

  /**
   * Smoothly animate camera to a target position, target lookAt, and target up vector.
   * Uses spherical vector interpolation to keep 180-degree flips smooth and non-singular.
   */
  animateCamera(targetPos, targetLookAt, targetUp = new THREE.Vector3(0, 1, 0), duration = 400, orbitAxis = null) {
    if (this._cameraAnimation) {
      cancelAnimationFrame(this._cameraAnimation);
      this._cameraAnimation = null;
    }

    const startPos = this.camera.position.clone();
    const startTarget = this.controls.target.clone();
    const startUp = this.camera.up.clone().normalize();
    const endUp = targetUp.clone().normalize();

    const startOffset = startPos.clone().sub(startTarget);
    const endOffset = targetPos.clone().sub(targetLookAt);
    const startDist = startOffset.length();
    const endDist = endOffset.length();
    const startDir = startDist > 1e-6 ? startOffset.clone().divideScalar(startDist) : new THREE.Vector3(0, 0, 1);
    const endDir = endDist > 1e-6 ? endOffset.clone().divideScalar(endDist) : startDir.clone();

    const fallbackAxis = orbitAxis || startUp;
    const startTime = performance.now();
    const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

    const step = (currentTime) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / Math.max(1, duration), 1.0);
      const eased = easeOutCubic(progress);

      this.controls.target.lerpVectors(startTarget, targetLookAt, eased);

      const interpDir = slerpUnitVectors(startDir, endDir, eased, fallbackAxis);
      const interpDist = startDist + (endDist - startDist) * eased;
      this.camera.position.copy(this.controls.target).add(
        new THREE.Vector3(interpDir.x, interpDir.y, interpDir.z).multiplyScalar(interpDist)
      );

      const viewFallback = new THREE.Vector3(interpDir.x, interpDir.y, interpDir.z);
      const interpUp = slerpUnitVectors(startUp, endUp, eased, viewFallback);
      this.camera.up.set(interpUp.x, interpUp.y, interpUp.z).normalize();

      this.camera.lookAt(this.controls.target);
      this.controls.update();

      if (progress < 1.0) {
        this._cameraAnimation = requestAnimationFrame(step);
      } else {
        this.camera.position.copy(targetPos);
        this.controls.target.copy(targetLookAt);
        this.camera.up.copy(endUp);
        this.camera.lookAt(this.controls.target);
        this.controls.update();
        this._cameraAnimation = null;
      }
    };

    this._cameraAnimation = requestAnimationFrame(step);
  }

  /**
   * Rotate view around screen viewing direction by specified degrees (+90, -90, etc.)
   */
  rotateView2D(degrees) {
    const angle = (degrees * Math.PI) / 180;
    const viewDir = new THREE.Vector3();
    this.camera.getWorldDirection(viewDir); // Normalized view vector

    const newUp = this.camera.up.clone().applyAxisAngle(viewDir, angle).normalize();
    const currentTarget = this.controls.target.clone();
    const currentPos = this.camera.position.clone();

    // Rotate camera position around target along view direction axis
    const offset = currentPos.clone().sub(currentTarget);
    offset.applyAxisAngle(viewDir, angle);
    const targetPos = currentTarget.clone().add(offset);

    this.animateCamera(targetPos, currentTarget, newUp, 300, viewDir);
  }

  /**
   * Flip view horizontally (mirror left-to-right inversion across vertical screen axis)
   */
  flipHorizontal() {
    const target = this.controls.target.clone();
    const offset = this.camera.position.clone().sub(target);
    offset.applyAxisAngle(this.camera.up, Math.PI);
    const targetPos = target.clone().add(offset);
    this.animateCamera(targetPos, target, this.camera.up.clone(), 350, this.camera.up.clone());
  }

  /**
   * Flip view vertically (mirror top-to-bottom inversion)
   */
  flipVertical() {
    const target = this.controls.target.clone();
    const viewDir = new THREE.Vector3();
    this.camera.getWorldDirection(viewDir);
    const right = new THREE.Vector3().crossVectors(viewDir, this.camera.up).normalize();
    const offset = this.camera.position.clone().sub(target);
    offset.applyAxisAngle(right, Math.PI);
    const targetPos = target.clone().add(offset);
    const newUp = this.camera.up.clone().negate();
    this.animateCamera(targetPos, target, newUp, 350, right);
  }

  /**
   * Set standard CAD viewpoints (top, bottom, front, back, left, right, isometric)
   */
  setViewOrientation(orientation) {
    const target = this.controls.target.clone();
    let distance = this.camera.position.distanceTo(target);
    if (distance < 0.1) {
      if (this.currentModel) {
        const box = new THREE.Box3().setFromObject(this.currentModel);
        const size = box.getSize(new THREE.Vector3());
        distance = Math.max(size.x, size.y, size.z) * 2;
      } else {
        distance = 20;
      }
    }

    const targetPos = target.clone();
    let targetUp = new THREE.Vector3(0, 1, 0);

    switch (orientation.toLowerCase()) {
      case 'top':
        targetPos.set(target.x, target.y + distance, target.z);
        targetUp.set(0, 0, -1);
        break;
      case 'bottom':
        targetPos.set(target.x, target.y - distance, target.z);
        targetUp.set(0, 0, 1);
        break;
      case 'front':
        targetPos.set(target.x, target.y, target.z + distance);
        targetUp.set(0, 1, 0);
        break;
      case 'back':
        targetPos.set(target.x, target.y, target.z - distance);
        targetUp.set(0, 1, 0);
        break;
      case 'left':
        targetPos.set(target.x - distance, target.y, target.z);
        targetUp.set(0, 1, 0);
        break;
      case 'right':
        targetPos.set(target.x + distance, target.y, target.z);
        targetUp.set(0, 1, 0);
        break;
      case 'isometric':
      default: {
        const isoOffset = distance / Math.sqrt(3);
        targetPos.set(target.x + isoOffset, target.y + isoOffset, target.z + isoOffset);
        targetUp.set(0, 1, 0);
        break;
      }
    }

    this.animateCamera(targetPos, target, targetUp, 450);
  }

  toggleTurntable(state) {
    this.isTurntableActive = state !== undefined ? state : !this.isTurntableActive;
    const btn = document.getElementById('tb-turntable');
    if (btn) btn.classList.toggle('active', this.isTurntableActive);
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    if (this.isContextLost) return;
    
    const delta = this.clock.getDelta();
    
    // Turntable Orbit
    if (this.isTurntableActive && this.controls) {
      const angle = this.turntableSpeed * 0.8 * delta * this.turntableDirection;
      const target = this.controls.target;
      const offset = this.camera.position.clone().sub(target);
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
      this.camera.position.copy(target.clone().add(offset));
      this.camera.lookAt(target);
    }

    // Update animations
    this.animationMixers.forEach(mixer => mixer.update(delta));
    
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}

// Instantiate and attach to window for access in other files
window.viewerInstance = new CADViewer();
export default window.viewerInstance;

