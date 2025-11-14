# app.py
# DXF 2D wireframe viewer with proper OCS->WCS handling + block expansion.
# Pure 2D screen export: current visible geometry (with rotations) -> DXF (client-side).
# Renders: LINE, LWPOLYLINE, POLYLINE (2D/3D), ARC, CIRCLE (tessellated),
#          3DFACE, POLYFACE, MESH, INSERT (recursive),
#          + SPLINE + ELLIPSE via tessellation
# Filters: "Blocks only" (only geometry from blocks)
# pip install flask ezdxf

from flask import Flask, request, render_template_string
import json, math, tempfile, os, base64
import ezdxf
from ezdxf.math import Vec3, OCS
from ezdxf.addons.drawing import RenderContext, Frontend
from ezdxf.addons.drawing.backend import Backend
from ezdxf.addons.drawing.properties import Properties

app = Flask(__name__)

HTML = r"""
<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>DXF 2D Viewer — Blocks & OCS</title>
  <style>
    html,body { height:100%; margin:0; font-family:system-ui, sans-serif; background:#0b0f14; color:#e6eef8; }
    #topbar { padding:10px; border-bottom:1px solid #1c2733; display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
    #viewer { position:absolute; top:64px; left:0; right:0; bottom:0; }
    .btn { background:#1d2a38; color:#e6eef8; border:1px solid #2a394c; padding:6px 10px; border-radius:8px; cursor:pointer; }
    .btn:hover { background:#223447; }
    #stats { opacity:.85; font-size:12px; }
    label { display:inline-flex; align-items:center; gap:6px; }
    #rotationControls { display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-left:12px; }
    #rotationControls label { display:inline-flex; align-items:center; gap:4px; font-size:12px; }
    #rotationControls input { background:#1d2a38; color:#e6eef8; border:1px solid #2a394c; border-radius:6px; padding:4px 6px; width:58px; }
    #rotationControls .btn { padding:4px 8px; }
  </style>

  <!-- Import maps + shim -->
  <script async src="https://unpkg.com/es-module-shims@1.9.0/dist/es-module-shims.js"></script>
  <script type="importmap">
  {
    "imports": {
      "three": "https://unpkg.com/three@0.160.0/build/three.module.js",
      "three/addons/": "https://unpkg.com/three@0.160.0/examples/jsm/"
    }
  }
  </script>
</head>
<body>
  <div id="topbar">
    <form id="f" method="post" action="/upload" enctype="multipart/form-data">
      <input type="file" name="file" accept=".dxf" multiple required />
      <button class="btn" type="submit">Upload & View</button>
    </form>

    <button class="btn" id="fitBtn" disabled>Fit View</button>
    <button class="btn" id="gridBtn" disabled>Toggle Grid</button>
    <button class="btn" id="downloadBtn" disabled>Download DXF</button>

    <label><input type="checkbox" id="blocksOnly" disabled /> Blocks only</label>

    <!-- 2D rotation controls (apply to 001,002,003 simultaneously) -->
    <div id="rotationControls">
      <span>Rotate blocks <b>001, 002, 003</b>:</span>
      <label>X <input type="number" id="rotX" step="1" value="0" disabled></label>
      <label>Y <input type="number" id="rotY" step="1" value="0" disabled></label>
      <label>Z <input type="number" id="rotZ" step="1" value="0" disabled></label>
      <button type="button" class="btn" id="applyRotation" disabled>Apply</button>
      <button type="button" class="btn" id="resetRotation" disabled>Reset</button>
    </div>

    <span id="stats"></span>
  </div>

  <div id="viewer"></div>
  <script id="model-json" type="application/json">{{ model_json | safe }}</script>

  <script type="module">
    import * as THREE from 'three';
    import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

    const DATA = JSON.parse(document.getElementById('model-json').textContent || '{}');

    const TARGET_NAMES = new Set(["001","002","003"]); // rotate only these blocks

    const downloadBtn = document.getElementById('downloadBtn');

    // Rotation inputs (apply to TARGET_NAMES)
    const rotXInput = document.getElementById('rotX');
    const rotYInput = document.getElementById('rotY');
    const rotZInput = document.getElementById('rotZ');
    const applyRotationBtn = document.getElementById('applyRotation');
    const resetRotationBtn = document.getElementById('resetRotation');

    let renderer, scene, camera, controls, grid;
    let grp_all, grp_blocks;

    // Only block entries are stored here
    const sourceEntries = [];   // { name, is_block:true, groups:{all,blocks}, rotation:{x,y,z}, center:Vector3 }

    setRotationControlsEnabled(false);
    if (applyRotationBtn) applyRotationBtn.addEventListener('click', applyRotationFromInputs);
    if (resetRotationBtn) resetRotationBtn.addEventListener('click', resetRotationForTargets);

    function setRotationControlsEnabled(enabled) {
      const elems = [rotXInput, rotYInput, rotZInput, applyRotationBtn, resetRotationBtn];
      elems.forEach(el => { if (el) el.disabled = !enabled; });
    }

    function hasGeometry(ds) {
      if (!ds) return false;
      return !!((ds.lines && ds.lines.length) || (ds.triangles && ds.triangles.length) || (ds.solid_boxes && ds.solid_boxes.length));
    }

    function clearGroup(group) {
      if (!group) return;
      while (group.children.length) {
        group.remove(group.children[0]);
      }
    }

    function addSourceEntry(source, index) {
      // Skip anything that isn't a block entry
      if (!source.is_block) return;

      const data = source.data || {};
      const entry = {
        name: source.name || ("Block " + (index + 1)),
        is_block: true,
        groups: {},
        rotation: { x: 0, y: 0, z: 0 },
      };

      const bbox = source.bbox || data.bbox;
      const center = new THREE.Vector3();
      if (bbox) {
        center.set(
          (bbox[0] + bbox[3]) * 0.5,
          (bbox[1] + bbox[4]) * 0.5,
          (bbox[2] + bbox[5]) * 0.5
        );
      }
      entry.center = center;

      function attachSubset(subset, parentGroup) {
        if (!hasGeometry(subset)) return null;
        const pivot = new THREE.Group();
        pivot.position.copy(center);

        const geomGroup = new THREE.Group();
        build(subset, geomGroup);
        geomGroup.position.set(-center.x, -center.y, -center.z);
        pivot.add(geomGroup);
        parentGroup.add(pivot);
        return pivot;
      }

      // Attach the block's geometry to both master groups so it's visible in both modes
      entry.groups.all    = attachSubset(data.all,            grp_all);
      entry.groups.blocks = attachSubset(data.only_blocks || data.all, grp_blocks);

      sourceEntries.push(entry);
    }

    function setEntryRotation(entry, xDeg, yDeg, zDeg) {
      if (!entry || !entry.is_block) return; // do nothing for non-blocks
      const xRad = THREE.MathUtils.degToRad(xDeg);
      const yRad = THREE.MathUtils.degToRad(yDeg);
      const zRad = THREE.MathUtils.degToRad(zDeg);
      // Rotate the block's pivots in both visibility groups
      const targets = [entry.groups.all, entry.groups.blocks];
      targets.forEach(g => { if (g) g.rotation.set(xRad, yRad, zRad); });
      entry.rotation = { x: xDeg, y: yDeg, z: zDeg };
    }

    function applyRotationToTargetNames(xDeg, yDeg, zDeg) {
      for (const entry of sourceEntries) {
        if (entry.is_block && TARGET_NAMES.has(entry.name)) {
          setEntryRotation(entry, xDeg, yDeg, zDeg);
        }
      }
    }

    function applyRotationFromInputs() {
      const xDeg = parseFloat(rotXInput?.value ?? "0") || 0;
      const yDeg = parseFloat(rotYInput?.value ?? "0") || 0;
      const zDeg = parseFloat(rotZInput?.value ?? "0") || 0;
      applyRotationToTargetNames(xDeg, yDeg, zDeg);
    }

    function resetRotationForTargets() {
      if (rotXInput) rotXInput.value = 0;
      if (rotYInput) rotYInput.value = 0;
      if (rotZInput) rotZInput.value = 0;
      applyRotationFromInputs();
    }

    function init() {
      const el = document.getElementById('viewer');
      renderer = new THREE.WebGLRenderer({ antialias:true });
      renderer.setPixelRatio(devicePixelRatio);
      renderer.setSize(el.clientWidth, el.clientHeight);
      el.appendChild(renderer.domElement);

      scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0b0f14);

      // -------- 2D ORTHOGRAPHIC CAMERA (top-down) --------
      const aspect = el.clientWidth / el.clientHeight;
      const frustum = 1; // temporary; fitView will adjust
      camera = new THREE.OrthographicCamera(
        -frustum * aspect, frustum * aspect, frustum, -frustum, 1e-3, 1e9
      );
      camera.position.set(0, 0, 10); // look from +Z
      camera.up.set(0, 1, 0);
      camera.lookAt(0, 0, 0);

      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableRotate = false;          // lock rotation
      controls.enableDamping = false;         // crisp 2D feel
      controls.screenSpacePanning = true;     // pan in screen space (XY)
      controls.zoomSpeed = 1.0;
      controls.panSpeed = 1.0;

      // Grid in XY plane (z=0)
      grid = new THREE.GridHelper(10, 20, 0x244059, 0x1b2a3a);
      grid.rotation.x = Math.PI / 2; // rotate so it's in XY
      grid.visible = false;
      scene.add(grid);

      grp_all = new THREE.Group();
      grp_blocks = new THREE.Group();
      scene.add(grp_all, grp_blocks);

      grp_blocks.visible = false;

      window.addEventListener('resize', onResize);
      animate();

      if (DATA && DATA.ok) {
        document.getElementById('fitBtn').disabled = false;
        document.getElementById('gridBtn').disabled = false;

        clearGroup(grp_all);
        clearGroup(grp_blocks);
        sourceEntries.length = 0;

        // Build: draw base model (non-rotatable), then blocks (rotatable)
        let sourcesList = Array.isArray(DATA.sources) ? DATA.sources.slice() : [];

        // Render the base model geometry (non-rotatable)
        const base = sourcesList.find(s => !s.is_block);
        if (base && base.data) {
          const attach = (subset, parentGroup) => {
            if (!subset) return;
            const g = new THREE.Group();
            build(subset, g);
            parentGroup.add(g);
          };
          attach(base.data.all, grp_all);
        }

        // Add blocks as rotation sources
        sourcesList.forEach((src, idx) => addSourceEntry(src, idx));

        // Enable "Blocks only" UI if there are any block sources
        document.getElementById('blocksOnly').disabled = !sourceEntries.some(e => e.is_block);

        // Enable the rotation UI only if we actually have any of the target blocks present
        const hasAnyTarget = sourceEntries.some(e => e.is_block && TARGET_NAMES.has(e.name));
        setRotationControlsEnabled(hasAnyTarget);

        // Download is always available now (client-side export)
        if (downloadBtn) downloadBtn.disabled = false;

        fitView(DATA.bbox);
        updateStats(DATA);
      }

      document.getElementById('fitBtn').onclick = () => fitView(DATA.bbox);
      document.getElementById('gridBtn').onclick = () => { grid.visible = !grid.visible; };
      document.getElementById('blocksOnly').onchange = applyVisibility;
      if (downloadBtn) downloadBtn.onclick = downloadDXF;
    }

    function onResize(){
      const el = document.getElementById('viewer');
      renderer.setSize(el.clientWidth, el.clientHeight);
      fitView(DATA?.bbox);
    }

    function applyVisibility(){
      const bOnly = document.getElementById('blocksOnly').checked;
      grp_all.visible = !bOnly;
      grp_blocks.visible =  bOnly;
    }

    function addLines(parent, arr){
      if (!arr || !arr.length) return;
      const pos = new Float32Array(arr.length * 3);
      for (let i=0;i<arr.length;i++){
        const p = arr[i];
        pos[i*3+0]=p[0]; pos[i*3+1]=p[1]; pos[i*3+2]=p[2];
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      parent.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color:0x7fb1ff })));
    }

    function addTris(parent, arr){
      if (!arr || !arr.length) return;
      const pos = new Float32Array(arr.length * 3);
      for (let i=0;i<arr.length;i++){
        const p = arr[i];
        pos[i*3+0]=p[0]; pos[i*3+1]=p[1]; pos[i*3+2]=p[2];
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(
        g,
        new THREE.MeshStandardMaterial({ color:0x6ee7b7, roughness:0.9, metalness:0.0, opacity:0.25, transparent:true })
      );
      parent.add(mesh);
      const w = new THREE.WireframeGeometry(g);
      mesh.add(new THREE.LineSegments(w, new THREE.LineBasicMaterial({ color:0x2dd4bf, opacity:0.25, transparent:true })));
    }

    function addBoxes(parent, boxes){
      if (!boxes || !boxes.length) return;
      const mat = new THREE.LineBasicMaterial({ color:0xffb86b });
      for (const b of boxes){
        const [x0,y0,z0,x1,y1,z1] = b;
        const pts = [
          [x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z0],
          [x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],[x0,y0,z1],
          [x1,y0,z0],[x1,y0,z1],[x1,y1,z0],[x1,y1,z1],[x0,y1,z0],[x0,y1,z1]
        ];
        const pos = new Float32Array(pts.length*3);
        let k=0;
        for(const p of pts){ pos[k++]=p[0]; pos[k++]=p[1]; pos[k++]=p[2]; }
        const gg = new THREE.BufferGeometry();
        gg.setAttribute('position', new THREE.BufferAttribute(pos,3));
        parent.add(new THREE.LineSegments(gg, mat));
      }
    }

    function build(ds, parentGroup){
      if (!ds) return;
      const gLines = new THREE.Group(), gTris = new THREE.Group(), gBoxes = new THREE.Group();
      addLines(gLines, ds.lines);
      addTris(gTris, ds.triangles);
      addBoxes(gBoxes, ds.solid_boxes);
      parentGroup.add(gLines, gTris, gBoxes);
    }

    // Orthographic zoom-to-fit of bbox in XY, keeping top-down orientation
    function fitView(b){
      if (!b) return;
      const el = document.getElementById('viewer');
      const viewW = el.clientWidth || 1;
      const viewH = el.clientHeight || 1;
      const aspect = viewW / viewH;

      const [x0,y0,z0,x1,y1,z1] = b;
      const cx = (x0+x1)/2, cy=(y0+y1)/2, cz=(z0+z1)/2;
      let sx = Math.max(1e-6, (x1-x0));
      let sy = Math.max(1e-6, (y1-y0));

      // padding so geometry isn't tight to edges
      const pad = 1.10;
      sx *= pad; sy *= pad;

      let halfW, halfH;
      if (aspect >= 1) {
        halfW = (sx / 2);
        halfH = halfW / aspect;
        if (halfH < (sy / 2)) {
          halfH = (sy / 2);
          halfW = halfH * aspect;
        }
      } else {
        halfH = (sy / 2);
        halfW = halfH * aspect;
        if (halfW < (sx / 2)) {
          halfW = (sx / 2);
          halfH = halfW / aspect;
        }
      }

      camera.left   = -halfW;
      camera.right  =  halfW;
      camera.top    =  halfH;
      camera.bottom = -halfH;

      const depth = Math.max(1, (z1 - z0) || 1);
      camera.near = 0.001;
      camera.far  = depth * 1000;

      const radius = Math.max(sx, sy) || 1;
      camera.position.set(cx, cy, cz + radius * 10);
      camera.lookAt(cx, cy, cz);
      camera.updateProjectionMatrix();

      controls.target.set(cx, cy, cz);
      controls.update();
    }

    function updateStats(m){
      const units = m.units || "unitless";
      const sx = (m.bbox[3]-m.bbox[0]).toFixed(3);
      const sy = (m.bbox[4]-m.bbox[1]).toFixed(3);
      const sz = (m.bbox[5]-m.bbox[2]).toFixed(3);
      const info = [];
      if (m.detect?.solids)   info.push(`3DSOLID:${m.detect.solids}`);
      if (m.detect?.surfaces) info.push(`SURFACE:${m.detect.surfaces}`);
      if (m.detect?.blocks)   info.push(`Blocks:${m.detect.blocks}`);
      const fileInfo = m.sources && m.sources.length ? ` • Sources: ${m.sources.length}` : '';
      document.getElementById('stats').textContent =
        `Entities: lines=${m.counts.lines}, faces=${m.counts.faces} • Size: ${sx}×${sy}×${sz} ${units}` +
        fileInfo + (info.length? " • " + info.join(" • ") : "");
    }

    function animate(){ requestAnimationFrame(animate); controls.update(); renderer.render(scene,camera); }

    // ---------- DXF EXPORT (client-side, pure 2D) ----------
    function worldPosOf(obj, arrayLike, index){
      // read 3D position from a BufferAttribute (vec3) and transform by object's world matrix
      const x = arrayLike[index], y = arrayLike[index+1], z = arrayLike[index+2];
      const v = new THREE.Vector3(x, y, z);
      v.applyMatrix4(obj.matrixWorld);
      return v;
    }

    function collectVisibleLineSegments(rootGroups){
      // traverse provided root groups; gather all LineSegments vertices (pairs)
      const lines = []; // each entry: [x1,y1,x2,y2]
      const visitor = (obj) => {
        if (!obj.visible) return;
        if (obj.type === 'LineSegments' && obj.geometry?.attributes?.position) {
          const pos = obj.geometry.attributes.position.array;
          for (let i = 0; i + 5 < pos.length; i += 6) {
            const a = worldPosOf(obj, pos, i);
            const b = worldPosOf(obj, pos, i+3);
            // project to XY -> Z=0 for 2D
            lines.push([a.x, a.y, b.x, b.y]);
          }
        }
        for (const c of obj.children) visitor(c);
      };
      for (const g of rootGroups) visitor(g);
      return lines;
    }

    function dxfHeader(unitsName){
      // Minimal DXF R12 header with optional $INSUNITS mapping
      const unitsMap = { unitless:0, in:1, ft:2, mi:3, mm:4, cm:5, m:6 };
      const code = unitsMap[unitsName || 'unitless'] ?? 0;
      return [
        "0","SECTION",
        "2","HEADER",
        "9","$INSUNITS",
        "70", String(code),
        "0","ENDSEC",
        "0","SECTION",
        "2","ENTITIES"
      ].join("\n");
    }

    function dxfFooter(){
      return ["0","ENDSEC","0","EOF"].join("\n");
    }

    function makeDXFfromLines(lines2d, layerName="0"){
      const out = [ dxfHeader(DATA.units) ];
      const fmt = (n) => {
        // keep enough precision but avoid giant strings
        if (!Number.isFinite(n)) return "0";
        // Trim -0
        const s = n.toFixed(6);
        return (Math.abs(parseFloat(s)) < 1e-9) ? "0" : s;
      };
      for (const [x1,y1,x2,y2] of lines2d){
        out.push(
          "0","LINE",
          "8", layerName,
          "10", fmt(x1),
          "20", fmt(y1),
          "30", "0",
          "11", fmt(x2),
          "21", fmt(y2),
          "31", "0"
        );
      }
      out.push(dxfFooter());
      return out.join("\n");
    }

    function downloadDXF(){
      // export exactly what is currently visible (respect Blocks only toggle)
      const bOnly = document.getElementById('blocksOnly').checked;
      const roots = bOnly ? [grp_blocks] : [grp_all];

      // Ensure world matrices are up to date
      scene.updateMatrixWorld(true);

      const lines2d = collectVisibleLineSegments(roots);
      const dxfText = makeDXFfromLines(lines2d, bOnly ? "BLOCKS" : "MODEL");

      const blob = new Blob([dxfText], { type: "application/dxf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = (DATA.filename ? DATA.filename.replace(/\.[^.]+$/,"") : "model") + "_2d.dxf";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
    // -----------------------------------------------

    function base64ToBlob(base64, mimeType){
      const binary = atob(base64);
      const len = binary.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
      return new Blob([bytes], { type: mimeType });
    }

    init();
  </script>
</body>
</html>
"""

