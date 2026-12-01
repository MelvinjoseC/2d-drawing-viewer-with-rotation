# AeroView - High-Performance 2D/3D CAD & Animation Viewer

[![CI & Deployment](https://github.com/MelvinjoseC/2d-drawing-viewer-with-rotation/actions/workflows/ci.yml/badge.svg)](https://github.com/MelvinjoseC/2d-drawing-viewer-with-rotation/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-teal.svg)](https://opensource.org/licenses/MIT)
[![Three.js](https://img.shields.io/badge/Three.js-r160-black.svg?logo=three.js)](https://threejs.org/)
[![WebAssembly](https://img.shields.io/badge/WebAssembly-Enabled-purple.svg?logo=webassembly)](https://webassembly.org/)
[![Version](https://img.shields.io/badge/Version-v2.3.0-blue.svg)](https://github.com/MelvinjoseC/2d-drawing-viewer-with-rotation)

**AeroView** is an enterprise-grade, client-side, zero-dependency 2D/3D CAD engineering visualizer, metrology inspection suite, and animation engine. Built with **Three.js** and WebAssembly-powered boundary-representation (B-Rep) kernels (OpenCascade.js & dxf-parser), AeroView executes 100% locally in your browser with zero server lag, offline security, and instant rendering.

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

        subgraph Analysis [Inspection & Metrology Suite]
            Engine --> Rotation[2D Screen Rotation & Horizontal/Vertical Flips]
            Engine --> Gizmo[Synchronized 3D ViewCube & Compass Gizmo]
            Engine --> Shading[Multi-Mode Render Styles PBR / X-Ray / Heightmap / Blueprint]
            Engine --> Explode[Assembly Explode with Radial Dispersion]
            Engine --> Measure[Precision 3D Distance, Angle, Circle Fitting & Polygon Area]
            Engine --> Calibration[Drawing Scale Factor Calibration Tool]
            Engine --> Section[Tri-Axial Section Clipping X, Y, Z Planes]
            Engine --> Markups[2D Redline Pen & 3D Spatial Pinning]
            Engine --> Telemetry[Real-Time WebGL Performance HUD & Coordinates]
            Engine --> Exporters[Export to PNG, GLTF, STL, OBJ & Inspection Reports]
        end
    end
```

---

## ✨ Core Engineering Features (v2.3.0)

### 🔄 2D Drawing Rotation, Mirror Flips & Slerp Camera
- **Continuous 2D Screen Rotation:** Instant 90° CCW / CW view rotations for architectural floor plans and 2D vector drawings.
- **Horizontal & Vertical Mirror Flips:** Invert drawing perspectives across axes to inspect two-sided architectural blueprints and symmetric mechanical designs.
- **Parametric View Orientations:** Top, Bottom, Front, Back, Left, Right, and Isometric transitions with smooth cubic-bezier camera slerp interpolation.
- **Continuous Turntable Auto-Rotation:** 360° automated model showcase with adjustable speed and direction.
- **Viewpoint Bookmarks:** Save, name, and recall custom camera orientations stored in browser localStorage.

### 🎯 Live CAD Reticle & Coordinates Telemetry
- Interactive crosshair reticle overlay with real-time $(X, Y, Z)$ CAD world coordinate readout.

### 📐 Precision Metrology & Geometry Suite
- **Linear 3D Distance:** Click two points to measure exact Euclidean distance with floating billboard badges.
- **3-Point Angular Calculation:** Computes angle $\theta = \arccos\left(\frac{\vec{u} \cdot \vec{v}}{\|\vec{u}\| \|\vec{v}\|}\right)$ in degrees.
- **3-Point Circle / Arc Fitting:** Computes circumcenter $\mathbf{C}$, radius $R$, diameter $\varnothing$, and arc circumference with a 3D circle overlay.
- **Multi-Point Planar Polygon Area:** Green's theorem / 3D Shoelace formula computing closed surface area and perimeter with translucent visual polygon fill.
- **Drawing Scale Calibration:** Pick 2 reference points and assign true real-world dimension (mm, cm, m, in, ft) to scale models uniformly.
- **Bounding Box Sizing:** Visualizes minimum bounding volume ($W \times H \times D$) and volume metrics.

### 🎨 Advanced Shading & Tolerancing Modes
- **Standard PBR:** Physically-based rendering with soft shadow maps.
- **Shaded + Feature Edges:** Sharp geometric contour outlines using thresholded `EdgesGeometry`.
- **Wireframe Topology:** Clean structural polygon grid.
- **X-Ray / Translucent:** Semi-transparent ghost mode for inspecting internal channels and cavities.
- **Studio Clay / MatCap:** Sculpting clay finish for inspecting curvature and surface quality.
- **Surface Normals:** Color-coded unit normal vectors for facet direction validation.
- **Hidden Line:** Classical blueprint CAD line drawing.
- **Elevation / Heightmap:** False-color rainbow gradient ($Y$-elevation) contour visualization for warpage and surface flatness inspection.
- **CAD Blueprint Drawing:** High-contrast cyan technical line art over deep navy blueprint background.

### ✂️ Tri-Axial Section Plane Slicing
- Independent $X$, $Y$, and $Z$ clipping planes with real-time position sliders, invert normal toggles, and colored section plane visualizers.

### 🌳 Hierarchy Explorer & Material Customization
- Real-time part search filter by name and component type.
- Individual component visibility toggles (eye icons) and single-click **Isolate Mode**.
- Interactive material color picker and opacity slider in the Properties panel.

### ✏️ 2D Drawing Redline Markup Pen
- Viewport canvas overlay for freehand sketching, directional arrows, and bounding boxes in red, teal, yellow, and white.

### 📦 Comprehensive Export Suite
- High-resolution PNG viewport capture.
- Binary GLTF / GLB export.
- Stereolithography (.STL) export for CNC manufacturing and 3D printing.
- Wavefront (.OBJ) mesh geometry export.
- **Printable Technical Inspection Report:** Generates an engineering datasheet with title block, metadata, and snapshot ready for PDF printing.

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

## ⌨️ Keyboard Shortcuts

| Key | Action | Key | Action |
|---|---|---|---|
| `O` | Open File / Sample Catalog | `M` | Precision Measurement Tool |
| `R` | Fit / Reset Camera View | `K` | Drawing Scale Calibration |
| `Q` / `E` | Rotate 2D View 90° CCW / CW | `P` | 2D Redline Pen Markup |
| `H` / `V` | Flip View Horizontal / Vertical | `S` | Tri-Axial Section Clipping |
| `1` `2` `3` `4` | Top / Front / Right / Isometric | `X` | Explode Assembly |
| `C` | Toggle Perspective / Orthographic | `A` | 3D Spatial Annotations |
| `G` | Toggle Engineering Grid | `B` | Viewpoint Bookmarks |
| `W` | Toggle Wireframe Mode | `F` | Toggle WebGL Telemetry HUD |
| `T` | Cycle Workspace Themes | `Space` / `Esc` | Play-Pause Anim / Exit Active Tools |

---

## 🧪 Automated Test Suite

AeroView includes automated unit test suites directly verifying production math, camera framing, and security sanitization modules:

```bash
npm test
```

Suites include:
- Suite 1: Vector Math & Distance Calculation
- Suite 2: 3-Point Angular Calculation
- Suite 3: 2D View Rotation Matrix
- Suite 4: Bounding Box & Volume Calculations
- Suite 5: Assembly Explode Radial Dispersion
- Suite 6: File Size Unit Formatter
- Suite 7: 3-Point Circumcircle & Diameter Fitting
- Suite 8: 3D Planar Polygon Area & Perimeter
- Suite 9: Scale Factor Calibration
- Suite 10: 2D Mirror Flip Transformations
- Suite 11: Perspective Framing & Degenerate Bounds Safety
- Suite 12: Spherical Camera Up/Dir Interpolation (180° Flip Safety)
- Suite 13: XSS Escaping, Filename/OBJ Sanitization & Safe Storage Parsing

---

## 📄 License

MIT License &copy; 2026 MelvinjoseC
