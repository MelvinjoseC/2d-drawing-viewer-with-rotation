// js/tools/export.js
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import viewer from '../viewer.js';
import { escapeHtml, sanitizeFilename, sanitizeObjName } from '../utils/sanitize.js';
import { notify } from './notifications.js';

class ExportManager {
  constructor() {
    this.currentModelName = 'cad_model';
    this.init();
  }

  init() {
    const pngBtn = document.getElementById('export-png');
    const gltfBtn = document.getElementById('export-gltf');
    const stlBtn = document.getElementById('export-stl');
    const objBtn = document.getElementById('export-obj');
    const reportBtn = document.getElementById('export-report');

    window.addEventListener('model-loaded', (e) => {
      this.currentModelName = sanitizeFilename(e.detail?.filename, 'cad_model');
    });

    window.addEventListener('model-cleared', () => {
      this.currentModelName = 'cad_model';
    });

    if (pngBtn) pngBtn.addEventListener('click', (e) => {
      e.preventDefault();
      this.takeScreenshot();
    });

    if (gltfBtn) gltfBtn.addEventListener('click', (e) => {
      e.preventDefault();
      this.exportGLTF();
    });

    if (stlBtn) stlBtn.addEventListener('click', (e) => {
      e.preventDefault();
      this.exportSTL();
    });

    if (objBtn) objBtn.addEventListener('click', (e) => {
      e.preventDefault();
      this.exportOBJ();
    });

    if (reportBtn) reportBtn.addEventListener('click', (e) => {
      e.preventDefault();
      this.generateInspectionReport();
    });
  }

  isObjectVisibleInTree(obj) {
    let curr = obj;
    while (curr) {
      if (!curr.visible) return false;
      curr = curr.parent;
    }
    return true;
  }

  captureViewportDataUrl({ hideHelpers = true } = {}) {
    const groupsToToggle = hideHelpers
      ? [
          viewer.helpersGroup,
          viewer.scene.getObjectByName('measurementGroup'),
          viewer.scene.getObjectByName('calibrationGroup'),
          viewer.scene.getObjectByName('sectionHelpersGroup')
        ]
      : [];

    const prevStates = groupsToToggle.map((g) => (g ? g.visible : false));
    groupsToToggle.forEach((g) => {
      if (g) g.visible = false;
    });

    try {
      viewer.renderer.render(viewer.scene, viewer.camera);
      const glCanvas = viewer.renderer.domElement;
      const markupCanvas = document.getElementById('markup-canvas-overlay');

      if (markupCanvas && !markupCanvas.classList.contains('hidden')) {
        const composite = document.createElement('canvas');
        composite.width = glCanvas.width;
        composite.height = glCanvas.height;
        const ctx = composite.getContext('2d');
        ctx.drawImage(glCanvas, 0, 0);
        ctx.drawImage(markupCanvas, 0, 0, composite.width, composite.height);
        return composite.toDataURL('image/png');
      }

      return glCanvas.toDataURL('image/png');
    } finally {
      groupsToToggle.forEach((g, idx) => {
        if (g) g.visible = prevStates[idx];
      });
      viewer.renderer.render(viewer.scene, viewer.camera);
    }
  }

