// js/tools/samples.js
import * as THREE from 'three';
import viewer from '../viewer.js';

class SampleModelsCatalog {
  constructor() {
    this.init();
  }

  init() {
    this.injectSampleButtons();
  }

  injectSampleButtons() {
    // 1. Add quick samples row in the drop zone
    const dropContent = document.querySelector('.drop-zone-content');
    if (dropContent) {
      const sampleContainer = document.createElement('div');
      sampleContainer.className = 'sample-models-row';
      sampleContainer.innerHTML = `
        <span class="sample-title">Or test with a sample CAD model:</span>
        <div class="sample-chips">
          <button class="sample-chip" data-sample="gearbox">⚙️ Gearbox Assembly</button>
          <button class="sample-chip" data-sample="bracket">📐 Precision Bracket</button>
          <button class="sample-chip" data-sample="turbine">🌀 Turbine Impeller</button>
          <button class="sample-chip" data-sample="blueprint">🗺️ 2D Floorplan</button>
          <button class="sample-chip" data-sample="cnc-profile">🛠️ 2D CNC Profile</button>
          <button class="sample-chip" data-sample="flange">🔩 Pipe Flange</button>
        </div>
      `;

      const style = document.createElement('style');
      style.textContent = `
        .sample-models-row {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 10px;
          margin-top: 8px;
          width: 100%;
        }
        .sample-title {
          font-size: 0.8rem;
          color: var(--text-muted);
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }
        .sample-chips {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          justify-content: center;
        }
        .sample-chip {
          background: rgba(30, 41, 59, 0.6);
          border: 1px solid var(--border-color);
          color: var(--text-secondary);
          padding: 6px 12px;
          border-radius: 20px;
          font-size: 0.8rem;
          cursor: pointer;
          transition: all 0.2s ease;
        }
        .sample-chip:hover {
          background: rgba(45, 212, 191, 0.2);
          border-color: var(--accent-primary);
          color: var(--text-primary);
          transform: translateY(-1px);
        }
      `;
      document.head.appendChild(style);
      dropContent.appendChild(sampleContainer);

      sampleContainer.querySelectorAll('.sample-chip').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const sampleKey = btn.dataset.sample;
          this.loadSample(sampleKey);
        });
      });
    }
  }

  loadSample(key) {
    const dropZone = document.getElementById('drop-zone');
    if (dropZone) dropZone.classList.remove('active');
    viewer.showLoader('Generating CAD Model...', 'Synthesizing parametric geometry...');
    viewer.clearCurrentModel();

    setTimeout(() => {
      let modelGroup = null;
      let filename = 'sample_model.cad';
      let sizeBytes = 1024 * 320;

      switch (key) {
        case 'gearbox':
          modelGroup = this.generateGearboxAssembly();
          filename = 'Gearbox_Reducer_Assembly.step';
          sizeBytes = 1024 * 780;
          break;
        case 'bracket':
          modelGroup = this.generatePrecisionBracket();
          filename = 'Machined_Mount_Bracket.step';
          sizeBytes = 1024 * 420;
          break;
        case 'turbine':
          modelGroup = this.generateTurbineImpeller();
          filename = 'HighSpeed_Turbine_Rotor.step';
          sizeBytes = 1024 * 650;
          break;
        case 'blueprint':
          modelGroup = this.generate2DBlueprint();
          filename = 'Architectural_Floorplan_L1.dxf';
          sizeBytes = 1024 * 210;
          viewer.setCameraMode('orthographic');
          break;
        case 'cnc-profile':
          modelGroup = this.generate2DCNCToolpath();
          filename = 'CNC_Milling_Profile.dxf';
          sizeBytes = 1024 * 160;
          viewer.setCameraMode('orthographic');
          break;
        case 'flange':
          modelGroup = this.generatePipeFlange();
          filename = 'ANSI_Class150_Pipe_Flange.step';
          sizeBytes = 1024 * 540;
          break;
        default:
          modelGroup = this.generatePrecisionBracket();
          filename = 'Sample_Bracket.step';
      }

      if (modelGroup) {
        viewer.scene.add(modelGroup);
        viewer.currentModel = modelGroup;
        viewer.fitToView(modelGroup);
        viewer.updateShadowCamera(modelGroup);

        // Dispatch load event
        const event = new CustomEvent('model-loaded', {
          detail: {
            filename: filename,
            size: sizeBytes,
            object: modelGroup
          }
        });
        window.dispatchEvent(event);
      }

      viewer.hideLoader();
    }, 200);
  }

  generateGearboxAssembly() {
    const assembly = new THREE.Group();
    assembly.name = 'Gearbox Assembly';

    const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.25, side: THREE.DoubleSide });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.7, roughness: 0.35, side: THREE.DoubleSide });
    const castIronMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.4, roughness: 0.7, side: THREE.DoubleSide });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.1, side: THREE.DoubleSide });

    // 1. Central Drive Shaft
    const shaftGeom = new THREE.CylinderGeometry(0.5, 0.5, 12, 32);
    shaftGeom.rotateZ(Math.PI / 2);
    const shaft = new THREE.Mesh(shaftGeom, chromeMat);
    shaft.name = 'Drive Shaft [AISI 4140]';
    shaft.castShadow = true;
    assembly.add(shaft);

    // 2. Main Spur Gear
    const gearMain = new THREE.Group();
    gearMain.name = 'Main Drive Gear (36T)';
    const gearDisc = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 1.2, 36), brassMat);
    gearDisc.rotateZ(Math.PI / 2);
    gearMain.add(gearDisc);

    // Gear teeth
    const teethCount = 18;
    for (let i = 0; i < teethCount; i++) {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 1.2), brassMat);
      const angle = (i / teethCount) * Math.PI * 2;
      tooth.position.set(0, Math.cos(angle) * 3.6, Math.sin(angle) * 3.6);
      tooth.rotation.x = -angle;
      gearMain.add(tooth);
    }
    gearMain.position.x = -2.5;
    assembly.add(gearMain);

    // 3. Secondary Pinion Gear
    const pinionGroup = new THREE.Group();
    pinionGroup.name = 'High-Torque Pinion Gear (12T)';
    const pinionDisc = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 1.2, 24), steelMat);
    pinionDisc.rotateZ(Math.PI / 2);
    pinionGroup.add(pinionDisc);
    pinionGroup.position.x = 2.5;
    assembly.add(pinionGroup);

    // 4. Outer Flange Housing
    const housingGeom = new THREE.CylinderGeometry(5.0, 5.0, 1.0, 32);
    housingGeom.rotateZ(Math.PI / 2);
    const housing = new THREE.Mesh(housingGeom, castIronMat);
    housing.name = 'Flange End-Cover Housing';
    housing.position.x = -5.5;
    assembly.add(housing);

    // 5. Ball Bearings Ring
    const bearingRing = new THREE.Group();
    bearingRing.name = 'Deep Groove Ball Bearing 6205';
    const numBalls = 8;
    for (let i = 0; i < numBalls; i++) {
      const angle = (i / numBalls) * Math.PI * 2;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 16), chromeMat);
      ball.position.set(0, Math.cos(angle) * 1.5, Math.sin(angle) * 1.5);
      bearingRing.add(ball);
    }
    bearingRing.position.x = 4.5;
    assembly.add(bearingRing);

    return assembly;
  }

  generatePrecisionBracket() {
    const group = new THREE.Group();
    group.name = 'Precision Machined Bracket';

    const alloyMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.6, roughness: 0.35, side: THREE.DoubleSide });
    const boltMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.9, roughness: 0.2 });

    // Base plate
    const basePlate = new THREE.Mesh(new THREE.BoxGeometry(10, 1, 6), alloyMat);
    basePlate.name = 'Base Mounting Flange';
    basePlate.position.y = -0.5;
    basePlate.castShadow = true;
    group.add(basePlate);

    // Upright Vertical Wall
    const upright = new THREE.Mesh(new THREE.BoxGeometry(1, 7, 6), alloyMat);
    upright.name = 'Vertical Load Rib Wall';
    upright.position.set(-4.5, 3.5, 0);
    upright.castShadow = true;
    group.add(upright);

    // Center Stiffener Gusset (Triangle)
    const gussetGeom = new THREE.BufferGeometry();
    const vertices = new Float32Array([
      -4.0, 0.0, -0.4,
       3.5, 0.0, -0.4,
      -4.0, 6.0, -0.4,
      -4.0, 0.0,  0.4,
       3.5, 0.0,  0.4,
      -4.0, 6.0,  0.4
    ]);
    const indices = [0, 1, 2, 3, 5, 4, 0, 3, 4, 0, 4, 1, 1, 4, 5, 1, 5, 2, 2, 5, 3, 2, 3, 0];
    gussetGeom.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    gussetGeom.setIndex(indices);
    gussetGeom.computeVertexNormals();
    const gusset = new THREE.Mesh(gussetGeom, alloyMat);
    gusset.name = 'Triangular Stiffener Gusset';
    group.add(gusset);

    // Mounting Hex Bolt Heads
    const boltPositions = [
      [2, 0.3, 2],
      [2, 0.3, -2],
      [-2, 0.3, 2],
      [-2, 0.3, -2]
    ];
    boltPositions.forEach((pos, idx) => {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.4, 6), boltMat);
      bolt.name = `M8 Hex Bolt #${idx + 1}`;
      bolt.position.set(pos[0], pos[1], pos[2]);
      group.add(bolt);
    });

    return group;
  }

  generateTurbineImpeller() {
    const group = new THREE.Group();
    group.name = 'Turbine Impeller Assembly';

    const titaniumMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.25 });
    const carbonMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.5, roughness: 0.4 });

    // Central Cone Hub
    const hub = new THREE.Mesh(new THREE.ConeGeometry(2.5, 6, 32), titaniumMat);
    hub.rotateX(Math.PI / 2);
    hub.name = 'Aerodynamic Inlet Cone';
    group.add(hub);

    // Radial Airfoil Blades
    const bladeCount = 12;
    for (let i = 0; i < bladeCount; i++) {
      const angle = (i / bladeCount) * Math.PI * 2;
      const bladeGeom = new THREE.BoxGeometry(0.15, 3.2, 1.6);
      const blade = new THREE.Mesh(bladeGeom, carbonMat);
      blade.name = `Impeller Blade #${i + 1}`;
      blade.position.set(Math.cos(angle) * 2.6, Math.sin(angle) * 2.6, -0.5);
      blade.rotation.z = angle + 0.3;
      blade.rotation.y = 0.45;
      group.add(blade);
    }

    return group;
  }

  generate2DBlueprint() {
    const group = new THREE.Group();
    group.name = 'Architectural Floorplan CAD';

    const lineMat = new THREE.LineBasicMaterial({ color: 0x2dd4bf, linewidth: 2 });
    const wallMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, linewidth: 3 });
    const dimMat = new THREE.LineBasicMaterial({ color: 0xa855f7 });

    // Outer Walls
    const outerRect = [
      new THREE.Vector3(-10, -7, 0),
      new THREE.Vector3(10, -7, 0),
      new THREE.Vector3(10, 7, 0),
      new THREE.Vector3(-10, 7, 0),
      new THREE.Vector3(-10, -7, 0)
    ];
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(outerRect), wallMat));

    // Internal Room Dividers
    const wall1 = [new THREE.Vector3(0, -7, 0), new THREE.Vector3(0, 2, 0)];
    const wall2 = [new THREE.Vector3(-10, 1, 0), new THREE.Vector3(-2, 1, 0)];
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(wall1), lineMat));
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(wall2), lineMat));

    // Door Swing Arc
    const arcPts = [];
    for (let i = 0; i <= 20; i++) {
      const th = (i / 20) * (Math.PI / 2);
      arcPts.push(new THREE.Vector3(-2 + Math.cos(th) * 2, 1 + Math.sin(th) * 2, 0));
    }
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(arcPts), dimMat));

    return group;
  }

  generate2DCNCToolpath() {
    const group = new THREE.Group();
    group.name = 'CNC Milling Toolpath Profile';

    const cutMat = new THREE.LineBasicMaterial({ color: 0x2dd4bf, linewidth: 2 });
    const rapidMat = new THREE.LineDashedMaterial({ color: 0xf43f5e, dashSize: 0.4, gapSize: 0.2 });
    const pocketMat = new THREE.LineBasicMaterial({ color: 0xeab308 });

    // Outer contour with rounded corners
    const outerContour = [
      new THREE.Vector3(-8, -5, 0),
      new THREE.Vector3(6, -5, 0),
      new THREE.Vector3(8, -3, 0),
      new THREE.Vector3(8, 4, 0),
      new THREE.Vector3(6, 6, 0),
      new THREE.Vector3(-6, 6, 0),
      new THREE.Vector3(-8, 4, 0),
      new THREE.Vector3(-8, -5, 0)
    ];
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(outerContour), cutMat));

    // Inner circular pocket
    const innerPocket = [];
    for (let i = 0; i <= 32; i++) {
      const th = (i / 32) * Math.PI * 2;
      innerPocket.push(new THREE.Vector3(Math.cos(th) * 2.5, Math.sin(th) * 2.5, 0));
    }
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(innerPocket), pocketMat));

    // Rapid G00 traversal path
    const rapidPts = [
      new THREE.Vector3(-12, -8, 0),
      new THREE.Vector3(-8, -5, 0),
      new THREE.Vector3(0, 0, 0)
    ];
    const rapidGeom = new THREE.BufferGeometry().setFromPoints(rapidPts);
    const rapidLine = new THREE.Line(rapidGeom, rapidMat);
    rapidLine.computeLineDistances();
    group.add(rapidLine);

    return group;
  }

  generatePipeFlange() {
    const group = new THREE.Group();
    group.name = 'Parametric Pipe Flange Assembly';

    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.85,
      roughness: 0.25
    });

    const boltMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      metalness: 0.7,
      roughness: 0.3
    });

    // Flange main body disk
    const flangeGeom = new THREE.CylinderGeometry(7, 7, 1.2, 48);
    const flangeBody = new THREE.Mesh(flangeGeom, steelMat);
    flangeBody.name = 'Flange Disc';
    group.add(flangeBody);

    // Raised hub / weld neck
    const hubGeom = new THREE.CylinderGeometry(4.2, 4.6, 2.5, 36);
    const hub = new THREE.Mesh(hubGeom, steelMat);
    hub.name = 'Weld Neck Hub';
    hub.position.y = 1.85;
    group.add(hub);

    // Inner pipe bore (dark core)
    const boreGeom = new THREE.CylinderGeometry(3, 3, 5.5, 36);
    const boreMat = new THREE.MeshBasicMaterial({ color: 0x080c10 });
    const bore = new THREE.Mesh(boreGeom, boreMat);
    bore.name = 'Internal Pipe Bore';
    bore.position.y = 1.0;
    group.add(bore);

    // 8 Peripheral Bolt Clearance Holes
    const boltCount = 8;
    const pcdRadius = 5.6; // Pitch circle diameter
    for (let i = 0; i < boltCount; i++) {
      const angle = (i / boltCount) * Math.PI * 2;
      const bx = Math.cos(angle) * pcdRadius;
      const bz = Math.sin(angle) * pcdRadius;

      const boltGeom = new THREE.CylinderGeometry(0.5, 0.5, 2.2, 16);
      const bolt = new THREE.Mesh(boltGeom, boltMat);
      bolt.name = `Hex Bolt #${i + 1}`;
      bolt.position.set(bx, 0.2, bz);
      group.add(bolt);
    }

    return group;
  }
}

const sampleCatalogInstance = new SampleModelsCatalog();
window.sampleCatalogInstance = sampleCatalogInstance;
export default sampleCatalogInstance;
