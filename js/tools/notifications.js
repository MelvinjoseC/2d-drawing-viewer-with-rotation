// js/tools/notifications.js
/**
 * Non-blocking glassmorphic toast notification manager.
 */
class ToastNotificationManager {
  constructor() {
    this.container = null;
    this.init();
  }

  init() {
    if (typeof document === 'undefined') return;
    const style = document.createElement('style');
    style.textContent = `
      .toast-stack {
        position: fixed;
        bottom: 24px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 400;
        display: flex;
        flex-direction: column;
        gap: 8px;
        align-items: center;
        pointer-events: none;
        max-width: min(92vw, 440px);
      }
      .toast-item {
        pointer-events: auto;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 16px;
        border-radius: 12px;
        background: rgba(15, 23, 42, 0.92);
        backdrop-filter: blur(12px);
        border: 1px solid var(--border-color);
        color: var(--text-primary);
        font-size: 0.85rem;
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45);
        animation: toastIn 0.2s ease-out;
      }
      .toast-item.info { border-color: rgba(56, 189, 248, 0.6); }
      .toast-item.success { border-color: rgba(45, 212, 191, 0.7); }
      .toast-item.warning { border-color: rgba(245, 158, 11, 0.7); }
      .toast-item.error { border-color: rgba(244, 63, 94, 0.75); }
      .toast-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        flex-shrink: 0;
      }
      .toast-item.info .toast-dot { background: #38bdf8; }
      .toast-item.success .toast-dot { background: #2dd4bf; }
      .toast-item.warning .toast-dot { background: #f59e0b; }
      .toast-item.error .toast-dot { background: #f43f5e; }
      .toast-close {
        background: none;
        border: none;
        color: var(--text-muted);
        cursor: pointer;
        font-size: 1rem;
        line-height: 1;
        margin-left: 4px;
      }
      @keyframes toastIn {
        from { opacity: 0; transform: translateY(10px); }
        to { opacity: 1; transform: translateY(0); }
      }
    `;
    document.head.appendChild(style);

    const container = document.createElement('div');
    container.id = 'toast-stack';
    container.className = 'toast-stack';
    container.setAttribute('aria-live', 'polite');
    document.body.appendChild(container);
    this.container = container;
  }

  show(message, type = 'info', durationMs = 3400) {
    if (!this.container) return;
    const validType = ['info', 'success', 'warning', 'error'].includes(type) ? type : 'info';

    const item = document.createElement('div');
    item.className = `toast-item ${validType}`;

    const dot = document.createElement('span');
    dot.className = 'toast-dot';

    const text = document.createElement('span');
    text.textContent = String(message || '');

    const closeBtn = document.createElement('button');
    closeBtn.className = 'toast-close';
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Dismiss notification');
    closeBtn.textContent = '×';

    const removeItem = () => {
      if (item.parentNode) item.parentNode.removeChild(item);
    };
    closeBtn.addEventListener('click', removeItem);

    item.appendChild(dot);
    item.appendChild(text);
    item.appendChild(closeBtn);
    this.container.appendChild(item);

    // Keep stack bounded
    while (this.container.children.length > 4) {
      this.container.removeChild(this.container.firstChild);
    }

    if (durationMs > 0) {
      setTimeout(removeItem, durationMs);
    }
  }
}

const notifications = new ToastNotificationManager();
export function notify(message, type = 'info', durationMs = 3400) {
  notifications.show(message, type, durationMs);
}
if (typeof window !== 'undefined') {
  window.notify = notify;
}
export default notifications;