# ---------- geometry helpers (with OCS->WCS) ----------
EPSZ = 1e-9  # tolerance for z-span

def to_wcs_line(e):
    """Return start,end points in WCS for a LINE."""
    ocs = e.ocs()
    p1 = Vec3(ocs.to_wcs(e.dxf.start))
    p2 = Vec3(ocs.to_wcs(e.dxf.end))
    return p1, p2

def to_wcs_lwpoly_points(e):
    """Return list[Vec3] for LWPOLYLINE vertices in WCS."""
    ocs = e.ocs()
    elev = float(getattr(e.dxf, "elevation", 0.0) or 0.0)
    pts = [Vec3(ocs.to_wcs((x, y, elev))) for x, y, *_ in e.get_points()]
    return pts, bool(e.closed)

def to_wcs_polyline_points(e):
    """Return list[Vec3] for POLYLINE vertices in WCS (2D polyline uses OCS; 3D is already WCS)."""
    if getattr(e, "is_2d_polyline", False):
        ocs = e.ocs()
        elev = float(getattr(e.dxf, "elevation", 0.0) or 0.0)
        pts = [Vec3(ocs.to_wcs((v.dxf.location.x, v.dxf.location.y, elev))) for v in e.vertices]
    else:
        pts = [Vec3(v.dxf.location.x, v.dxf.location.y, v.dxf.location.z) for v in e.vertices]
    return pts, bool(getattr(e, "closed", False))

