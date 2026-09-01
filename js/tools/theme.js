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
          '--text-primary': '#f8fafc',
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
          '--text-primary': '#f0f9ff',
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
          '--text-primary': '#0f172a',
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
          '--text-primary': '#faf5ff',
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
          '--text-primary': '#f4f4f5',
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

    // 2. Re-create Grid with new theme colors
    if (viewer.grid && viewer.helpersGroup) {
      const visible = viewer.grid.visible;
      viewer.helpersGroup.remove(viewer.grid);
      if (viewer.grid.geometry) viewer.grid.geometry.dispose();
      if (viewer.grid.material) viewer.grid.material.dispose();

      viewer.grid = new THREE.GridHelper(50, 50, theme.gridPrimary, theme.gridSecondary);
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
