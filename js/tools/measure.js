// js/tools/measure.js
import * as THREE from 'three';
import viewer from '../viewer.js';

class MeasurementTool {
  constructor() {
    this.isActive = false;
    this.points = [];
    this.line = null;
    this.markers = [];
    this.labels = [];
    this.measurementGroup = new THREE.Group();
    this.measurementGroup.name = 'measurementGroup';
    
    this.tempLine = null;
    this.tempLabel = null;
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();

    this.init();
  }

  init() {
    viewer.scene.add(this.measurementGroup);

    const btn = document.getElementById('tb-measure');
    if (btn) {
      btn.addEventListener('click', () => this.toggle());
    }

    // Capture clicks & mouse moves in viewer container
    const container = viewer.container;
    
    container.addEventListener('click', (e) => {
      if (!this.isActive) return;
      this.handleCLick(e);
    });

    container.addEventListener('mousemove', (e) => {
      if (!this.isActive || this.points.length !== 1) return;
      this.handleMouseMove(e);
    });

    // Listen for model change to clear measurements
    window.addEventListener('model-loaded', () => this.clearAll());
  }

  toggle() {
    this.isActive = !this.isActive;
    const btn = document.getElementById('tb-measure');
    if (btn) btn.classList.toggle('active', this.isActive);
    
    viewer.container.style.cursor = this.isActive ? 'crosshair' : 'default';
    
    // Disable orbit controls rotation when measuring to avoid panning issues
    if (viewer.controls) {
      // Keep zoom/pan active, but disable orbit rotation
      viewer.controls.enableRotate = !this.isActive;
    }

    if (!this.isActive) {
      this.clearTemp();
      this.points = [];
    }
  }

  getIntersectionPoint(e) {
    const rect = viewer.renderer.domElement.getBoundingClientRect();
    this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.mouse, viewer.camera);
    
    if (!viewer.currentModel) return null;
    
    // Intersect only with current model meshes
    const intersects = this.raycaster.intersectObjects(viewer.currentModel.children, true);
    return intersects.length > 0 ? intersects[0].point : null;
  }

  handleCLick(e) {
    const point = this.getIntersectionPoint(e);
    if (!point) return;

    if (this.points.length === 0) {
      // 1. First Point Clicked
      this.points.push(point);
      this.addMarker(point);
    } else if (this.points.length === 1) {
      // 2. Second Point Clicked
      this.points.push(point);
      this.addMarker(point);
      this.createFinalMeasurement();
      
      // Reset points list for next measurement, keeping ruler active
      this.points = [];
      this.clearTemp();
    }
  }

  handleMouseMove(e) {
    const point = this.getIntersectionPoint(e);
    if (!point) return;

    const p1 = this.points[0];
    const p2 = point;

    // Draw temporary connection line
    if (this.tempLine) {
      this.measurementGroup.remove(this.tempLine);
    }
    const geom = new THREE.BufferGeometry().setFromPoints([p1, p2]);
    const mat = new THREE.LineDashedMaterial({
      color: 0xa855f7, // purple indicator
      dashSize: 0.2,
      gapSize: 0.1
    });
    this.tempLine = new THREE.Line(geom, mat);
    this.tempLine.computeLineDistances();
    this.measurementGroup.add(this.tempLine);

    // Update temporary label
    if (this.tempLabel) {
      this.measurementGroup.remove(this.tempLabel);
    }
    const distance = p1.distanceTo(p2);
    const midPoint = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    this.tempLabel = this.createDistanceLabel(midPoint, distance);
    this.measurementGroup.add(this.tempLabel);
  }

  addMarker(position) {
    const geom = new THREE.SphereGeometry(viewer.currentModel ? this.getModelScaleFactor() * 0.15 : 0.05, 16, 16);
    const mat = new THREE.MeshBasicMaterial({ color: 0xa855f7 });
    const sphere = new THREE.Mesh(geom, mat);
    sphere.position.copy(position);
    this.measurementGroup.add(sphere);
    this.markers.push(sphere);
  }

  getModelScaleFactor() {
    if (!viewer.currentModel) return 1;
    const box = new THREE.Box3().setFromObject(viewer.currentModel);
    const size = box.getSize(new THREE.Vector3());
    return Math.max(size.x, size.y, size.z) / 10;
  }

  createFinalMeasurement() {
    const p1 = this.points[0];
    const p2 = this.points[1];
    
    // Draw solid line
    const geom = new THREE.BufferGeometry().setFromPoints([p1, p2]);
    const mat = new THREE.LineBasicMaterial({ color: 0xa855f7, linewidth: 2 });
    const finalLine = new THREE.Line(geom, mat);
    this.measurementGroup.add(finalLine);

    // Draw final label
    const distance = p1.distanceTo(p2);
    const midPoint = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    const finalLabel = this.createDistanceLabel(midPoint, distance, true);
    this.measurementGroup.add(finalLabel);

    this.labels.push(finalLabel);
  }

  createDistanceLabel(position, distance, isFinal = false) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');

    // Draw background bubble
    ctx.fillStyle = isFinal ? 'rgba(15, 22, 33, 0.95)' : 'rgba(15, 22, 33, 0.7)';
    ctx.strokeStyle = isFinal ? '#a855f7' : 'rgba(255, 255, 255, 0.3)';
    ctx.lineWidth = 2;
    this.roundRect(ctx, 4, 4, 248, 56, 12);
    ctx.fill();
    ctx.stroke();

    // Draw distance text
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    
    // Format distance unit based on size
    let unit = 'units';
    if (viewer.currentModel && viewer.currentModel.userData.units) {
      unit = viewer.currentModel.userData.units;
    }
    const text = `${distance.toFixed(3)} ${unit}`;
    ctx.fillText(text, 128, 32);

    const texture = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: texture, transparent: true });
    const sprite = new THREE.Sprite(mat);
    
    const scale = this.getModelScaleFactor() * 0.8;
    sprite.scale.set(scale * 2.5, scale * 0.625, 1);
    sprite.position.copy(position);
    
    // Nudge upward slightly to avoid overlapping connection line
    sprite.position.y += scale * 0.3;

    return sprite;
  }

  roundRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  clearTemp() {
    if (this.tempLine) {
      this.measurementGroup.remove(this.tempLine);
      this.tempLine = null;
    }
    if (this.tempLabel) {
      this.measurementGroup.remove(this.tempLabel);
      this.tempLabel = null;
    }
  }

  clearAll() {
    // Remove group children
    while (this.measurementGroup.children.length > 0) {
      this.measurementGroup.remove(this.measurementGroup.children[0]);
    }
    this.markers = [];
    this.labels = [];
    this.points = [];
    this.clearTemp();
  }
}

export default new MeasurementTool();
