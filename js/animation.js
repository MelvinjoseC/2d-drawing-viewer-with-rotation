// js/animation.js
import viewer from './viewer.js';

class AnimationController {
  constructor() {
    this.playBtn = null;
    this.timelineSlider = null;
    this.speedSelector = null;
    this.clipSelector = null;
    this.timeIndicator = null;
    
    this.activeMixer = null;
    this.activeAction = null;
    this.animations = [];
    this.isPlaying = true;
    this.speed = 1.0;
    
    this.init();
  }

  init() {
    this.createUI();
    this.bindEvents();
    
    // Listen for model loading events
    window.addEventListener('model-animations-ready', (e) => {
      this.setupAnimations(e.detail.names);
    });

    window.addEventListener('model-cleared', () => {
      this.resetAnimations();
    });
    
    // Run update loop for timeline slider
    this.updateTimeline();
  }

  createUI() {
    // Inject the animation bar into the DOM if it doesn't exist
    let bar = document.getElementById('animation-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'animation-bar';
      bar.className = 'animation-bar glass-panel hidden';
      bar.innerHTML = `
        <div class="animation-controls">
          <button id="anim-play-pause" class="anim-btn" title="Play/Pause">
            <svg class="play-icon hidden" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>
            <svg class="pause-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
          </button>
          
          <select id="anim-clip-select" class="anim-select"></select>
          
          <div class="timeline-container">
            <input type="range" id="anim-timeline" min="0" max="100" value="0" class="timeline-slider">
            <span id="anim-time-display" class="time-display">0:00 / 0:00</span>
          </div>
          
          <select id="anim-speed" class="anim-select speed-select">
            <option value="0.25">0.25x</option>
            <option value="0.5">0.5x</option>
            <option value="1" selected>1.0x</option>
            <option value="1.5">1.5x</option>
            <option value="2">2.0x</option>
          </select>
        </div>
      `;
      document.body.appendChild(bar);
    }
    
    this.container = bar;
    this.playBtn = document.getElementById('anim-play-pause');
    this.timelineSlider = document.getElementById('anim-timeline');
    this.speedSelector = document.getElementById('anim-speed');
    this.clipSelector = document.getElementById('anim-clip-select');
    this.timeIndicator = document.getElementById('anim-time-display');
  }

  bindEvents() {
    this.playBtn.addEventListener('click', () => this.togglePlay());
    this.timelineSlider.addEventListener('input', (e) => this.scrub(e.target.value));
    this.speedSelector.addEventListener('change', (e) => this.changeSpeed(parseFloat(e.target.value)));
    this.clipSelector.addEventListener('change', (e) => this.selectClip(parseInt(e.target.value)));
  }

  setupAnimations(clipNames) {
    if (!viewer.currentModel || !viewer.currentModel.userData.animations) return;
    
    this.activeMixer = viewer.currentModel.userData.mixer;
    this.activeAction = viewer.currentModel.userData.activeAction;
    this.animations = viewer.currentModel.userData.animations;
    
    // Populate Clip dropdown
    this.clipSelector.innerHTML = '';
    clipNames.forEach((name, idx) => {
      const opt = document.createElement('option');
      opt.value = idx;
      opt.textContent = name;
      this.clipSelector.appendChild(opt);
    });
    
    this.isPlaying = true;
    this.updatePlayStateUI();
    this.speed = 1.0;
    this.speedSelector.value = '1';
    if (this.activeMixer) this.activeMixer.timeScale = 1.0;
    
    // Show panel
    this.container.classList.remove('hidden');
  }

  resetAnimations() {
    this.activeMixer = null;
    this.activeAction = null;
    this.animations = [];
    this.isPlaying = false;
    if (this.clipSelector) this.clipSelector.innerHTML = '';
    if (this.timelineSlider) this.timelineSlider.value = 0;
    if (this.timeIndicator) this.timeIndicator.textContent = '0:00 / 0:00';
    if (this.container) this.container.classList.add('hidden');
  }

  togglePlay() {
    if (!this.activeAction) return;
    this.isPlaying = !this.isPlaying;
    if (this.isPlaying) {
      this.activeAction.paused = false;
      if (this.activeMixer) this.activeMixer.timeScale = this.speed;
    } else {
      this.activeAction.paused = true;
      if (this.activeMixer) this.activeMixer.timeScale = 0;
    }
    this.updatePlayStateUI();
  }

  updatePlayStateUI() {
    const playIcon = this.playBtn.querySelector('.play-icon');
    const pauseIcon = this.playBtn.querySelector('.pause-icon');
    if (this.isPlaying) {
      playIcon.classList.add('hidden');
      pauseIcon.classList.remove('hidden');
    } else {
      playIcon.classList.remove('hidden');
      pauseIcon.classList.add('hidden');
    }
  }

  changeSpeed(speed) {
    this.speed = speed;
    if (this.activeMixer && this.isPlaying) {
      this.activeMixer.timeScale = speed;
    }
  }

  selectClip(index) {
    if (!this.activeMixer || !this.animations[index]) return;
    
    const newClip = this.animations[index];
    const newAction = this.activeMixer.clipAction(newClip);
    
    if (this.activeAction) {
      this.activeAction.fadeOut(0.3);
    }
    
    this.activeAction = newAction;
    viewer.currentModel.userData.activeAction = newAction;
    
    newAction.reset();
    newAction.fadeIn(0.3);
    newAction.play();
    
    this.isPlaying = true;
    this.updatePlayStateUI();
    if (this.activeMixer) this.activeMixer.timeScale = this.speed;
  }

  scrub(percentage) {
    if (!this.activeAction) return;
    const clip = this.activeAction.getClip();
    const duration = clip.duration;
    const targetTime = (percentage / 100) * duration;
    
    this.activeAction.time = targetTime;
    
    // Force immediate update of mixer
    if (this.activeMixer) {
      this.activeMixer.update(0);
    }
  }

  formatTime(secs) {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  updateTimeline() {
    requestAnimationFrame(() => this.updateTimeline());
    
    if (!this.activeAction || !this.isPlaying) return;
    
    const clip = this.activeAction.getClip();
    const duration = clip.duration || 1;
    const currentTime = this.activeAction.time % duration; // handle loops
    const percent = (currentTime / duration) * 100;
    
    this.timelineSlider.value = percent;
    this.timeIndicator.textContent = `${this.formatTime(currentTime)} / ${this.formatTime(duration)}`;
  }
}

// Export controller class
export default new AnimationController();