def tessellate_circle_arc_wcs(center, radius, a0, a1, ocs, steps=96):
    """Tessellate in OCS plane, then map to WCS."""
    if a1 < a0:
        a1 += 360.0
    a0r, a1r = math.radians(a0), math.radians(a1)
    angs = [a0r + (a1r-a0r)*i/(steps-1) for i in range(steps)]
    # local OCS basis: x,y on entity plane
    n = Vec3(ocs.extrusion)
    if n.magnitude < EPSZ:
        n = Vec3(0,0,1)
    n = n.normalize()
    up = Vec3(0,0,1) if abs(n.z) < 0.999 else Vec3(1,0,0)
    u = n.cross(up).normalize()
    v = n.cross(u).normalize()
    pts = []
    c_ocs = Vec3(center.x, center.y, center.z if hasattr(center, "z") else 0.0)
    for a in angs:
        p_ocs = c_ocs + radius*math.cos(a)*u + radius*math.sin(a)*v
        pts.append(Vec3(ocs.to_wcs((p_ocs.x, p_ocs.y, p_ocs.z))))
    return pts

def zspan(a: Vec3, b: Vec3):
    return abs(a.z - b.z)

def thickness_offset(entity, ocs=None):
    """Return the extrusion vector in WCS if entity has THICKNESS, else None."""
    t = float(getattr(entity.dxf, "thickness", 0.0) or 0.0)
    if abs(t) < EPSZ:
        return None
    if ocs is not None:
        base = Vec3(ocs.to_wcs((0.0, 0.0, 0.0)))
        top = Vec3(ocs.to_wcs((0.0, 0.0, t)))
        return top - base
    extrusion = Vec3(getattr(entity.dxf, "extrusion", (0, 0, 1)))
    if extrusion.magnitude == 0:
        extrusion = Vec3(0, 0, 1)
    return extrusion.normalize() * t

