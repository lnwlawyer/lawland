// Shared UI enhancements for LawLand Admin pages (Phase 3):
// 1. Syncs theme (including dark mode) from the main app's saved preference.
// 2. Surfaces #status / #auditStatus changes in a non-blocking floating toast.
export function initAdminUiEnhancements() {
  try {
    const savedTheme = localStorage.getItem('document_system_theme');
    if (savedTheme) {
      document.documentElement.dataset.theme = savedTheme;
    }
  } catch {
    // Ignore storage access errors in restricted contexts.
  }

  const toast = document.createElement('div');
  toast.className = 'admin-toast';
  toast.setAttribute('aria-live', 'polite');
  document.body.appendChild(toast);

  let hideTimer = null;
  let lastMessage = '';
  const showToast = (text) => {
    const clean = String(text || '').trim();
    if (!clean || clean === lastMessage) return;
    lastMessage = clean;
    toast.textContent = clean;
    toast.classList.add('show');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => toast.classList.remove('show'), 3600);
  };

  for (const id of ['status', 'auditStatus']) {
    const target = document.getElementById(id);
    if (!target) continue;
    const observer = new MutationObserver(() => showToast(target.textContent));
    observer.observe(target, { childList: true, characterData: true, subtree: true });
  }
}

initAdminUiEnhancements();

// Phase F: Unified Admin Quick Theme Toggle & Ctrl+S Save Shortcut
function wireAdminUxEnhancements() {
  const nav = document.querySelector('.admin-nav');
  if (nav && !document.getElementById('adminQuickThemeBtn')) {
    const btn = document.createElement('button');
    btn.id = 'adminQuickThemeBtn';
    btn.type = 'button';
    btn.className = 'admin-theme-toggle';
    const syncLabel = () => {
      const dark = document.documentElement.getAttribute('data-theme') === 'dark';
      btn.textContent = dark ? 'โหมดสว่าง' : 'โหมดมืด';
      btn.setAttribute('aria-pressed', String(dark));
    };
    syncLabel();
    btn.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'mint' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('theme', next); } catch {}
      syncLabel();
    });
    nav.append(btn);
  }

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      const form = document.querySelector('section:not([hidden]) form');
      if (form) {
        e.preventDefault();
        if (typeof form.requestSubmit === 'function') form.requestSubmit();
      }
    }
  });
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', wireAdminUxEnhancements);
} else {
  wireAdminUxEnhancements();
}


// Phase AC: Clear Admin Console Separation Banner on dedicated admin-*.html pages
function mountAdminConsoleBanner() {
  document.body.classList.add('admin-console-mode');
  document.documentElement.dataset.workspace = 'admin';
  if (document.getElementById('adminConsoleBanner')) return;
  const banner = document.createElement('div');
  banner.id = 'adminConsoleBanner';
  banner.className = 'admin-console-banner';
  banner.innerHTML = '<div class="admin-console-brand"><span>🛡️ LawLand Admin Console</span><span class="admin-console-pill">พื้นที่ผู้ดูแลระบบ</span></div>'
    + '<a class="admin-console-return" href="./index.html">← กลับหน้าผู้ใช้งาน</a>';
  document.body.prepend(banner);
}
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountAdminConsoleBanner);
  else mountAdminConsoleBanner();
}
