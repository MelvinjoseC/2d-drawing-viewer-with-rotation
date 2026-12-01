// js/tools/bookmarks.js
import * as THREE from 'three';
import viewer from '../viewer.js';
import { safeJsonParse } from '../utils/sanitize.js';

class ViewpointBookmarks {
  constructor() {
    const raw = localStorage.getItem('aeroview-bookmarks');
    const parsed = safeJsonParse(raw, [], Array.isArray);
    this.bookmarks = parsed.filter(
      (b) => b && typeof b.name === 'string' && b.pos && b.target && b.up
    );
    this.panelElement = null;
    this.init();
  }

  init() {
    this.createUI();
    this.bindEvents();
    this.renderBookmarksList();
  }

  createUI() {
    const panel = document.createElement('div');
    panel.id = 'bookmarks-panel';
    panel.className = 'bookmarks-panel glass-panel hidden';
    panel.innerHTML = `
      <div class="bookmarks-header">
        <span class="bookmarks-title">📌 Saved Viewpoints</span>
        <button id="bookmarks-close" class="btn-chip" style="padding: 2px 8px;">✕</button>
      </div>
      <div class="bookmarks-add-row">
        <input type="text" id="bookmark-name-input" placeholder="Viewpoint label..." class="anim-select" style="flex: 1; min-width: 0;">
        <button id="bookmark-save-btn" class="btn-chip" style="background: rgba(45, 212, 191, 0.2); color: var(--accent-primary);">Save Current</button>
      </div>
      <ul id="bookmarks-list" class="bookmarks-list"></ul>
    `;

    const style = document.createElement('style');
    style.textContent = `
      .bookmarks-panel {
        position: absolute;
        top: 80px;
        right: 24px;
        z-index: 60;
        padding: 16px;
        width: 300px;
        max-height: 400px;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .bookmarks-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        border-bottom: 1px solid var(--border-color);
        padding-bottom: 8px;
      }
      .bookmarks-title {
        font-weight: 600;
        font-size: 0.95rem;
        color: var(--accent-primary);
      }
      .bookmarks-add-row {
        display: flex;
        gap: 8px;
      }
      .bookmarks-list {
        list-style: none;
        overflow-y: auto;
        max-height: 240px;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .bookmark-item {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 6px 10px;
        background: rgba(255, 255, 255, 0.04);
        border: 1px solid var(--border-color);
        border-radius: 6px;
        cursor: pointer;
        transition: all 0.2s;
        font-size: 0.85rem;
      }
      .bookmark-item:hover {
        background: rgba(45, 212, 191, 0.12);
        border-color: var(--accent-primary);
      }
      .bookmark-name {
        flex: 1;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .bookmark-del {
        color: var(--text-muted);
        padding: 2px 6px;
        border-radius: 4px;
        border: none;
        background: transparent;
        cursor: pointer;
      }
      .bookmark-del:hover {
        color: var(--accent-danger);
      }
      .bookmark-empty {
        text-align: center;
        color: var(--text-muted);
        font-size: 0.8rem;
        padding: 16px 0;
      }
    `;

    document.head.appendChild(style);
    viewer.container.appendChild(panel);
    this.panelElement = panel;
  }

  bindEvents() {
    const btn = document.getElementById('tb-bookmarks');
    if (btn) {
      btn.addEventListener('click', () => this.toggle());
    }

    const closeBtn = document.getElementById('bookmarks-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => this.toggle(false));
    }

    const saveBtn = document.getElementById('bookmark-save-btn');
    const nameInput = document.getElementById('bookmark-name-input');
    if (saveBtn) {
      const submitBookmark = () => {
        const name = (nameInput && nameInput.value.trim()) ? nameInput.value.trim() : `View ${this.bookmarks.length + 1}`;
        this.saveCurrentView(name);
        if (nameInput) nameInput.value = '';
      };
      saveBtn.addEventListener('click', submitBookmark);
      if (nameInput) {
        nameInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            submitBookmark();
          }
        });
      }
    }
  }

  toggle(visible) {
    if (this.panelElement) {
      const isHidden = this.panelElement.classList.contains('hidden');
      const show = visible !== undefined ? visible : isHidden;
      this.panelElement.classList.toggle('hidden', !show);
      const btn = document.getElementById('tb-bookmarks');
      if (btn) btn.classList.toggle('active', show);
    }
  }

  saveCurrentView(name) {
    const pos = viewer.camera.position.clone();
    const target = viewer.controls.target.clone();
    const up = viewer.camera.up.clone();

    const bookmark = {
      id: 'bm_' + Date.now(),
      name,
      pos: { x: pos.x, y: pos.y, z: pos.z },
      target: { x: target.x, y: target.y, z: target.z },
      up: { x: up.x, y: up.y, z: up.z }
    };

    this.bookmarks.push(bookmark);
    localStorage.setItem('aeroview-bookmarks', JSON.stringify(this.bookmarks));
    this.renderBookmarksList();
  }

  deleteBookmark(id, e) {
    if (e) e.stopPropagation();
    this.bookmarks = this.bookmarks.filter(b => b.id !== id);
    localStorage.setItem('aeroview-bookmarks', JSON.stringify(this.bookmarks));
    this.renderBookmarksList();
  }

  applyBookmark(bm) {
    const targetPos = new THREE.Vector3(bm.pos.x, bm.pos.y, bm.pos.z);
    const targetLook = new THREE.Vector3(bm.target.x, bm.target.y, bm.target.z);
    const targetUp = new THREE.Vector3(bm.up.x, bm.up.y, bm.up.z);
    viewer.animateCamera(targetPos, targetLook, targetUp, 450);
  }

  renderBookmarksList() {
    const list = document.getElementById('bookmarks-list');
    if (!list) return;

    list.innerHTML = '';
    if (this.bookmarks.length === 0) {
      list.innerHTML = '<li class="bookmark-empty">No saved viewpoints yet</li>';
      return;
    }

    this.bookmarks.forEach(bm => {
      const li = document.createElement('li');
      li.className = 'bookmark-item';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'bookmark-name';
      nameSpan.textContent = `🔍 ${bm.name}`;

      const delBtn = document.createElement('button');
      delBtn.className = 'bookmark-del';
      delBtn.title = 'Delete';
      delBtn.textContent = '✕';

      li.appendChild(nameSpan);
      li.appendChild(delBtn);

      li.addEventListener('click', () => this.applyBookmark(bm));
      delBtn.addEventListener('click', (e) => this.deleteBookmark(bm.id, e));

      list.appendChild(li);
    });
  }
}

const bookmarksInstance = new ViewpointBookmarks();
window.bookmarksInstance = bookmarksInstance;
export default bookmarksInstance;
