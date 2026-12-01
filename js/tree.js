// js/tree.js
import viewer from './viewer.js';
import * as THREE from 'three';
import { notify } from './tools/notifications.js';
import { formatBytes } from './utils/cad-math.js';

class HierarchyExplorer {
  constructor() {
    this.treeRoot = document.getElementById('object-tree');
    this.inspector = document.getElementById('inspector-panel');
    
    this.metaName = document.getElementById('meta-name');
    this.metaSize = document.getElementById('meta-size');
    this.metaVerts = document.getElementById('meta-verts');
    this.metaFaces = document.getElementById('meta-faces');
    
    this.selectedNodeElement = null;
    this.selectedObject = null;
    
    this.init();
  }

  init() {
    // Listen for model loading completion
    window.addEventListener('model-loaded', (e) => {
      const { filename, size, object } = e.detail;
      this.resetSelectionState();
      this.displayMetadata(filename, size, object);
      this.buildTree(object);
    });

    window.addEventListener('model-cleared', () => {
      this.resetExplorer();
    });

    // Listen for raycast selections from the viewer
    window.addEventListener('viewer-object-selected', (e) => {
      const object = e.detail.object;
      this.selectObjectFromViewer(object);
    });

    const searchInput = document.getElementById('tree-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.filterTree(e.target.value.trim().toLowerCase());
      });
    }

    const isolateBtn = document.getElementById('tree-isolate-btn');
    if (isolateBtn) {
      isolateBtn.addEventListener('click', () => {
        this.isolateSelected();
      });
    }

    const showAllBtn = document.getElementById('tree-showall-btn');
    if (showAllBtn) {
      showAllBtn.addEventListener('click', () => {
        this.showAllParts();
      });
    }
  }

  resetSelectionState() {
    this.selectedNodeElement = null;
    this.selectedObject = null;
    if (this.inspector) {
      this.inspector.innerHTML = '<span class="inspector-placeholder">Click an element to view properties</span>';
    }
    const searchInput = document.getElementById('tree-search-input');
    if (searchInput) searchInput.value = '';
  }

  resetExplorer() {
    this.resetSelectionState();
    if (this.treeRoot) this.treeRoot.innerHTML = '';
    if (this.metaName) this.metaName.textContent = 'No model loaded';
    if (this.metaSize) this.metaSize.textContent = '-';
    if (this.metaVerts) this.metaVerts.textContent = '-';
    if (this.metaFaces) this.metaFaces.textContent = '-';
  }

  formatBytes(bytes) {
    return formatBytes(bytes);
  }

  displayMetadata(filename, size, object) {
    this.metaName.textContent = filename;
    this.metaSize.textContent = this.formatBytes(size);

    // Count vertices & faces
    let vertsCount = 0;
    let facesCount = 0;
    object.traverse((child) => {
      if (child.isMesh && child.geometry) {
        const geom = child.geometry;
        if (geom.attributes.position) {
          vertsCount += geom.attributes.position.count;
        }
        if (geom.index) {
          facesCount += geom.index.count / 3;
        } else if (geom.attributes.position) {
          facesCount += geom.attributes.position.count / 3;
        }
      } else if ((child.isLine || child.isPoints) && child.geometry?.attributes?.position) {
        vertsCount += child.geometry.attributes.position.count;
      }
    });

    this.metaVerts.textContent = vertsCount.toLocaleString();
    this.metaFaces.textContent = Math.round(facesCount).toLocaleString();
  }

  buildTree(object) {
    this.treeRoot.innerHTML = '';
    
    const rootLi = this.createTreeNode(object);
    this.treeRoot.appendChild(rootLi);
  }

  createTreeNode(object) {
    const li = document.createElement('li');
    li.className = 'tree-node';
    li.dataset.uuid = object.uuid;
    
    const content = document.createElement('div');
    content.className = 'tree-node-content';
    
    // Choose icon based on object type
    let iconSvg = '<svg class="tree-node-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>'; // Mesh (cube)
    if (object.children.length > 0) {
      iconSvg = '<svg class="tree-node-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>'; // Group (folder)
    }

    content.innerHTML = iconSvg;

    const nameSpan = document.createElement('span');
    nameSpan.className = 'node-name';
    nameSpan.textContent = object.name || object.type || 'Object';

    const visBtn = document.createElement('button');
    visBtn.className = 'node-vis-btn';
    visBtn.title = 'Toggle Part Visibility';
    visBtn.style.cssText = 'background:none; border:none; color:var(--text-secondary); cursor:pointer; margin-left:auto; font-size: 0.85rem; padding: 2px 4px;';
    visBtn.textContent = '👁️';

    content.appendChild(nameSpan);
    content.appendChild(visBtn);

    li.appendChild(content);

    if (visBtn) {
      visBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        object.visible = !object.visible;
        visBtn.style.opacity = object.visible ? '1.0' : '0.3';
        content.classList.toggle('node-dimmed', !object.visible);
      });
    }

    // Node Selection Click
    content.addEventListener('click', (e) => {
      e.stopPropagation();
      this.selectNode(content, object);
    });

    // Recursively append children
    if (object.children && object.children.length > 0) {
      const ul = document.createElement('ul');
      ul.className = 'tree-node-children';
      object.children.forEach((child) => {
        // Skip helper groups, lighting, camera etc.
        if (child.name !== 'helpersGroup' && child.name !== 'lightsGroup' && !child.isLight && !child.isCamera) {
          ul.appendChild(this.createTreeNode(child));
        }
      });
      if (ul.children.length > 0) {
        li.appendChild(ul);
      }
    }

    return li;
  }

  selectNode(element, object) {
    // 1. Remove highlight from previous selection
    if (this.selectedNodeElement) {
      this.selectedNodeElement.classList.remove('selected');
    }

    // Restore previous object material emissive color
    if (this.selectedObject && this.selectedObject.isMesh && this.selectedObject.material) {
      this.resetEmissiveColor(this.selectedObject);
    }

    // 2. Select new node
    this.selectedNodeElement = element;
    this.selectedNodeElement.classList.add('selected');
    this.selectedObject = object;

    // Highlight mesh inside viewer (glowing selection)
    if (object.isMesh && object.material) {
      this.setEmissiveColor(object);
    }

    // 3. Update inspector panel
    this.showProperties(object);
  }

  setEmissiveColor(mesh) {
    const applyEmissive = (mat) => {
      if (mat.emissive) {
        mat.userData.originalEmissive = mat.emissive.getHex();
        mat.emissive.setHex(0x14b8a6); // Glowing teal highlight
      }
    };
    if (Array.isArray(mesh.material)) {
      mesh.material.forEach(applyEmissive);
    } else {
      applyEmissive(mesh.material);
    }
  }

  resetEmissiveColor(mesh) {
    const restoreEmissive = (mat) => {
      if (mat.emissive && mat.userData.originalEmissive !== undefined) {
        mat.emissive.setHex(mat.userData.originalEmissive);
      }
    };
    if (Array.isArray(mesh.material)) {
      mesh.material.forEach(restoreEmissive);
    } else {
      restoreEmissive(mesh.material);
    }
  }

  selectObjectFromViewer(object) {
    if (!object) return;
    
    // Find tree node corresponding to object uuid
    const li = this.treeRoot.querySelector(`li[data-uuid="${object.uuid}"]`);
    if (li) {
      const content = li.querySelector('.tree-node-content');
      if (content) {
        this.selectNode(content, object);
        
        // Auto scroll sidebar node into view
        content.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }
  }

  showProperties(object) {
    this.inspector.innerHTML = '';

    const props = [
      { label: 'Type', val: object.type },
      { label: 'Name', val: object.name || 'Unnamed' },
      { label: 'UUID', val: object.uuid.substring(0, 8) + '...' }
    ];

    // Mesh specific details
    if (object.isMesh && object.geometry) {
      const geom = object.geometry;
      let vertCount = 0;
      let triCount = 0;
      if (geom.attributes.position) {
        vertCount = geom.attributes.position.count;
      }
      if (geom.index) {
        triCount = geom.index.count / 3;
      } else if (geom.attributes.position) {
        triCount = geom.attributes.position.count / 3;
      }

      props.push(
        { label: 'Vertices', val: vertCount.toLocaleString() },
        { label: 'Triangles', val: Math.round(triCount).toLocaleString() }
      );

      // Volume/Dimensions estimate
      const box = new THREE.Box3().setFromObject(object);
      const size = box.getSize(new THREE.Vector3());
      props.push(
        { label: 'Width (X)', val: size.x.toFixed(3) },
        { label: 'Height (Y)', val: size.y.toFixed(3) },
        { label: 'Depth (Z)', val: size.z.toFixed(3) }
      );
    }

    // Location coordinates
    props.push(
      { label: 'Pos X', val: object.position.x.toFixed(3) },
      { label: 'Pos Y', val: object.position.y.toFixed(3) },
      { label: 'Pos Z', val: object.position.z.toFixed(3) }
    );

    props.forEach(p => {
      const lbl = document.createElement('span');
      lbl.className = 'info-label';
      lbl.textContent = p.label + ':';
      
      const val = document.createElement('span');
      val.className = 'info-val';
      val.textContent = p.val;
      
      this.inspector.appendChild(lbl);
      this.inspector.appendChild(val);
    });

    // Material overrides for Mesh elements
    if (object.isMesh && object.material) {
      const mat = Array.isArray(object.material) ? object.material[0] : object.material;
      if (!object.userData.savedColor && mat.color) {
        object.userData.savedColor = '#' + mat.color.getHexString();
        object.userData.savedOpacity = mat.opacity !== undefined ? mat.opacity : 1.0;
      }

      const matControls = document.createElement('div');
      matControls.className = 'inspector-mat-override';
      matControls.style.cssText = 'grid-column: 1 / -1; margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--border-color); display: flex; flex-direction: column; gap: 8px;';
      matControls.innerHTML = `
        <div style="font-size: 0.8rem; font-weight: 600; color: var(--accent-primary);">Material Customization</div>
        <div style="display: flex; align-items: center; justify-content: space-between;">
          <span class="info-label">Color:</span>
          <input type="color" id="prop-part-color" value="${mat.color ? '#' + mat.color.getHexString() : '#ffffff'}" style="width: 40px; height: 24px; border: none; cursor: pointer; border-radius: 4px; background: transparent;">
        </div>
        <div style="display: flex; flex-direction: column; gap: 4px;">
          <div style="display: flex; justify-content: space-between; font-size: 0.75rem;">
            <span class="info-label">Opacity:</span>
            <span id="prop-opacity-val">${(mat.opacity !== undefined ? mat.opacity : 1.0).toFixed(2)}</span>
          </div>
          <input type="range" id="prop-part-opacity" min="0.05" max="1" step="0.05" value="${mat.opacity !== undefined ? mat.opacity : 1.0}" class="timeline-slider">
        </div>
        <button id="prop-reset-mat" class="btn-chip" style="margin-top: 4px; font-size: 0.75rem;">Reset Material</button>
      `;

      this.inspector.appendChild(matControls);

      const colorInp = matControls.querySelector('#prop-part-color');
      if (colorInp) {
        colorInp.addEventListener('input', (e) => {
          const hex = e.target.value;
          const applyCol = (m) => { if (m.color) m.color.set(hex); };
          if (Array.isArray(object.material)) object.material.forEach(applyCol);
          else applyCol(object.material);
        });
      }

      const opacInp = matControls.querySelector('#prop-part-opacity');
      const opacVal = matControls.querySelector('#prop-opacity-val');
      if (opacInp) {
        opacInp.addEventListener('input', (e) => {
          const val = parseFloat(e.target.value);
          if (opacVal) opacVal.textContent = val.toFixed(2);
          const applyOpac = (m) => {
            m.transparent = val < 1.0;
            m.opacity = val;
            m.needsUpdate = true;
          };
          if (Array.isArray(object.material)) object.material.forEach(applyOpac);
          else applyOpac(object.material);
        });
      }

      const resetBtn = matControls.querySelector('#prop-reset-mat');
      if (resetBtn) {
        resetBtn.addEventListener('click', () => {
          if (object.userData.savedColor) {
            const hex = object.userData.savedColor;
            const opac = object.userData.savedOpacity || 1.0;
            const apply = (m) => {
              if (m.color) m.color.set(hex);
              m.opacity = opac;
              m.transparent = opac < 1.0;
              m.needsUpdate = true;
            };
            if (Array.isArray(object.material)) object.material.forEach(apply);
            else apply(object.material);
            if (colorInp) colorInp.value = hex;
            if (opacInp) opacInp.value = opac;
            if (opacVal) opacVal.textContent = opac.toFixed(2);
          }
        });
      }
    }
  }

  filterTree(query) {
    const allNodes = this.treeRoot.querySelectorAll('li.tree-node');
    if (!query) {
      allNodes.forEach((n) => { n.style.display = ''; });
      return;
    }

    const matchNode = (li) => {
      const directContent = li.firstElementChild;
      const nameEl = directContent ? directContent.querySelector('.node-name') : null;
      const selfMatches = nameEl ? nameEl.textContent.toLowerCase().includes(query) : false;

      let childMatches = false;
      const childList = li.querySelector(':scope > ul.tree-node-children');
      if (childList) {
        Array.from(childList.children).forEach((childLi) => {
          if (matchNode(childLi)) childMatches = true;
        });
      }

      const visible = selfMatches || childMatches;
      li.style.display = visible ? '' : 'none';
      return visible;
    };

    Array.from(this.treeRoot.children).forEach((rootLi) => matchNode(rootLi));
  }

  isolateSelected() {
    if (!this.selectedObject || !viewer.currentModel) {
      notify('Please select an object in the tree or viewport first.', 'warning');
      return;
    }

    const target = this.selectedObject;
    const visibleUuids = new Set();

    // Mark selected node and all its descendants as visible
    target.traverse((desc) => visibleUuids.add(desc.uuid));
    // Mark all ancestors up to root as visible so the selected part renders
    let ancestor = target.parent;
    while (ancestor) {
      visibleUuids.add(ancestor.uuid);
      ancestor = ancestor.parent;
    }

    viewer.currentModel.traverse((child) => {
      child.visible = visibleUuids.has(child.uuid);
    });

    this.treeRoot.querySelectorAll('li.tree-node').forEach((li) => {
      const isVis = visibleUuids.has(li.dataset.uuid);
      const visBtn = li.querySelector(':scope > .tree-node-content .node-vis-btn');
      const content = li.querySelector(':scope > .tree-node-content');
      if (visBtn) visBtn.style.opacity = isVis ? '1.0' : '0.3';
      if (content) content.classList.toggle('node-dimmed', !isVis);
    });
  }

  showAllParts() {
    if (!viewer.currentModel) return;
    viewer.currentModel.traverse((child) => {
      child.visible = true;
    });
    this.treeRoot.querySelectorAll('.node-vis-btn').forEach((btn) => {
      btn.style.opacity = '1.0';
    });
    this.treeRoot.querySelectorAll('.tree-node-content.node-dimmed').forEach((el) => {
      el.classList.remove('node-dimmed');
    });
  }
}

export default new HierarchyExplorer();