class CaptureBackend(Backend):
    """Collect geometry from ezdxf's drawing frontend."""
    def __init__(self):
        super().__init__()
        self.lines: list[tuple[float,float,float]] = []
        self.triangles: list[tuple[float,float,float]] = []

    def set_background(self, color): pass
    def draw_point(self, pos, properties): pass
    def draw_line(self, start, end, properties):
        s = Vec3(start); e = Vec3(end)
        self.lines.extend([(s.x, s.y, s.z), (e.x, e.y, e.z)])
    def draw_path(self, path, properties):
        pts = list(path.flattening(1e-3))
        if len(pts) < 2: return
        for i in range(len(pts) - 1):
          self.draw_line(pts[i], pts[i+1], properties)
    def draw_filled_polygon(self, points, properties):
        if len(points) < 3: return
        base = Vec3(points[0])
        for i in range(1, len(points) - 1):
          b = Vec3(points[i]); c = Vec3(points[i + 1])
          self.triangles.extend([
              (base.x, base.y, base.z),
              (b.x, b.y, b.z),
              (c.x, c.y, c.z),
          ])
    def draw_text(self, *args, **kwargs): pass
    def draw_image(self, *args, **kwargs): pass
    def clear(self):
        self.lines.clear()
        self.triangles.clear()