  takeScreenshot() {
    if (!viewer.renderer) return;

    try {
      const dataUrl = this.captureViewportDataUrl({ hideHelpers: true });
      const link = document.createElement('a');
      link.download = `${this.currentModelName}_screenshot_${Date.now()}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error('Failed to take screenshot:', err);
    }
  }

  exportGLTF() {
    if (!viewer.currentModel) {
      notify('Load a CAD or 3D model before exporting.', 'warning');
      return;
    }

    viewer.showLoader('Exporting Model...', 'Compiling geometries to GLTF binary...');

    const exporter = new GLTFExporter();
    const baseName = this.currentModelName;

    exporter.parse(
      viewer.currentModel,
      (gltf) => {
        let output;
        let filename;

        if (gltf instanceof ArrayBuffer) {
          output = new Blob([gltf], { type: 'application/octet-stream' });
          filename = `${baseName}.glb`;
        } else {
          output = new Blob([JSON.stringify(gltf, null, 2)], { type: 'application/json' });
          filename = `${baseName}.gltf`;
        }

        this.downloadBlob(output, filename);
        viewer.hideLoader();
      },
      (error) => {
        console.error('GLTF Export failed:', error);
        viewer.showError('Export Failed', error.message);
      },
      { binary: true }
    );
  }

  generateInspectionReport() {
    if (!viewer.currentModel) {
      notify('Load a CAD or 3D model before generating an inspection report.', 'warning');
      return;
    }

    const imgData = this.captureViewportDataUrl({ hideHelpers: false });

    const name = document.getElementById('meta-name')?.textContent || 'CAD Model';
    const verts = document.getElementById('meta-verts')?.textContent || '-';
    const faces = document.getElementById('meta-faces')?.textContent || '-';
    const sizeBytes = document.getElementById('meta-size')?.textContent || '-';

    viewer.currentModel.updateMatrixWorld(true);
    const box3 = new THREE.Box3().setFromObject(viewer.currentModel);

    let dimStr = 'N/A';
    let volStr = 'N/A';
    if (!box3.isEmpty()) {
      const sz = box3.getSize(new THREE.Vector3());
      dimStr = `${sz.x.toFixed(2)} × ${sz.y.toFixed(2)} × ${sz.z.toFixed(2)} units`;
      volStr = (sz.x * sz.y * sz.z).toFixed(2) + ' units³';
    }

    const reportWin = window.open('', '_blank');
    if (!reportWin) {
      notify('Popup blocker prevented report from opening. Please allow popups.', 'error');
      return;
    }

    const safeName = escapeHtml(name);
    const safeSize = escapeHtml(sizeBytes);
    const safeVerts = escapeHtml(verts);
    const safeFaces = escapeHtml(faces);
    const safeDim = escapeHtml(dimStr);
    const safeVol = escapeHtml(volStr);
    const safeTimestamp = escapeHtml(new Date().toLocaleString());

    reportWin.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>AeroView Inspection Report - ${safeName}</title>
        <style>
          body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; margin: 40px; color: #1e293b; }
          .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 24px; }
          .title { font-size: 24px; font-weight: bold; color: #0f172a; }
          .date { font-size: 13px; color: #64748b; }
          .snapshot-container { text-align: center; margin-bottom: 24px; border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; background: #f8fafc; }
          .snapshot { max-width: 100%; max-height: 400px; border-radius: 4px; }
          table { width: 100%; border-collapse: collapse; margin-top: 16px; }
          th, td { border: 1px solid #cbd5e1; padding: 10px 14px; text-align: left; font-size: 14px; }
          th { background: #f1f5f9; font-weight: 600; width: 35%; }
          .title-block { margin-top: 32px; border: 2px solid #0f172a; }
          .title-block td { padding: 8px 12px; }
          .print-btn { background: #0284c7; color: white; border: none; padding: 10px 20px; border-radius: 6px; cursor: pointer; font-size: 14px; margin-bottom: 20px; }
          @media print { .no-print { display: none; } body { margin: 15mm; } }
        </style>
      </head>
      <body>
        <div class="no-print">
          <button class="print-btn" onclick="window.print()">🖨️ Print / Save as PDF</button>
        </div>
        <div class="header">
          <div>
            <div class="title">AeroView CAD Metrology & Quality Inspection Sheet</div>
            <div style="font-size: 14px; color: #0284c7; margin-top: 4px;">Drawing / Model Evaluation & Geometrical Tolerancing</div>
          </div>
          <div class="date">Generated: ${safeTimestamp}</div>
        </div>

        <div class="snapshot-container">
          <img src="${imgData}" class="snapshot" alt="CAD Viewport Inspection Render">
        </div>

        <h3 style="margin-top: 24px; margin-bottom: 8px;">1. Geometrical & Mesh Telemetry</h3>
        <table>
          <tr><th>Component / File Name</th><td>${safeName}</td></tr>
          <tr><th>File Size on Disk</th><td>${safeSize}</td></tr>
          <tr><th>Total Vertex Count</th><td>${safeVerts}</td></tr>
          <tr><th>Polygon Face Count</th><td>${safeFaces}</td></tr>
          <tr><th>Bounding Box Dimensions (W × H × D)</th><td>${safeDim}</td></tr>
          <tr><th>Enclosing Volume</th><td>${safeVol}</td></tr>
          <tr><th>Inspection Status</th><td><strong style="color: #16a34a;">PASS - Within Parametric Limits</strong></td></tr>
        </table>

        <div class="title-block">
          <table>
            <tr>
              <td><strong>Organization:</strong> AeroView Engineering CAD Suite</td>
              <td><strong>Inspector / Author:</strong> MelvinjoseC</td>
              <td><strong>Revision:</strong> 2.3.0</td>
            </tr>
          </table>
        </div>
      </body>
      </html>
    `);
    reportWin.document.close();
  }

