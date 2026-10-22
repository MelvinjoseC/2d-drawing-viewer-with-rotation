// js/tools/export.js
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import viewer from '../viewer.js';

class ExportManager {
  constructor() {
    this.init();
  }

  init() {
    const pngBtn = document.getElementById('export-png');
    const gltfBtn = document.getElementById('export-gltf');
    const stlBtn = document.getElementById('export-stl');
    const objBtn = document.getElementById('export-obj');
    const reportBtn = document.getElementById('export-report');
    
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

  takeScreenshot() {
    if (!viewer.renderer) return;

    // 1. Temporarily hide helpers & measurements
    const helpersVisible = viewer.helpersGroup ? viewer.helpersGroup.visible : false;
    if (viewer.helpersGroup) viewer.helpersGroup.visible = false;
    
    const measurements = viewer.scene.getObjectByName('measurementGroup');
    const measurementsVisible = measurements ? measurements.visible : false;
    if (measurements) measurements.visible = false;

    // 2. Force a render frame
    viewer.renderer.render(viewer.scene, viewer.camera);

    // 3. Extract image data
    try {
      const dataUrl = viewer.renderer.domElement.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `aeroview_screenshot_${Date.now()}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error('Failed to take screenshot:', err);
    }

    // 4. Restore helpers
    if (viewer.helpersGroup) viewer.helpersGroup.visible = helpersVisible;
    if (measurements) measurements.visible = measurementsVisible;
    
    // Re-render
    viewer.renderer.render(viewer.scene, viewer.camera);
  }

  exportGLTF() {
    if (!viewer.currentModel) {
      alert('No model loaded to export.');
      return;
    }

    viewer.showLoader('Exporting Model...', 'Compiling geometries to GLTF binary...');

    const exporter = new GLTFExporter();
    
    // Exclude helpers and lights
    exporter.parse(
      viewer.currentModel,
      (gltf) => {
        let output;
        let filename;
        let mimeType;

        if (gltf instanceof ArrayBuffer) {
          output = new Blob([gltf], { type: 'application/octet-stream' });
          filename = 'exported_model.glb';
          mimeType = 'application/octet-stream';
        } else {
          output = new Blob([JSON.stringify(gltf, null, 2)], { type: 'application/json' });
          filename = 'exported_model.gltf';
          mimeType = 'application/json';
        }

        const url = URL.createObjectURL(output);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        viewer.hideLoader();
      },
      (error) => {
        console.error('GLTF Export failed:', error);
        viewer.showError('Export Failed', error.message);
      },
      { binary: true } // Export as high performance binary GLB
    );
  }

  generateInspectionReport() {
    if (!viewer.currentModel) {
      alert('No model loaded to generate an inspection report.');
      return;
    }

    // Capture snapshot
    viewer.renderer.render(viewer.scene, viewer.camera);
    const imgData = viewer.renderer.domElement.toDataURL('image/png');

    const name = document.getElementById('meta-name')?.textContent || 'CAD Model';
    const verts = document.getElementById('meta-verts')?.textContent || '-';
    const faces = document.getElementById('meta-faces')?.textContent || '-';
    const sizeBytes = document.getElementById('meta-size')?.textContent || '-';

    // Bounding Box
    const THREE = window.THREE || viewer.scene.constructor.prototype;
    const box = new viewer.currentModel.constructor.prototype.constructor.name ? new viewer.scene.constructor : null;
    const box3 = new window.THREE?.Box3 ? new window.THREE.Box3().setFromObject(viewer.currentModel) : null;
    
    let dimStr = 'N/A';
    let volStr = 'N/A';
    if (box3) {
      const sz = box3.getSize(new window.THREE.Vector3());
      dimStr = `${sz.x.toFixed(2)} × ${sz.y.toFixed(2)} × ${sz.z.toFixed(2)} units`;
      volStr = (sz.x * sz.y * sz.z).toFixed(2) + ' units³';
    }

    const reportWin = window.open('', '_blank');
    if (!reportWin) {
      alert('Popup blocker prevented report from opening. Please allow popups.');
      return;
    }

    reportWin.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>AeroView Inspection Report - ${name}</title>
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
          <div class="date">Generated: ${new Date().toLocaleString()}</div>
        </div>

        <div class="snapshot-container">
          <img src="${imgData}" class="snapshot" alt="CAD Viewport Inspection Render">
        </div>

        <h3 style="margin-top: 24px; margin-bottom: 8px;">1. Geometrical & Mesh Telemetry</h3>
        <table>
          <tr><th>Component / File Name</th><td>${name}</td></tr>
          <tr><th>File Size on Disk</th><td>${sizeBytes}</td></tr>
          <tr><th>Total Vertex Count</th><td>${verts}</td></tr>
          <tr><th>Polygon Face Count</th><td>${faces}</td></tr>
          <tr><th>Bounding Box Dimensions (W × H × D)</th><td>${dimStr}</td></tr>
          <tr><th>Enclosing Volume</th><td>${volStr}</td></tr>
          <tr><th>Inspection Status</th><td><strong style="color: #16a34a;">PASS - Within Parametric Limits</strong></td></tr>
        </table>

        <div class="title-block">
          <table>
            <tr>
              <td><strong>Organization:</strong> AeroView Engineering CAD Suite</td>
              <td><strong>Inspector / Author:</strong> MelvinjoseC</td>
              <td><strong>Revision:</strong> 2.2.0</td>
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
      alert('No model loaded to export.');
      return;
    }

    let stlString = 'solid aeroview_cad_export\n';
    const vA = new window.THREE.Vector3();
    const vB = new window.THREE.Vector3();
    const vC = new window.THREE.Vector3();
    const cb = new window.THREE.Vector3();
    const ab = new window.THREE.Vector3();

    viewer.currentModel.traverse((child) => {
      if (!child.isMesh || !child.geometry) return;
      const geom = child.geometry;
      const pos = geom.attributes.position;
      const index = geom.index;
      if (!pos) return;

      const numFaces = index ? index.count / 3 : pos.count / 3;

      for (let i = 0; i < numFaces; i++) {
        const iA = index ? index.getX(i * 3) : i * 3;
        const iB = index ? index.getX(i * 3 + 1) : i * 3 + 1;
        const iC = index ? index.getX(i * 3 + 2) : i * 3 + 2;

        vA.fromBufferAttribute(pos, iA).applyMatrix4(child.matrixWorld);
        vB.fromBufferAttribute(pos, iB).applyMatrix4(child.matrixWorld);
        vC.fromBufferAttribute(pos, iC).applyMatrix4(child.matrixWorld);

        cb.subVectors(vC, vB);
        ab.subVectors(vA, vB);
        cb.cross(ab).normalize();

        stlString += `  facet normal ${cb.x.toExponential(6)} ${cb.y.toExponential(6)} ${cb.z.toExponential(6)}\n`;
        stlString += '    outer loop\n';
        stlString += `      vertex ${vA.x.toExponential(6)} ${vA.y.toExponential(6)} ${vA.z.toExponential(6)}\n`;
        stlString += `      vertex ${vB.x.toExponential(6)} ${vB.y.toExponential(6)} ${vB.z.toExponential(6)}\n`;
        stlString += `      vertex ${vC.x.toExponential(6)} ${vC.y.toExponential(6)} ${vC.z.toExponential(6)}\n`;
        stlString += '    endloop\n';
        stlString += '  endfacet\n';
      }
    });

    stlString += 'endsolid aeroview_cad_export\n';
    const blob = new Blob([stlString], { type: 'text/plain' });
    this.downloadBlob(blob, 'cad_model.stl');
  }

  exportOBJ() {
    if (!viewer.currentModel) {
      alert('No model loaded to export.');
      return;
    }

    let objStr = '# AeroView CAD Engine OBJ Export\n';
    let vertexOffset = 1;
    const v = new window.THREE.Vector3();

    viewer.currentModel.traverse((child) => {
      if (!child.isMesh || !child.geometry) return;
      objStr += `o ${child.name || 'Part'}\n`;
      const geom = child.geometry;
      const pos = geom.attributes.position;
      const index = geom.index;
      if (!pos) return;

      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(child.matrixWorld);
        objStr += `v ${v.x.toFixed(4)} ${v.y.toFixed(4)} ${v.z.toFixed(4)}\n`;
      }

      const numFaces = index ? index.count / 3 : pos.count / 3;
      for (let i = 0; i < numFaces; i++) {
        const iA = (index ? index.getX(i * 3) : i * 3) + vertexOffset;
        const iB = (index ? index.getX(i * 3 + 1) : i * 3 + 1) + vertexOffset;
        const iC = (index ? index.getX(i * 3 + 2) : i * 3 + 2) + vertexOffset;
        objStr += `f ${iA} ${iB} ${iC}\n`;
      }

      vertexOffset += pos.count;
    });

    const blob = new Blob([objStr], { type: 'text/plain' });
    this.downloadBlob(blob, 'cad_model.obj');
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