def render_entity_geometry(doc, entity):
    """Return (lines, triangles) for complex entities using ezdxf renderer."""
    backend = CaptureBackend()
    try:
        ctx = RenderContext(doc)
        ctx.set_current_layout(doc.modelspace())
        Frontend(ctx, backend).draw_entity(entity, Properties())
    except Exception:
        return [], []
    return backend.lines, backend.triangles

def extrude_loop(points, closed, offset, from_block, push_line_fn):
    if not points or offset is None:
        return
    pts_top = [p + offset for p in points]
    for i in range(len(points) - 1):
        push_line_fn(pts_top[i], pts_top[i+1], from_block=from_block)
    if closed and len(points) > 1:
        push_line_fn(pts_top[-1], pts_top[0], from_block=from_block)
    for base, top in zip(points, pts_top):
        push_line_fn(base, top, from_block=from_block)

# ---------- dataset helpers for per-source geometry ----------
def new_container():
    def _bucket():
        return {"lines": [], "triangles": [], "solid_boxes": []}
    return {
        "bbox": None,
        "all": _bucket(),
        "only_blocks": _bucket(),
        "only3d_all": _bucket(),
        "only3d_blocks": _bucket(),
    }

def container_bump(container, point):
    if container is None:
        return
    bbox = container["bbox"]
    if bbox is None:
        container["bbox"] = [point[0], point[1], point[2], point[0], point[1], point[2]]
        return
    bbox[0] = min(bbox[0], point[0])
    bbox[1] = min(bbox[1], point[1])
    bbox[2] = min(bbox[2], point[2])
    bbox[3] = max(bbox[3], point[0])
    bbox[4] = max(bbox[4], point[1])
    bbox[5] = max(bbox[5], point[2])

def record_line(container, from_block, pa, pb, include_3d):
    if container is None:
        return
    container["all"]["lines"].extend([pa, pb])
    if include_3d:
        container["only3d_all"]["lines"].extend([pa, pb])
    if from_block:
        container["only_blocks"]["lines"].extend([pa, pb])
        if include_3d:
            container["only3d_blocks"]["lines"].extend([pa, pb])
    container_bump(container, pa)
    container_bump(container, pb)

def record_tri(container, from_block, pa, pb, pc):
    if container is None:
        return
    tri = [pa, pb, pc]
    container["all"]["triangles"].extend(tri)
    container["only3d_all"]["triangles"].extend(tri)
    if from_block:
        container["only_blocks"]["triangles"].extend(tri)
        container["only3d_blocks"]["triangles"].extend(tri)
    container_bump(container, pa)
    container_bump(container, pb)
    container_bump(container, pc)

def record_box(container, from_block, box):
    if container is None:
        return
    container["all"]["solid_boxes"].append(box)
    container["only3d_all"]["solid_boxes"].append(box)
    if from_block:
        container["only_blocks"]["solid_boxes"].append(box)
        container["only3d_blocks"]["solid_boxes"].append(box)
    container_bump(container, (box[0], box[1], box[2]))
    container_bump(container, (box[3], box[4], box[5]))

