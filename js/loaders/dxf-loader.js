// js/loaders/dxf-loader.js
import * as THREE from 'three';

// Helper to dynamically load script from CDN
function loadScript(url) {
  return new Promise((resolve, reject) => {
    if (window.DxfParser) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = url;
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

export async function loadDXFModel(file, viewer) {
  // Load dxf-parser from CDN
  viewer.updateLoaderProgress(10, 'Loading DXF parser engine...');
  await loadScript('https://cdn.jsdelivr.net/npm/dxf-parser@1.1.2/dist/dxf-parser.min.js');

  viewer.updateLoaderProgress(30, 'Reading DXF file content...');
  const text = await file.text();

  viewer.updateLoaderProgress(60, 'Parsing vector layers...');
  const parser = new window.DxfParser();
  const dxf = parser.parseSync(text);

  if (!dxf || !dxf.entities) {
    throw new Error('Invalid DXF file or no entities found.');
  }

  viewer.updateLoaderProgress(80, 'Generating Three.js vector scene...');
  const group = new THREE.Group();
  
  // Custom material for cyan drawing lines (sleek blueprint look)
  const lineMaterial = new THREE.LineBasicMaterial({ color: 0x2dd4bf });
  
  dxf.entities.forEach((e) => {
    try {
      if (e.type === 'LINE') {
        const geom = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(e.vertices[0].x, e.vertices[0].y, e.vertices[0].z || 0),
          new THREE.Vector3(e.vertices[1].x, e.vertices[1].y, e.vertices[1].z || 0)
        ]);
        const line = new THREE.Line(geom, lineMaterial);
        group.add(line);
      } 
      else if (e.type === 'LWPOLYLINE' || e.type === 'POLYLINE') {
        const points = e.vertices.map(v => new THREE.Vector3(v.x, v.y, v.z || 0));
        if (e.shape && points.length > 0) {
          points.push(points[0].clone()); // close loop
        }
        const geom = new THREE.BufferGeometry().setFromPoints(points);
        const line = new THREE.Line(geom, lineMaterial);
        group.add(line);
      } 
      else if (e.type === 'CIRCLE') {
        const radius = e.radius;
        const center = e.center;
        const points = [];
        const segments = 64;
        for (let i = 0; i <= segments; i++) {
          const theta = (i / segments) * Math.PI * 2;
          points.push(new THREE.Vector3(
            center.x + Math.cos(theta) * radius,
            center.y + Math.sin(theta) * radius,
            center.z || 0
          ));
        }
        const geom = new THREE.BufferGeometry().setFromPoints(points);
        const line = new THREE.Line(geom, lineMaterial);
        group.add(line);
      } 
      else if (e.type === 'ARC') {
        const radius = e.radius;
        const center = e.center;
        const startAngle = e.startAngle;
        const endAngle = e.endAngle;
        const points = [];
        const segments = 32;
        
        let diff = endAngle - startAngle;
        if (diff < 0) diff += Math.PI * 2;
        
        for (let i = 0; i <= segments; i++) {
          const theta = startAngle + (i / segments) * diff;
          points.push(new THREE.Vector3(
            center.x + Math.cos(theta) * radius,
            center.y + Math.sin(theta) * radius,
            center.z || 0
          ));
        }
        const geom = new THREE.BufferGeometry().setFromPoints(points);
        const line = new THREE.Line(geom, lineMaterial);
        group.add(line);
      }
    } catch (err) {
      // Ignore individually broken entities to show as much model as possible
      console.warn('Error parsing entity:', e, err);
    }
  });

  if (group.children.length === 0) {
    throw new Error('No renderable vector geometry found in DXF.');
  }

  // Set default view to orthographic (top-down blueprint)
  viewer.setCameraMode('orthographic');
  
  return group;
}
