// js/tools/theme.js
import * as THREE from 'three';
import viewer from '../viewer.js';

class ThemeManager {
  constructor() {
    this.currentTheme = localStorage.getItem('aeroview-theme') || 'dark';
    this.themes = {
      dark: {
        name: 'Dark Studio',
        bg: '#080c10',
        gridPrimary: '#2dd4bf',
        gridSecondary: '#1e293b',
        accent: '#2dd4bf',
        cssVars: {
          '--bg-primary': '#080c10',
          '--bg-secondary': 'rgba(15, 22, 33, 0.7)',
          '--bg-tertiary': 'rgba(30, 41, 59, 0.4)',
          '--border-color': 'rgba(255, 255, 255, 0.08)',
          '--text-primary': '#f8fafc',
          '--text-secondary': '#94a3b8',
          '--accent-primary': '#2dd4bf'
        }
      },
      blueprint: {
        name: 'CAD Blueprint',
        bg: '#0a192f',
        gridPrimary: '#38bdf8',
        gridSecondary: '#1e3a8a',
        accent: '#38bdf8',
        cssVars: {
          '--bg-primary': '#0a192f',
          '--bg-secondary': 'rgba(10, 25, 47, 0.78)',
          '--bg-tertiary': 'rgba(30, 58, 138, 0.35)',
          '--border-color': 'rgba(56, 189, 248, 0.18)',
          '--text-primary': '#f0f9ff',
          '--text-secondary': '#bae6fd',
          '--accent-primary': '#38bdf8'
        }
      },
      light: {
        name: 'Studio Light (Platinum)',
        bg: '#f1f5f9',
        gridPrimary: '#0f172a',
        gridSecondary: '#cbd5e1',
        accent: '#0284c7',
        cssVars: {
          '--bg-primary': '#f1f5f9',
          '--bg-secondary': 'rgba(255, 255, 255, 0.85)',
          '--bg-tertiary': 'rgba(226, 232, 240, 0.7)',
          '--border-color': 'rgba(15, 23, 42, 0.12)',
          '--text-primary': '#0f172a',
          '--text-secondary': '#475569',
          '--accent-primary': '#0284c7'
        }
      },
      neon: {
        name: 'Cyberpunk Neon',
        bg: '#0b0714',
        gridPrimary: '#ec4899',
        gridSecondary: '#581c87',
        accent: '#ec4899',
        cssVars: {
          '--bg-primary': '#0b0714',
          '--bg-secondary': 'rgba(17, 10, 32, 0.78)',
          '--bg-tertiary': 'rgba(88, 28, 135, 0.35)',
          '--border-color': 'rgba(236, 72, 153, 0.2)',
          '--text-primary': '#faf5ff',
          '--text-secondary': '#e9d5ff',
          '--accent-primary': '#ec4899'
        }
      },
      stealth: {
        name: 'Monochrome Stealth',
        bg: '#000000',
        gridPrimary: '#52525b',
        gridSecondary: '#27272a',
        accent: '#e4e4e7',
        cssVars: {
          '--bg-primary': '#000000',
          '--bg-secondary': 'rgba(18, 18, 20, 0.82)',
          '--bg-tertiary': 'rgba(39, 39, 42, 0.5)',
          '--border-color': 'rgba(255, 255, 255, 0.1)',
          '--text-primary': '#f4f4f5',
          '--text-secondary': '#a1a1aa',
          '--accent-primary': '#e4e4e7'
        }
      }
    };

    this.init();
  }

  init() {
    this.createUI();
    this.applyTheme(this.currentTheme, false);
  }

  createUI() {
    const toolbar = document.querySelector('.toolbar');
    const lightWrapper = document.getElementById('tb-light')?.closest('.dropdown-wrapper');

    const themeWrapper = document.createElement('div');
    themeWrapper.className = 'dropdown-wrapper';
    themeWrapper.innerHTML = `
      <button id="tb-theme" class="tb-btn" title="Workspace Environment Theme">
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2a7 7 0 1 0 10 10"/></svg>
      </button>
      <div class="dropdown-content glass-panel">
        <a href="#" class="theme-preset-item" data-theme="dark">Dark Studio (Default)</a>
        <a href="#" class="theme-preset-item" data-theme="blueprint">CAD Blueprint Blue</a>
        <a href="#" class="theme-preset-item" data-theme="light">Studio Light (Platinum)</a>
        <a href="#" class="theme-preset-item" data-theme="neon">Cyberpunk Neon</a>
        <a href="#" class="theme-preset-item" data-theme="stealth">Monochrome Stealth</a>
      </div>
    `;

    if (lightWrapper) {
      toolbar.insertBefore(themeWrapper, lightWrapper);
    } else {
      toolbar.appendChild(themeWrapper);
    }

    // Events
    themeWrapper.querySelectorAll('.theme-preset-item').forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const themeKey = link.dataset.theme;
        this.applyTheme(themeKey, true);
      });
    });
  }

  applyTheme(themeKey, save = true) {
    const theme = this.themes[themeKey] || this.themes.dark;
    this.currentTheme = themeKey;

    if (save) {
      localStorage.setItem('aeroview-theme', themeKey);
    }

    // 1. Update Three.js Background
    if (viewer.scene) {
      viewer.scene.background = new THREE.Color(theme.bg);
    }

    // 2. Re-create Grid with new theme colors while preserving GridSettings size/divisions
    if (viewer.grid && viewer.helpersGroup) {
      const visible = viewer.grid.visible;
      viewer.helpersGroup.remove(viewer.grid);
      if (viewer.grid.geometry) viewer.grid.geometry.dispose();
      if (viewer.grid.material) {
        if (Array.isArray(viewer.grid.material)) viewer.grid.material.forEach(m => m.dispose());
        else viewer.grid.material.dispose();
      }

      const gridSize = window.gridSettingsInstance?.size || 50;
      const gridDivs = window.gridSettingsInstance?.divisions || 50;
      viewer.grid = new THREE.GridHelper(gridSize, gridDivs, theme.gridPrimary, theme.gridSecondary);
      viewer.grid.position.y = -0.01;
      viewer.grid.visible = visible;
      viewer.helpersGroup.add(viewer.grid);
    }

    // 3. Update CSS Variables
    const root = document.documentElement;
    Object.entries(theme.cssVars).forEach(([key, val]) => {
      root.style.setProperty(key, val);
    });

    // 4. Update dropdown active item
    document.querySelectorAll('.theme-preset-item').forEach(link => {
      link.classList.toggle('active', link.dataset.theme === themeKey);
    });
  }
}

const themeInstance = new ThemeManager();
window.themeInstance = themeInstance;
export default themeInstance;