# ---------- aggregation helpers ----------
def combine_models(models):
    combined = {
        "ok": False,
        "bbox": None,
        "units": None,
        "counts": {"lines": 0, "faces": 0},
        "detect": {"solids": 0, "surfaces": 0, "blocks": 0},
        "all": {"lines": [], "triangles": [], "solid_boxes": []},
        "only_blocks": {"lines": [], "triangles": [], "solid_boxes": []},
        "only3d_all": {"lines": [], "triangles": [], "solid_boxes": []},
        "only3d_blocks": {"lines": [], "triangles": [], "solid_boxes": []},
        "dxf_base64": "",
        "filename": "",
        "sources": [],  # base model + each block entry as separate sources
    }
    for entry in models:
        data = entry.get("data", {})
        name = entry.get("name") or "model"

        # Base model as a source but marked non-block (rotation UI will ignore it)
        combined["sources"].append({
            "name": name,
            "is_block": False,   # base
            "bbox": data.get("bbox"),
            "data": {
                "all": data.get("all", {}),
                "only_blocks": {"lines": [], "triangles": [], "solid_boxes": []},
                "only3d_all": data.get("only3d_all", {}),
                "only3d_blocks": {"lines": [], "triangles": [], "solid_boxes": []},
                "bbox": data.get("bbox"),
            }
        })

        # Expose block entries (each one is independent) and mark them as blocks
        for sub in data.get("entries", []) or []:
            sub = dict(sub)  # copy
            sub["is_block"] = True
            combined["sources"].append(sub)

        combined["ok"] = combined["ok"] or data.get("ok", False)

        counts = data.get("counts", {})
        combined["counts"]["lines"] += counts.get("lines", 0)
        combined["counts"]["faces"] += counts.get("faces", 0)

        detect = data.get("detect", {})
        combined["detect"]["solids"] += detect.get("solids", 0)
        combined["detect"]["surfaces"] += detect.get("surfaces", 0)
        combined["detect"]["blocks"] += detect.get("blocks", 0)

        bbox = data.get("bbox")
        if bbox:
            if combined["bbox"] is None:
                combined["bbox"] = list(bbox)
            else:
                combined["bbox"][0] = min(combined["bbox"][0], bbox[0])
                combined["bbox"][1] = min(combined["bbox"][1], bbox[1])
                combined["bbox"][2] = min(combined["bbox"][2], bbox[2])
                combined["bbox"][3] = max(combined["bbox"][3], bbox[3])
                combined["bbox"][4] = max(combined["bbox"][4], bbox[4])
                combined["bbox"][5] = max(combined["bbox"][5], bbox[5])

        units = data.get("units")
        if units:
            if combined["units"] is None:
                combined["units"] = units
            elif combined["units"] != units:
                combined["units"] = "mixed"

    if combined["bbox"] is None:
        combined["bbox"] = [0, 0, 0, 1, 1, 1]
    if combined["units"] is None:
        combined["units"] = "unitless"
    return combined

