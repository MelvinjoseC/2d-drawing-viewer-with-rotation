# AeroView - Modern 2D/3D CAD & Animation Viewer

AeroView is a premium, high-performance, serverless 2D/3D CAD and animation visualizer that runs entirely in your web browser. 

By utilizing **client-side WebAssembly parsing kernels** (like OpenCascade and dxf-parser) combined with **Three.js**, AeroView processes files locally on your machine. This eliminates slow server upload times, ensures 100% data privacy, and works completely offline—all for free.

---

## Key Features

- 🌲 **Model Hierarchy Tree Explorer:** Recursively navigate the assemblies, blocks, groups, and layers of your design.
- ℹ️ **Properties Inspector:** Click any element in the 3D viewport or model tree to inspect geometric properties, widths, vertex counts, color settings, and coordinates.
- 📐 **3D Measurement Ruler:** Click any two points on your meshes to calculate point-to-point 3D distances with glowing line indicators and dynamic labels.
- 🔪 **Section Plane Slicing:** Perform internal slicing inspections along the X, Y, or Z axes using responsive range sliders.
- 🎬 **Animation Playback Dashboard:** Play/pause skeletal rigs, scrub timelines, select from multiple animation clips, and adjust playback speed (0.25x - 2.0x).
- ☀️ **Lighting Presets:** Quickly switch between preconfigured illumination sets: *Studio Preset*, *Bright Ambient*, *Dramatic Contrast*, and *CAD Blueprint*.
- 💾 **Export Formats:** Instantly capture high-resolution snapshots (PNG) or compile and export loaded models to standard binary GLTF (.glb) files.
- ⌨️ **Keyboard Shortcuts:** Built-in hotkeys for rapid workflow management.

---

## Supported File Extensions

AeroView supports a comprehensive list of CAD, 3D printing, and animation file formats:

| Category | Formats | Extension | Description |
|---|---|---|---|
| **CAD (WebAssembly)** | STEP / IGES | `.step`, `.stp`, `.iges`, `.igs` | Native boundary representation (B-Rep) parsed via OpenCascade |
| **CAD (Vector Drawing)** | DXF | `.dxf` | 2D vector layouts parsed via dxf-parser and rendered in Orthographic view |
| **Mesh / 3D Printing** | STL / PLY | `.stl`, `.ply` | ASCII/Binary polygon models and point clouds |
| **Standard 3D** | OBJ / 3DS | `.obj` (+ `.mtl`), `.3ds` | Autodesk 3D Studio and Wavefront objects with material mapping |
| **Animation / Rigs** | glTF / GLB / FBX / DAE | `.gltf`, `.glb`, `.fbx`, `.dae` | Textured static meshes or interactive skeletal animations |

> [!NOTE]
> **Proprietary DWG Formats:** DWG is a closed format. We recommend converting your DWG files to standard DXF using free utility converters before dragging them into AeroView.

---

## Keyboard Shortcuts

Press these keys in the viewer canvas to speed up your work:

- **`R`** — Reset camera position & Fit model to screen
- **`C`** — Toggle camera mode (Perspective vs. 2D Orthographic)
- **`G`** — Toggle floor grid visibility
- **`M`** — Toggle Point-to-Point Measurement Ruler
- **`S`** — Toggle Section Slicing panel
- **`Space`** — Play / Pause animation playback
- **`Esc`** — Close current active tool

---

## Running Locally

Because AeroView is a client-side single-page application, running it locally is extremely simple.

### Option 1: Double-click
Simply double-click the `index.html` file to open it in any modern browser! 

*Note: For loading models that require fetching companion materials (like `.obj` loading `.mtl`) or fetching WebAssembly chunks, some browsers block local files (`file://`) due to CORS security policies. In those cases, use Option 2.*

### Option 2: Local HTTP Server (Recommended)
Fire up a simple HTTP server in the project folder:

**Using Python (pre-installed on most systems):**
```bash
python -m http.server 8000
```
Open your browser and navigate to `http://localhost:8000`.

**Using Node.js / npm:**
```bash
npx serve
```
Open your browser and navigate to the address shown.