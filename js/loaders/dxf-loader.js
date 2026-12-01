// js/loaders/dxf-loader.js
import * as THREE from 'three';

let dxfScriptPromise = null;

function loadScript(url) {
  if (window.DxfParser) return Promise.resolve();
  if (dxfScriptPromise) return dxfScriptPromise;

  dxfScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = url;
    script.onload = resolve;
    script.onerror = (err) => {
      dxfScriptPromise = null;
      reject(new Error(`Failed to load DXF parser script: ${err?.message || url}`));
    };
    document.head.appendChild(script);
  });
  return dxfScriptPromise;
}

function getLayerMaterial(dxf, layerName, materialCache) {
  if (materialCache.has(layerName)) return materialCache.get(layerName);

  let hexColor = 0x2dd4bf;
  const layerMeta = dxf?.tables?.layer?.layers?.[layerName];
  if (layerMeta && typeof layerMeta.color === 'number' && layerMeta.color > 0) {
    hexColor = layerMeta.color;
  }

  const mat = new THREE.LineBasicMaterial({ color: hexColor });
  materialCache.set(layerName, mat);
  return mat;
}

export async function loadDXFModel(file, viewer) {
  if (!file || file.size === 0) {
    throw new Error('DXF file is empty.');
  }

  viewer.updateLoaderProgress(10, 'Loading DXF parser engine...');
  await loadScript('https://cdn.jsdelivr.net/npm/dxf-parser@1.1.2/dist/dxf-parser.min.js');

  viewer.updateLoaderProgress(30, 'Reading DXF file content...');
  const text = await file.text();
  if (!text || !text.trim()) {
    throw new Error('DXF file contains no readable text.');
  }

  viewer.updateLoaderProgress(60, 'Parsing vector layers...');
  const parser = new window.DxfParser();
  const dxf = parser.parseSync(text);

  if (!dxf || !Array.isArray(dxf.entities) || dxf.entities.length === 0) {
    throw new Error('Invalid DXF file or no entities found.');
  }

  viewer.updateLoaderProgress(80, 'Generating Three.js vector scene...');
  const rootGroup = new THREE.Group();
  rootGroup.name = file.name || 'DXF Drawing';

  const layerGroups = new Map();
  const materialCache = new Map();
  const pointPositions = [];

  const getLayerGroup = (layerName) => {
    const key = layerName || '0';
    if (!layerGroups.has(key)) {
      const grp = new THREE.Group();
      grp.name = `Layer: ${key}`;
      layerGroups.set(key, grp);
      rootGroup.add(grp);
    }
    return layerGroups.get(key);
  };

  dxf.entities.forEach((e) => {
    try {
      const layerName = e.layer || '0';
      const targetGroup = getLayerGroup(layerName);
      const lineMaterial = getLayerMaterial(dxf, layerName, materialCache);

      if (e.type === 'LINE' && Array.isArray(e.vertices) && e.vertices.length >= 2) {
        const geom = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(e.vertices[0].x, e.vertices[0].y, e.vertices[0].z || 0),
          new THREE.Vector3(e.vertices[1].x, e.vertices[1].y, e.vertices[1].z || 0)
        ]);
        const line = new THREE.Line(geom, lineMaterial);
        line.name = 'Line';
        targetGroup.add(line);
      } else if ((e.type === 'LWPOLYLINE' || e.type === 'POLYLINE') && Array.isArray(e.vertices) && e.vertices.length >= 2) {
        const points = e.vertices.map(v => new THREE.Vector3(v.x, v.y, v.z || 0));
        if (e.shape && points.length > 0) {
          points.push(points[0].clone());
        }
        const geom = new THREE.BufferGeometry().setFromPoints(points);
        const line = new THREE.Line(geom, lineMaterial);
        line.name = 'Polyline';
        targetGroup.add(line);
      } else if (e.type === 'CIRCLE' && e.center && Number.isFinite(e.radius) && e.radius > 0) {
        const points = [];
        const segments = 64;
        for (let i = 0; i <= segments; i++) {
          const theta = (i / segments) * Math.PI * 2;
          points.push(new THREE.Vector3(
            e.center.x + Math.cos(theta) * e.radius,
            e.center.y + Math.sin(theta) * e.radius,
            e.center.z || 0
          ));
        }
        const geom = new THREE.BufferGeometry().setFromPoints(points);
        const line = new THREE.Line(geom, lineMaterial);
        line.name = 'Circle';
        targetGroup.add(line);
      } else if (e.type === 'ARC' && e.center && Number.isFinite(e.radius) && e.radius > 0) {
        const startAngle = Number.isFinite(e.startAngle) ? e.startAngle : 0;
        const endAngle = Number.isFinite(e.endAngle) ? e.endAngle : Math.PI * 2;
        const points = [];
        const segments = 32;

        let diff = endAngle - startAngle;
        if (diff <= 0) diff += Math.PI * 2;

        for (let i = 0; i <= segments; i++) {
          const theta = startAngle + (i / segments) * diff;
          points.push(new THREE.Vector3(
            e.center.x + Math.cos(theta) * e.radius,
            e.center.y + Math.sin(theta) * e.radius,
            e.center.z || 0
          ));
        }
        const geom = new THREE.BufferGeometry().setFromPoints(points);
        const line = new THREE.Line(geom, lineMaterial);
        line.name = 'Arc';
        targetGroup.add(line);
      } else if (e.type === 'ELLIPSE' && e.center && e.majorAxisEndPoint) {
        const major = new THREE.Vector3(e.majorAxisEndPoint.x, e.majorAxisEndPoint.y, e.majorAxisEndPoint.z || 0);
        const rx = major.length();
        const ry = rx * (Number.isFinite(e.axisRatio) ? e.axisRatio : 1);
        if (rx > 0 && ry > 0) {
          const rotation = Math.atan2(major.y, major.x);
          const startAngle = Number.isFinite(e.startAngle) ? e.startAngle : 0;
          const endAngle = Number.isFinite(e.endAngle) ? e.endAngle : Math.PI * 2;
          const curve = new THREE.EllipseCurve(e.center.x, e.center.y, rx, ry, startAngle, endAngle, false, rotation);
          const pts2D = curve.getPoints(48);
          const pts3D = pts2D.map(p => new THREE.Vector3(p.x, p.y, e.center.z || 0));
          const geom = new THREE.BufferGeometry().setFromPoints(pts3D);
          const line = new THREE.Line(geom, lineMaterial);
          line.name = 'Ellipse';
          targetGroup.add(line);
        }
      } else if (e.type === 'SPLINE') {
        const rawPts = (Array.isArray(e.fitPoints) && e.fitPoints.length >= 2)
          ? e.fitPoints
          : (Array.isArray(e.controlPoints) ? e.controlPoints : []);
        if (rawPts.length >= 2) {
          const vecs = rawPts.map(p => new THREE.Vector3(p.x, p.y, p.z || 0));
          const curve = new THREE.CatmullRomCurve3(vecs);
          const sampled = curve.getPoints(Math.max(24, vecs.length * 8));
          const geom = new THREE.BufferGeometry().setFromPoints(sampled);
          const line = new THREE.Line(geom, lineMaterial);
          line.name = 'Spline';
          targetGroup.add(line);
        }
      } else if (e.type === 'POINT' && e.position) {
        pointPositions.push(e.position.x, e.position.y, e.position.z || 0);
      }
    } catch (err) {
      console.warn('Error parsing DXF entity:', e, err);
    }
  });

  if (pointPositions.length >= 3) {
    const ptGeom = new THREE.BufferGeometry();
    ptGeom.setAttribute('position', new THREE.Float32BufferAttribute(pointPositions, 3));
    const ptMat = new THREE.PointsMaterial({ color: 0xf59e0b, size: 0.25, sizeAttenuation: false });
    const pts = new THREE.Points(ptGeom, ptMat);
    pts.name = 'DXF Points';
    rootGroup.add(pts);
  }

  const hasRenderable = layerGroups.size > 0 && Array.from(layerGroups.values()).some(g => g.children.length > 0);
  if (!hasRenderable && pointPositions.length === 0) {
    throw new Error('No renderable vector geometry found in DXF.');
  }

  // Default to orthographic mode for 2D vector drawings
  viewer.setCameraMode('orthographic');

  return rootGroup;
}