# ---------- parser building 4 datasets ----------
def parse_dxf(doc):
    """
    Produces:
      - Base model geometry (NO block geometry inside).
      - 'entries' list: one source per expanded block (INSERT).
      Now includes SPLINE + ELLIPSE via tessellation.
    """
    bbox = None
    counts = {"lines":0, "faces":0}
    detect = {"solids":0, "surfaces":0, "blocks":0}

    # Base (non-block) geometry only
    base_all      = {"lines":[], "triangles":[], "solid_boxes":[]}
    base_only3d   = {"lines":[], "triangles":[], "solid_boxes":[]}

    def bump_bbox(p):
        nonlocal bbox
        if bbox is None:
            bbox = [p[0], p[1], p[2], p[0], p[1], p[2]]
        else:
            bbox[0] = min(bbox[0], p[0]); bbox[1] = min(bbox[1], p[1]); bbox[2] = min(bbox[2], p[2])
            bbox[3] = max(bbox[3], p[0]); bbox[4] = max(bbox[4], p[1]); bbox[5] = max(bbox[5], p[2])

    # record_global=True means write into base_* datasets (used for non-block entities)
    def push_line(a:Vec3, b:Vec3, *, record_global: bool, collector=None, from_block=False):
        nonlocal counts
        a, b = Vec3(a), Vec3(b)
        pa, pb = (a.x,a.y,a.z), (b.x,b.y,b.z)
        if record_global:
            base_all["lines"].extend([pa,pb])
        bump_bbox(pa); bump_bbox(pb)
        counts["lines"] += 1
        include_3d = zspan(a,b) > EPSZ
        if record_global and include_3d:
            base_only3d["lines"].extend([pa,pb])
        # Always record into the provided container (block) when present
        if collector is not None:
            record_line(collector, from_block, pa, pb, include_3d)

    def push_tri(a:Vec3, b:Vec3, c:Vec3, *, record_global: bool, collector=None, from_block=False):
        nonlocal counts
        a, b, c = Vec3(a), Vec3(b), Vec3(c)
        pa, pb, pc = (a.x,a.y,a.z), (b.x,b.y,b.z), (c.x,c.y,c.z)
        if record_global:
            base_all["triangles"].extend([pa,pb,pc])
            base_only3d["triangles"].extend([pa,pb,pc])
        bump_bbox(pa); bump_bbox(pb); bump_bbox(pc)
        counts["faces"] += 1
        if collector is not None:
            record_tri(collector, from_block, pa, pb, pc)

    def push_box(box, *, record_global: bool, collector=None, from_block=False):
        if record_global:
            base_all.setdefault("solid_boxes", []).append(box)
            base_only3d.setdefault("solid_boxes", []).append(box)
        bump_bbox((box[0],box[1],box[2])); bump_bbox((box[3],box[4],box[5]))
        if collector is not None:
            record_box(collector, from_block, box)

    block_entries = []  # [{"name": block_name, "container": new_container()}, ...]

    def handle_entity(e, *, inside_block: bool, collector=None):
        et = e.dxftype()
        # If we're inside a block, we do NOT write into base_* datasets
        to_global = not inside_block

        if et == "LINE":
            a, b = to_wcs_line(e)
            push_line(a, b, record_global=to_global, collector=collector, from_block=inside_block)
            offset = thickness_offset(e, e.ocs())
            if offset:
                push_line(a + offset, b + offset, record_global=to_global, collector=collector, from_block=inside_block)
                push_line(a, a + offset,           record_global=to_global, collector=collector, from_block=inside_block)
                push_line(b, b + offset,           record_global=to_global, collector=collector, from_block=inside_block)

        elif et == "LWPOLYLINE":
            pts, closed = to_wcs_lwpoly_points(e)
            for i in range(len(pts)-1):
                push_line(pts[i], pts[i+1], record_global=to_global, collector=collector, from_block=inside_block)
            if closed and len(pts) > 2:
                push_line(pts[-1], pts[0], record_global=to_global, collector=collector, from_block=inside_block)
            offset = thickness_offset(e, e.ocs())
            if offset:
                extrude_loop(pts, closed, offset, inside_block, lambda p1, p2, fb: push_line(p1, p2, record_global=to_global, collector=collector, from_block=fb))

        elif et == "POLYLINE":
            pts, closed = to_wcs_polyline_points(e)
            for i in range(len(pts)-1):
                push_line(pts[i], pts[i+1], record_global=to_global, collector=collector, from_block=inside_block)
            if closed and len(pts) > 2:
                push_line(pts[-1], pts[0], record_global=to_global, collector=collector, from_block=inside_block)
            ocs = e.ocs() if getattr(e, "is_2d_polyline", False) else None
            offset = thickness_offset(e, ocs)
            if offset:
                extrude_loop(pts, closed, offset, inside_block, lambda p1, p2, fb: push_line(p1, p2, record_global=to_global, collector=collector, from_block=fb))

        elif et == "ARC":
            ocs = e.ocs()
            c = e.dxf.center
            r = float(e.dxf.radius)
            pts = tessellate_circle_arc_wcs(c, r, float(e.dxf.start_angle), float(e.dxf.end_angle), ocs, 96)
            for i in range(len(pts)-1):
                push_line(pts[i], pts[i+1], record_global=to_global, collector=collector, from_block=inside_block)
            offset = thickness_offset(e, ocs)
            if offset:
                extrude_loop(pts, False, offset, inside_block, lambda p1, p2, fb: push_line(p1, p2, record_global=to_global, collector=collector, from_block=fb))

        elif et == "CIRCLE":
            ocs = e.ocs()
            c = e.dxf.center
            r = float(e.dxf.radius)
            pts = tessellate_circle_arc_wcs(c, r, 0.0, 360.0, ocs, 128)
            for i in range(len(pts)-1):
                push_line(pts[i], pts[i+1], record_global=to_global, collector=collector, from_block=inside_block)
            push_line(pts[-1], pts[0], record_global=to_global, collector=collector, from_block=inside_block)
            offset = thickness_offset(e, ocs)
            if offset:
                extrude_loop(pts, True, offset, inside_block, lambda p1, p2, fb: push_line(p1, p2, record_global=to_global, collector=collector, from_block=fb))

        # ---------- NEW: SPLINE SUPPORT ----------
        elif et == "SPLINE":
            try:
                tool = e.construction_tool()
                pts = [Vec3(p) for p in tool.approximate(200)]
                if len(pts) >= 2:
                    for i in range(len(pts) - 1):
                        push_line(pts[i], pts[i+1],
                                  record_global=to_global,
                                  collector=collector,
                                  from_block=inside_block)
                    # thickness extrusion (if any)
                    offset = thickness_offset(e, None)
                    if offset:
                        extrude_loop(pts, False, offset, inside_block,
                                     lambda p1, p2, fb: push_line(
                                         p1, p2,
                                         record_global=to_global,
                                         collector=collector,
                                         from_block=fb
                                     ))
            except Exception:
                pass

        # ---------- NEW: ELLIPSE SUPPORT ----------
        elif et == "ELLIPSE":
            try:
                tool = e.construction_tool()
                pts = [Vec3(p) for p in tool.approximate(180)]
                if len(pts) >= 2:
                    for i in range(len(pts) - 1):
                        push_line(pts[i], pts[i+1],
                                  record_global=to_global,
                                  collector=collector,
                                  from_block=inside_block)
                    offset = thickness_offset(e, None)
                    if offset:
                        extrude_loop(pts, False, offset, inside_block,
                                     lambda p1, p2, fb: push_line(
                                         p1, p2,
                                         record_global=to_global,
                                         collector=collector,
                                         from_block=fb
                                     ))
            except Exception:
                pass

        elif et == "3DFACE":
            v0,v1,v2,v3 = map(Vec3, (e.dxf.vtx0, e.dxf.vtx1, e.dxf.vtx2, e.dxf.vtx3))
            push_tri(v0,v1,v2, record_global=to_global, collector=collector, from_block=inside_block)
            if (v3 - v2).magnitude > 1e-12 and (v3 - v0).magnitude > 1e-12:
                push_tri(v0,v2,v3, record_global=to_global, collector=collector, from_block=inside_block)

        elif et in ("MESH", "POLYFACE"):
            try:
                for tri in e.faces():
                    a,b,c = (Vec3(*tri[0]), Vec3(*tri[1]), Vec3(*tri[2]))
                    push_tri(a,b,c, record_global=to_global, collector=collector, from_block=inside_block)
            except Exception:
                try:
                    verts = [Vec3(v.dxf.location.x, v.dxf.location.y, v.dxf.location.z) for v in e.vertices]
                    for i in range(len(verts)-1):
                        push_line(verts[i], verts[i+1], record_global=to_global, collector=collector, from_block=inside_block)
                except Exception:
                    pass

        elif et == "INSERT":
            try:
                detect["blocks"] += 1
                # Build a separate container for this block; do not write into the base datasets.
                block_name = getattr(e.dxf, "name", "BLOCK")
                container = new_container()
                block_entries.append({"name": block_name, "container": container})
                for ve in e.virtual_entities():
                    handle_entity(ve, inside_block=True, collector=container)
            except Exception:
                pass

        elif et in ("3DSOLID", "SURFACE", "BODY", "REGION"):
            lines, tris = render_entity_geometry(doc, e)
            if lines or tris:
                for i in range(0, len(lines), 2):
                    pa = Vec3(*lines[i]); pb = Vec3(*lines[i+1])
                    push_line(pa, pb, record_global=to_global, collector=collector, from_block=inside_block)
                for i in range(0, len(tris), 3):
                    a = Vec3(*tris[i]); b = Vec3(*tris[i+1]); c = Vec3(*tris[i+2])
                    push_tri(a, b, c, record_global=to_global, collector=collector, from_block=inside_block)
                if et == "3DSOLID": detect["solids"] += 1
                if et == "SURFACE": detect["surfaces"] += 1
            else:
                try:
                    bb = e.bbox()
                    if bb:
                        (x0,y0,z0),(x1,y1,z1) = bb
                        push_box([x0,y0,z0,x1,y1,z1], record_global=to_global, collector=collector, from_block=inside_block)
                    if et == "3DSOLID": detect["solids"] += 1
                    if et == "SURFACE": detect["surfaces"] += 1
                except Exception:
                    pass

        # ignore TEXT/MTEXT/HATCH for 2D wireframe

    # Parse modelspace
    for e in doc.modelspace():
        handle_entity(e, inside_block=False, collector=None)

    # Fallback: paperspace if nothing found
    if not any((base_all["lines"], base_all["triangles"], base_all["solid_boxes"])):
        try:
            for e in doc.paper_space:
                handle_entity(e, inside_block=False, collector=None)
        except Exception:
            pass

    if not (bbox and (bbox[3]-bbox[0] or bbox[4]-bbox[1] or bbox[5]-bbox[2])):
        bbox = [0,0,0, 1,1,1]

    units_map = {0:"unitless",1:"in",2:"ft",3:"mi",4:"mm",5:"cm",6:"m"}
    units = units_map.get(int(doc.header.get("$INSUNITS", 0)), "unitless")

    # Build per-block 'entries' so UI can target block names like 001,002,003
    entries = []
    for item in block_entries:
        container = item.get("container")
        if not container:
            continue
        geom = container["all"]
        if not (geom["lines"] or geom["triangles"] or container["only3d_all"]["lines"] or container["only3d_all"]["triangles"]):
            continue
        entries.append({
            "name": item.get("name") or "BLOCK",
            "is_block": True,
            "bbox": container["bbox"],
            "data": {
                "all": container["all"],
                "only_blocks": container["only_blocks"],
                "only3d_all": container["only3d_all"],
                "only3d_blocks": container["only3d_blocks"],
                "bbox": container["bbox"],
            }
        })

    # Return base model without block geometry; blocks are only in 'entries'
    return {
        "ok": True,
        "bbox": bbox,
        "units": units,
        "counts": counts,
        "detect": detect,
        "all": base_all,
        "only_blocks": {"lines": [], "triangles": [], "solid_boxes": []},
        "only3d_all": base_only3d,
        "only3d_blocks": {"lines": [], "triangles": [], "solid_boxes": []},
        "dxf_base64": "",
        "filename": "",
        "entries": entries,
    }

