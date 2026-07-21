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
    
    if (pngBtn) pngBtn.addEventListener('click', (e) => {
      e.preventDefault();
      this.takeScreenshot();
    });
    
    if (gltfBtn) gltfBtn.addEventListener('click', (e) => {
      e.preventDefault();
      this.exportGLTF();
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
}

export default new ExportManager();
