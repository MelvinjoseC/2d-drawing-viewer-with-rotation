// js/tools/measure.js
import * as THREE from 'three';
import viewer from '../viewer.js';
import { notify } from './notifications.js';
import { calculateCircleFrom3Points, calculatePolygonAreaAndPerimeter } from '../utils/cad-math.js';

class MeasurementTool {
  constructor() {
    this.isActive = false;
    this.mode = 'distance'; // 'distance', 'angle', 'box'
    this.points = [];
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

    this.createUI();

    const btn = document.getElementById('tb-measure');
    if (btn) {
      btn.addEventListener('click', () => this.toggle());
    }

    const container = viewer.container;
    let downX = 0;
    let downY = 0;

    container.addEventListener('mousedown', (e) => {
      downX = e.clientX;
      downY = e.clientY;
    });

    container.addEventListener('click', (e) => {
      if (!this.isActive) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;
      this.handleClick(e);
    });

    container.addEventListener('mousemove', (e) => {
      if (!this.isActive) return;
      this.handleMouseMove(e);
    });

    window.addEventListener('model-loaded', () => this.clearAll());
    window.addEventListener('model-cleared', () => this.clearAll());
  }

  createUI() {
    const panel = document.createElement('div');
    panel.id = 'measure-hud-panel';
    panel.className = 'measure-hud-panel glass-panel hidden';
    panel.innerHTML = `
      <div class="measure-hud-header">
        <span class="measure-hud-title">Precision Measurement</span>
        <button id="measure-clear-btn" class="btn-chip" title="Clear Measurements">Clear</button>
      </div>
      <div class="measure-mode-tabs">
        <button class="measure-tab active" data-mode="distance">📏 Distance</button>
        <button class="measure-tab" data-mode="angle">📐 Angle (3-Pt)</button>
        <button class="measure-tab" data-mode="circle">⭕ Circle / Arc</button>
        <button class="measure-tab" data-mode="area">⬡ Area (Poly)</button>
        <button class="measure-tab" data-mode="box">📦 Bounding Box</button>
      </div>
      <div id="measure-instruction" class="measure-instruction">
        Click 2 points on the surface to measure linear distance.
      </div>
      <div id="measure-poly-action" class="measure-poly-action hidden">
        <button id="measure-finish-poly-btn" class="btn-chip" style="background: rgba(45, 212, 191, 0.25); color: var(--accent-primary); width: 100%;">Complete Polygon</button>
      </div>
    `;

    const style = document.createElement('style');
    style.textContent = `
      .measure-hud-panel {
        position: absolute;
        bottom: 96px;
        left: 24px;
        z-index: 55;
        padding: 14px 18px;
        width: 320px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        transition: opacity var(--transition-speed);
      }
      .measure-hud-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .measure-hud-title {
        font-size: 0.85rem;
        font-weight: 600;
        text-transform: uppercase;
        color: var(--accent-primary);
        letter-spacing: 0.5px;
      }
      .measure-mode-tabs {
        display: flex;
        gap: 6px;
      }
      .measure-tab {
        flex: 1;
        padding: 6px 8px;
        background: rgba(30, 41, 59, 0.5);
        border: 1px solid var(--border-color);
        border-radius: 6px;
        color: var(--text-secondary);
        font-size: 0.75rem;
        font-weight: 500;
        cursor: pointer;
        transition: all 0.2s;
      }
      .measure-tab.active {
        background: rgba(45, 212, 191, 0.2);
        border-color: var(--accent-primary);
        color: var(--text-primary);
      }
      .measure-instruction {
        font-size: 0.8rem;
        color: var(--text-muted);
        line-height: 1.4;
      }
      .measure-poly-action {
        display: flex;
        gap: 8px;
      }
      .measure-poly-action.hidden {
        display: none;
      }
    `;
    document.head.appendChild(style);
    document.body.appendChild(panel);

    this.hudPanel = panel;

    // Tabs click
    panel.querySelectorAll('.measure-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        panel.querySelectorAll('.measure-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        this.setMode(tab.dataset.mode);
      });
    });

    panel.querySelector('#measure-clear-btn').addEventListener('click', () => {
      this.clearAll();
    });

    const finishBtn = panel.querySelector('#measure-finish-poly-btn');
    if (finishBtn) {
      finishBtn.addEventListener('click', () => {
        if (this.points.length >= 3) {
          this.createFinalPolygonAreaMeasurement();
          this.points = [];
          this.clearTemp();
        } else {
          notify('A polygon requires at least 3 points.', 'warning');
        }
      });
    }
  }

  setMode(mode) {
    this.mode = mode;
    this.points = [];
    this.clearTemp();

    const polyAction = this.hudPanel.querySelector('#measure-poly-action');
    if (polyAction) polyAction.classList.toggle('hidden', mode !== 'area');

    const instr = this.hudPanel.querySelector('#measure-instruction');
    if (mode === 'distance') {
      instr.textContent = 'Click 2 points on the surface to measure 3D linear distance.';
    } else if (mode === 'angle') {
      instr.textContent = 'Click 3 points: Point 1 (Ray A), Point 2 (Vertex), and Point 3 (Ray B) to compute angle in degrees.';
    } else if (mode === 'circle') {
      instr.textContent = 'Click 3 points along circle or hole circumference to compute radius & diameter.';
    } else if (mode === 'area') {
      instr.textContent = 'Click 3 or more vertices on surface. Click "Complete Polygon" when done to calculate planar area & perimeter.';
    } else if (mode === 'box') {
      instr.textContent = 'Click any part of the model to compute overall / sub-assembly 3D bounding dimensions & volume.';
    }
  }

  toggle(visible) {
    this.isActive = visible !== undefined ? visible : !this.isActive;
    const btn = document.getElementById('tb-measure');
    if (btn) btn.classList.toggle('active', this.isActive);
    
    viewer.container.style.cursor = this.isActive ? 'crosshair' : 'default';

    if (this.isActive) {
      this.hudPanel.classList.remove('hidden');
    } else {
      this.hudPanel.classList.add('hidden');
      this.clearTemp();
      this.points = [];
    }
  }

  getUnitLabel() {
    return window.gridSettingsInstance?.unit || 'units';
  }

  isObjectVisible(obj) {
    let curr = obj;
    while (curr) {
      if (!curr.visible) return false;
      curr = curr.parent;
    }
    return true;
  }

  getIntersection(e) {
    const rect = viewer.renderer.domElement.getBoundingClientRect();
    this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.params.Line.threshold = Math.max(0.05, this.getModelScaleFactor() * 0.25);
    this.raycaster.setFromCamera(this.mouse, viewer.camera);
    if (!viewer.currentModel) return null;

    const intersects = this.raycaster.intersectObjects(viewer.currentModel.children, true);
    return intersects.find((hit) => this.isObjectVisible(hit.object)) || null;
  }

  handleClick(e) {
    const hit = this.getIntersection(e);
    if (!hit) return;

    const point = hit.point;

    if (this.mode === 'distance') {
      if (this.points.length === 0) {
        this.points.push(point);
        this.addMarker(point);
      } else if (this.points.length === 1) {
        this.points.push(point);
        this.addMarker(point);
        this.createFinalDistanceMeasurement();
        this.points = [];
        this.clearTemp();
      }
    } else if (this.mode === 'angle') {
      this.points.push(point);
      this.addMarker(point);

      if (this.points.length === 3) {
        this.createFinalAngleMeasurement();
        this.points = [];
        this.clearTemp();
      }
    } else if (this.mode === 'circle') {
      this.points.push(point);
      this.addMarker(point);

      if (this.points.length === 3) {
        this.createFinalCircleMeasurement();
        this.points = [];
        this.clearTemp();
      }
    } else if (this.mode === 'area') {
      this.points.push(point);
      this.addMarker(point);
      const instr = this.hudPanel.querySelector('#measure-instruction');
      if (instr) instr.textContent = `Polygon: ${this.points.length} vertices selected. Click 'Complete Polygon' when done.`;
    } else if (this.mode === 'box') {
      this.createBoundingBoxMeasurement(hit.object);
    }
  }

  handleMouseMove(e) {
    const hit = this.getIntersection(e);
    if (!hit) return;

    const point = hit.point;

    if (this.mode === 'distance' && this.points.length === 1) {
      const p1 = this.points[0];
      const p2 = point;

      this.clearTemp();

      const geom = new THREE.BufferGeometry().setFromPoints([p1, p2]);
      const mat = new THREE.LineDashedMaterial({ color: 0xa855f7, dashSize: 0.2, gapSize: 0.1 });
      this.tempLine = new THREE.Line(geom, mat);
      this.tempLine.computeLineDistances();
      this.measurementGroup.add(this.tempLine);

      const dist = p1.distanceTo(p2);
      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
      this.tempLabel = this.createDistanceLabel(mid, `${dist.toFixed(3)} ${this.getUnitLabel()}`);
      this.measurementGroup.add(this.tempLabel);
    }
  }

  addMarker(position) {
    const scale = this.getModelScaleFactor() * 0.15;
    const geom = new THREE.SphereGeometry(scale, 16, 16);
    const mat = new THREE.MeshBasicMaterial({ color: 0x2dd4bf });
    const sphere = new THREE.Mesh(geom, mat);
    sphere.position.copy(position);
    this.measurementGroup.add(sphere);
    this.markers.push(sphere);
  }

  getModelScaleFactor() {
    if (!viewer.currentModel) return 1;
    const box = new THREE.Box3().setFromObject(viewer.currentModel);
    const size = box.getSize(new THREE.Vector3());
    return Math.max(size.x, size.y, size.z) / 10 || 1;
  }

  createFinalDistanceMeasurement() {
    const p1 = this.points[0];
    const p2 = this.points[1];
    
    const geom = new THREE.BufferGeometry().setFromPoints([p1, p2]);
    const mat = new THREE.LineBasicMaterial({ color: 0x2dd4bf, linewidth: 2 });
    const line = new THREE.Line(geom, mat);
    this.measurementGroup.add(line);

    const dist = p1.distanceTo(p2);
    const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    const label = this.createDistanceLabel(mid, `${dist.toFixed(3)} ${this.getUnitLabel()}`, true);
    this.measurementGroup.add(label);
  }

  createFinalAngleMeasurement() {
    const p1 = this.points[0];
    const vertex = this.points[1];
    const p2 = this.points[2];

    const v1 = p1.clone().sub(vertex);
    const v2 = p2.clone().sub(vertex);
    if (v1.lengthSq() < 1e-12 || v2.lengthSq() < 1e-12) {
      notify('Angle rays require distinct points from the vertex.', 'warning');
      return;
    }
    const angleRad = v1.normalize().angleTo(v2.normalize());
    const angleDeg = (angleRad * 180) / Math.PI;

    // Draw ray lines from vertex
    const lineGeom1 = new THREE.BufferGeometry().setFromPoints([vertex, p1]);
    const lineGeom2 = new THREE.BufferGeometry().setFromPoints([vertex, p2]);
    const lineMat = new THREE.LineBasicMaterial({ color: 0xf59e0b, linewidth: 2 });
    this.measurementGroup.add(new THREE.Line(lineGeom1, lineMat));
    this.measurementGroup.add(new THREE.Line(lineGeom2, lineMat));

    // Label at vertex
    const label = this.createDistanceLabel(vertex, `∠ ${angleDeg.toFixed(1)}°`, true);
    this.measurementGroup.add(label);
  }

  createBoundingBoxMeasurement(object) {
    const targetObj = object || viewer.currentModel;
    if (!targetObj) return;

    const box = new THREE.Box3().setFromObject(targetObj);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());

    // Wireframe box helper
    const boxGeom = new THREE.BoxGeometry(size.x, size.y, size.z);
    const edges = new THREE.EdgesGeometry(boxGeom);
    const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0x38bdf8, linewidth: 2 }));
    line.position.copy(center);
    this.measurementGroup.add(line);

    const vol = size.x * size.y * size.z;
    const labelText = `Bounding: ${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)} (Vol: ${vol.toFixed(1)})`;
    const labelPos = center.clone();
    labelPos.y += size.y / 2 + this.getModelScaleFactor() * 0.4;

    const label = this.createDistanceLabel(labelPos, labelText, true);
    this.measurementGroup.add(label);
  }

  calculateCircleFrom3Points(p1, p2, p3) {
    const res = calculateCircleFrom3Points(p1, p2, p3);
    if (!res) return null;
    return {
      center: new THREE.Vector3(res.center.x, res.center.y, res.center.z),
      radius: res.radius,
      diameter: res.diameter,
      circumference: res.circumference,
      normal: new THREE.Vector3(res.normal.x, res.normal.y, res.normal.z)
    };
  }

  createFinalCircleMeasurement() {
    if (this.points.length < 3) return;
    const circle = this.calculateCircleFrom3Points(this.points[0], this.points[1], this.points[2]);
    if (!circle) {
      notify('Selected points are collinear; pick 3 non-collinear points to fit a circle.', 'warning');
      return;
    }

    const segments = 64;
    const points = [];
    const basisU = new THREE.Vector3();
    if (Math.abs(circle.normal.y) < 0.9) {
      basisU.crossVectors(circle.normal, new THREE.Vector3(0, 1, 0)).normalize();
    } else {
      basisU.crossVectors(circle.normal, new THREE.Vector3(1, 0, 0)).normalize();
    }
    const basisV = new THREE.Vector3().crossVectors(circle.normal, basisU).normalize();

    for (let i = 0; i <= segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      const pt = circle.center.clone()
        .addScaledVector(basisU, Math.cos(theta) * circle.radius)
        .addScaledVector(basisV, Math.sin(theta) * circle.radius);
      points.push(pt);
    }

    const circleGeom = new THREE.BufferGeometry().setFromPoints(points);
    const circleLine = new THREE.Line(circleGeom, new THREE.LineBasicMaterial({ color: 0x38bdf8, linewidth: 2 }));
    this.measurementGroup.add(circleLine);

    const centerMarker = new THREE.Mesh(
      new THREE.SphereGeometry(this.getModelScaleFactor() * 0.1, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xa855f7 })
    );
    centerMarker.position.copy(circle.center);
    this.measurementGroup.add(centerMarker);

    const labelText = `Ø: ${circle.diameter.toFixed(3)} | R: ${circle.radius.toFixed(3)}`;
    const label = this.createDistanceLabel(circle.center, labelText, true);
    this.measurementGroup.add(label);
  }

  calculatePolygonAreaAndPerimeter(pts) {
    const res = calculatePolygonAreaAndPerimeter(pts);
    return {
      area: res.area,
      perimeter: res.perimeter,
      normal: new THREE.Vector3(res.normal.x, res.normal.y, res.normal.z)
    };
  }

  createFinalPolygonAreaMeasurement() {
    if (this.points.length < 3) return;
    const { area, perimeter } = this.calculatePolygonAreaAndPerimeter(this.points);

    // Draw boundary line loop
    const pts = [...this.points, this.points[0]];
    const loopGeom = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Line(loopGeom, new THREE.LineBasicMaterial({ color: 0x2dd4bf, linewidth: 2 }));
    this.measurementGroup.add(line);

    // Draw translucent polygon fill
    const triPositions = [];
    const p0 = this.points[0];
    for (let i = 1; i < this.points.length - 1; i++) {
      const p1 = this.points[i];
      const p2 = this.points[i + 1];
      triPositions.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    }
    const fillGeom = new THREE.BufferGeometry();
    fillGeom.setAttribute('position', new THREE.Float32BufferAttribute(triPositions, 3));
    fillGeom.computeVertexNormals();
    const fillMesh = new THREE.Mesh(
      fillGeom,
      new THREE.MeshBasicMaterial({
        color: 0x2dd4bf,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    this.measurementGroup.add(fillMesh);

    // Centroid for label
    const centroid = new THREE.Vector3();
    this.points.forEach(p => centroid.add(p));
    centroid.divideScalar(this.points.length);

    const labelText = `Area: ${area.toFixed(3)} sq | Perim: ${perimeter.toFixed(3)}`;
    const label = this.createDistanceLabel(centroid, labelText, true);
    this.measurementGroup.add(label);
  }

  createDistanceLabel(position, text, isFinal = false) {
    const canvas = document.createElement('canvas');
    canvas.width = 380;
    canvas.height = 70;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = isFinal ? 'rgba(15, 22, 33, 0.95)' : 'rgba(15, 22, 33, 0.7)';
    ctx.strokeStyle = isFinal ? '#2dd4bf' : 'rgba(255, 255, 255, 0.3)';
    ctx.lineWidth = 3;
    
    // Rounded rect
    ctx.beginPath();
    ctx.roundRect(4, 4, 372, 62, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 190, 35);

    const texture = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    
    const scale = this.getModelScaleFactor() * 0.9;
    sprite.scale.set(scale * 3.8, scale * 0.7, 1);
    sprite.position.copy(position);
    sprite.position.y += scale * 0.3;

    return sprite;
  }

  disposeObject3D(obj) {
    if (!obj) return;
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      const disposeMat = (m) => {
        if (m.map) m.map.dispose();
        m.dispose();
      };
      if (Array.isArray(obj.material)) obj.material.forEach(disposeMat);
      else disposeMat(obj.material);
    }
  }

  clearTemp() {
    if (this.tempLine) {
      this.measurementGroup.remove(this.tempLine);
      this.disposeObject3D(this.tempLine);
      this.tempLine = null;
    }
    if (this.tempLabel) {
      this.measurementGroup.remove(this.tempLabel);
      this.disposeObject3D(this.tempLabel);
      this.tempLabel = null;
    }
  }

  clearAll() {
    while (this.measurementGroup.children.length > 0) {
      const child = this.measurementGroup.children[0];
      this.disposeObject3D(child);
      this.measurementGroup.remove(child);
    }
    this.markers = [];
    this.labels = [];
    this.points = [];
    this.clearTemp();
  }
}

const measurementInstance = new MeasurementTool();
window.measurementInstance = measurementInstance;
export default measurementInstance;