# ---------------- routes ----------------
@app.get("/")
def index():
    empty = {
        "ok": False,
        "bbox":[0,0,0,1,1,1],
        "units":"unitless",
        "counts":{"lines":0,"faces":0},
        "detect":{"solids":0,"surfaces":0,"blocks":0},
        "all":{"lines":[],"triangles":[],"solid_boxes":[]},
        "only_blocks":{"lines":[],"triangles":[],"solid_boxes":[]},
        "only3d_all":{"lines":[],"triangles":[],"solid_boxes":[]},
        "only3d_blocks":{"lines":[],"triangles":[],"solid_boxes":[]},
        "dxf_base64":"",
        "filename":"",
        "sources":[]
    }
    return render_template_string(HTML, model_json=json.dumps(empty))

@app.post("/upload")
def upload():
    files = [f for f in request.files.getlist("file") if f and f.filename]
    if not files:
        return "No file", 400

    parsed = []
    raw_files = []
    tmp_paths = []
    try:
        for storage in files:
            data = storage.read()
            if not data:
                continue
            filename = os.path.basename(storage.filename) or "model.dxf"
            raw_files.append((filename, data))
            with tempfile.NamedTemporaryFile(delete=False, suffix=".dxf") as tmp:
                tmp.write(data)
                tmp_path = tmp.name
                tmp_paths.append(tmp_path)
            try:
                doc = ezdxf.readfile(tmp_path)
            except ezdxf.DXFError:
                from ezdxf.recover import readfile as recover_readfile
                doc, _ = recover_readfile(tmp_path)

            model = parse_dxf(doc)
            parsed.append({"name": filename, "data": model})
    except Exception as e:
        return f"<pre>Error reading DXF: {e}</pre>", 500
    finally:
        for tmp_path in tmp_paths:
            if tmp_path and os.path.exists(tmp_path):
                try: os.remove(tmp_path)
                except OSError: pass

    if not parsed:
        return "No valid DXF content", 400

    combined = combine_models(parsed)

    # We still set a filename for the client-side exporter to reuse
    if len(raw_files) == 1:
        combined["filename"] = raw_files[0][0]
    else:
        combined["filename"] = "merged.dxf"

    return render_template_string(HTML, model_json=json.dumps(combined))

if __name__ == "__main__":
    print("DXF 2D viewer running at http://127.0.0.1:5000")
    app.run(debug=True, port=5000)
