# AeroView - High-Performance 2D/3D CAD & Animation Viewer

[![CI & Deployment](https://github.com/MelvinjoseC/2d-drawing-viewer-with-rotation/actions/workflows/ci.yml/badge.svg)](https://github.com/MelvinjoseC/2d-drawing-viewer-with-rotation/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-teal.svg)](https://opensource.org/licenses/MIT)
[![Three.js](https://img.shields.io/badge/Three.js-r160-black.svg?logo=three.js)](https://threejs.org/)
[![WebAssembly](https://img.shields.io/badge/WebAssembly-Enabled-purple.svg?logo=webassembly)](https://webassembly.org/)

**AeroView** is a client-side, zero-dependency, serverless 2D/3D CAD engineering visualizer and animation inspection engine. Built with **Three.js** and WebAssembly-powered boundary-representation (B-Rep) kernels (OpenCascade.js & dxf-parser), AeroView executes 100% locally in your browser with enterprise-grade privacy, zero server lag, and instant rendering.

---

## 🏗️ System Architecture

```mermaid
graph TD
    subgraph Client Browser [Client-Side Browser Environment]
        UI[Glassmorphic UI Toolbar & Sidebar] --> Engine[CADViewer Core Engine]
        
        subgraph Ingestion [Parsers & Loaders]
            DXF[dxf-parser 2D Vectors] --> Engine
            OCCT[OpenCascade.js WASM B-Rep] --> Engine
            ThreeLoaders[glTF / STL / OBJ / PLY / FBX / DAE / 3DS] --> Engine
            Procedural[Built-in Procedural CAD Catalog] --> Engine
        end

        subgraph Analysis [Inspection & Analysis Suite]
            Engine --> Rotation[2D Screen Rotation & Slerp Orientations]
            Engine --> Gizmo[Synchronized 3D ViewCube Gizmo]
            Engine --> Shading[Multi-Mode Render Styles PBR / X-Ray / Edges / Clay]
            Engine --> Explode[Assembly Explode with Radial Dispersion]
            Engine --> Measure[Precision 3D Ruler, Angle & Bounding Box]
            Engine --> Section[Section Plane Dynamic Slicing]
            Engine --> Annotations[Spatial 3D Issue Pinning & JSON Export]
            Engine --> Telemetry[Real-Time WebGL Performance HUD]
        end
    end
```

---

## ✨ Core Engineering Features

### 🔄 2D Drawing Rotation & Slerp Camera Orientations
- **Continuous 2D Screen Rotation:** Instant 90° CCW / CW view rotations for architectural floor plans and 2D vector drawings.
- **Parametric View Orientations:** Top, Bottom, Front, Back, Left, Right, and Isometric transitions with smooth cubic-bezier camera slerp interpolation.

### 🎲 Interactive 3D ViewCube & Compass Gizmo
- Dual-canvas orientation cube tracking main viewport rotation matrices in real time.
- Clickable interactive faces with hover feedback and compass ring (N, S, E, W).

### 🎨 Multi-Mode Rendering Styles
- **Standard PBR:** Full physically-based rendering with soft shadow maps and environment lighting.
- **Shaded + Feature Edges:** Sharp geometric contour outlines using thresholded `EdgesGeometry`.
- **Wireframe Topology:** Clean structural polygon grid.
- **X-Ray / Translucent:** Semi-transparent ghost mode for inspecting internal channels and cavities.
- **Studio Clay / MatCap:** Sculpting clay finish for inspecting curvature and surface quality.
- **Surface Normals:** Color-coded unit normal vectors for facet direction validation.
- **Hidden Line:** Classical blueprint CAD line drawing.

### 💥 Explode Assembly Tool
- Radial and axial ($X, Y, Z$) part dispersal slider (0% to 200%) with automatic center-of-mass calculation.

### 📐 Precision Measurement Suite
- **Linear 3D Distance:** Click two points to measure exact Euclidean distance with floating billboard badges.
- **3-Point Angle Measurement:** Computes angle $\theta = \arccos\left(\frac{\vec{u} \cdot \vec{v}}{\|\vec{u}\| \|\vec{v}\|}\right)$ in degrees.
- **Bounding Box Sizing:** Visualizes minimum bounding volume ($W \times H \times D$) and volume metrics.

### 📍 3D Spatial Annotations & Markups
- Drop persistent numbered 3D marker pins on mesh surfaces.
- Categorize by severity (`Info`, `Warning`, `Critical`) with clickable focus-camera integration and JSON export.

### ⚙️ Built-in Procedural CAD Catalog
- Test instant assemblies without external files:
  1. *Gearbox Reducer Assembly (Multi-gear drive)*
  2. *Precision Machined Bracket (Gussets & bolt holes)*
  3. *High-Speed Turbine Impeller (Curved airfoils)*
  4. *2D Architectural Floor Plan (Vector layout)*

### ⚡ Real-Time WebGL Telemetry
- Live FPS counter, frame time (ms), GPU draw calls, total triangles, geometry memory allocations, and hardware GPU detector.

### 🌓 Workspace Themes
- Five tuned color palettes: *Dark Studio*, *CAD Blueprint Blue*, *Studio Light (Platinum)*, *Cyberpunk Neon*, and *Monochrome Stealth*.

---

## 📂 Supported File Formats

| Category | Formats | Extension | Parser Kernel |
|---|---|---|---|
| **CAD B-Rep (WASM)** | STEP / IGES | `.step`, `.stp`, `.iges`, `.igs` | OpenCascade.js WebAssembly |
| **2D Vector CAD** | AutoCAD DXF | `.dxf` | dxf-parser + Vector Lines |
| **Mesh / 3D Print** | STL / PLY | `.stl`, `.ply` | Three.js STLLoader / PLYLoader |
| **Standard 3D** | OBJ (+MTL) / 3DS | `.obj`, `.3ds` | Three.js OBJLoader / TDSLoader |
| **Animated Rigs** | glTF / GLB / FBX / DAE | `.gltf`, `.glb`, `.fbx`, `.dae` | GLTFLoader / FBXLoader / ColladaLoader |

---

## ⌨️ Keyboard Shortcuts Cheat Sheet

| Key | Action |
|---|---|
| **`R`** | Reset camera position & Fit model to view |
| **`Q` / `E`** | Rotate 2D view 90° Counter-Clockwise / Clockwise |
| **`1` - `4`** | Jump to Top (`1`), Front (`2`), Right (`3`), Isometric (`4`) view |
| **`W`** | Toggle Wireframe topology rendering |
| **`G`** | Toggle Floor Grid helper |
| **`C`** | Toggle Camera Mode (Perspective 3D vs. Orthographic 2D) |
| **`M`** | Toggle Precision Measurement Ruler |
| **`S`** | Toggle Section Plane Slicing |
| **`X`** | Toggle Assembly Explode Tool |
| **`A`** | Toggle 3D Spatial Annotation Tool |
| **`F`** | Toggle WebGL Performance Telemetry HUD |
| **`T`** | Cycle Workspace Themes |
| **`Space`** | Play / Pause Skeletal Animation Timeline |
| **`Esc`** | Deactivate active measurement/slicing/pin tools |

---

## 🚀 Quickstart & Local Setup

Because AeroView is a client-side web application, running it locally is instant:

### Using Python:
```bash
python -m http.server 8000
```
Open `http://localhost:8000` in any web browser.

### Using Node.js:
```bash
npx serve .
```

### Running Automated Test Suite:
```bash
npm test
```
Or open `tests/index.html` in your browser for the visual interactive test runner.

---

## 📄 License
Released under the [MIT License](LICENSE).