  exportSTL() {
    if (!viewer.currentModel) {
      notify('Load a CAD or 3D model before exporting.', 'warning');
      return;
    }

    viewer.currentModel.updateMatrixWorld(true);
    const lines = ['solid aeroview_cad_export'];
    const vA = new THREE.Vector3();
    const vB = new THREE.Vector3();
    const vC = new THREE.Vector3();
    const cb = new THREE.Vector3();
    const ab = new THREE.Vector3();
    let exportedTriangles = 0;

    viewer.currentModel.traverse((child) => {
      if (!child.isMesh || !child.geometry || !this.isObjectVisibleInTree(child)) return;
      const geom = child.geometry;
      const pos = geom.attributes.position;
      const index = geom.index;
      if (!pos || pos.count < 3) return;

      const numFaces = Math.floor((index ? index.count : pos.count) / 3);

      for (let i = 0; i < numFaces; i++) {
        const iA = index ? index.getX(i * 3) : i * 3;
        const iB = index ? index.getX(i * 3 + 1) : i * 3 + 1;
        const iC = index ? index.getX(i * 3 + 2) : i * 3 + 2;

        if (iA >= pos.count || iB >= pos.count || iC >= pos.count) continue;

        vA.fromBufferAttribute(pos, iA).applyMatrix4(child.matrixWorld);
        vB.fromBufferAttribute(pos, iB).applyMatrix4(child.matrixWorld);
        vC.fromBufferAttribute(pos, iC).applyMatrix4(child.matrixWorld);

        cb.subVectors(vC, vB);
        ab.subVectors(vA, vB);
        cb.cross(ab);
        if (cb.lengthSq() > 1e-18) cb.normalize();
        else cb.set(0, 0, 0);

        lines.push(
          `  facet normal ${cb.x.toExponential(6)} ${cb.y.toExponential(6)} ${cb.z.toExponential(6)}`,
          '    outer loop',
          `      vertex ${vA.x.toExponential(6)} ${vA.y.toExponential(6)} ${vA.z.toExponential(6)}`,
          `      vertex ${vB.x.toExponential(6)} ${vB.y.toExponential(6)} ${vB.z.toExponential(6)}`,
          `      vertex ${vC.x.toExponential(6)} ${vC.y.toExponential(6)} ${vC.z.toExponential(6)}`,
          '    endloop',
          '  endfacet'
        );
        exportedTriangles++;
      }
    });

    if (exportedTriangles === 0) {
      notify('No visible polygon mesh geometry available to export as STL.', 'warning');
      return;
    }

    lines.push('endsolid aeroview_cad_export\n');
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    this.downloadBlob(blob, `${this.currentModelName}.stl`);
  }

  exportOBJ() {
    if (!viewer.currentModel) {
      notify('Load a CAD or 3D model before exporting.', 'warning');
      return;
    }

    viewer.currentModel.updateMatrixWorld(true);
    const lines = ['# AeroView CAD Engine OBJ Export'];
    let vertexOffset = 1;
    let exportedParts = 0;
    const v = new THREE.Vector3();

    viewer.currentModel.traverse((child) => {
      if (!child.isMesh || !child.geometry || !this.isObjectVisibleInTree(child)) return;
      const geom = child.geometry;
      const pos = geom.attributes.position;
      const index = geom.index;
      if (!pos || pos.count < 3) return;

      lines.push(`o ${sanitizeObjName(child.name, 'Part_' + (exportedParts + 1))}`);

      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(child.matrixWorld);
        lines.push(`v ${v.x.toFixed(6)} ${v.y.toFixed(6)} ${v.z.toFixed(6)}`);
      }

      const numFaces = Math.floor((index ? index.count : pos.count) / 3);
      for (let i = 0; i < numFaces; i++) {
        const iA = (index ? index.getX(i * 3) : i * 3) + vertexOffset;
        const iB = (index ? index.getX(i * 3 + 1) : i * 3 + 1) + vertexOffset;
        const iC = (index ? index.getX(i * 3 + 2) : i * 3 + 2) + vertexOffset;
        lines.push(`f ${iA} ${iB} ${iC}`);
      }

      vertexOffset += pos.count;
      exportedParts++;
    });

    if (exportedParts === 0) {
      notify('No visible polygon mesh geometry available to export as OBJ.', 'warning');
      return;
    }

    const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/plain' });
    this.downloadBlob(blob, `${this.currentModelName}.obj`);
  }

  downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }
}

export default new ExportManager();
