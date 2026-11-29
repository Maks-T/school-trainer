// Переключатель темы: системная / светлая / тёмная.
// Подключается в <head> до style.css, чтобы тема выставилась до первой отрисовки.
// Выбор хранится в localStorage ('system' | 'light' | 'dark'), по умолчанию системная.
(function () {
    const KEY = 'school-trainer-theme';
    const MODES = [
        { id: 'system', icon: '🖥️', title: 'Как в системе' },
        { id: 'light', icon: '☀️', title: 'Светлая тема' },
        { id: 'dark', icon: '🌙', title: 'Тёмная тема' }
    ];
    const root = document.documentElement;
    const media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

    function savedMode() {
        try { const v = localStorage.getItem(KEY); return MODES.some(m => m.id === v) ? v : 'system'; } catch (e) { return 'system'; }
    }
    function effective(mode) {
        return mode === 'system' ? (media && media.matches ? 'dark' : 'light') : mode;
    }

    window.isDarkTheme = () => root.getAttribute('data-theme') === 'dark';
    window.getThemeMode = savedMode;

    function apply(mode, announce) {
        const theme = effective(mode);
        const changed = root.getAttribute('data-theme') !== theme;
        root.setAttribute('data-theme', theme);
        root.setAttribute('data-theme-mode', mode);
        document.querySelectorAll('#theme-switch button').forEach(b => {
            const on = b.dataset.mode === mode;
            b.classList.toggle('active', on);
            b.setAttribute('aria-pressed', String(on));
        });
        if (announce && changed) document.dispatchEvent(new CustomEvent('themechange', { detail: { theme, mode } }));
    }

    window.setThemeMode = function (mode) {
        if (!MODES.some(m => m.id === mode)) return;
        try { localStorage.setItem(KEY, mode); } catch (e) { /* без сохранения */ }
        apply(mode, true);
    };

    apply(savedMode(), false);

    if (media && media.addEventListener) {
        media.addEventListener('change', () => { if (savedMode() === 'system') apply('system', true); });
    }

    document.addEventListener('DOMContentLoaded', () => {
        const box = document.createElement('div');
        box.id = 'theme-switch';
        box.className = 'theme-switch';
        box.setAttribute('role', 'group');
        box.setAttribute('aria-label', 'Тема оформления');
        MODES.forEach(m => {
            const b = document.createElement('button');
            b.type = 'button';
            b.dataset.mode = m.id;
            b.textContent = m.icon;
            b.title = m.title;
            b.setAttribute('aria-label', m.title);
            b.onclick = () => setThemeMode(m.id);
            box.appendChild(b);
        });
        const bar = document.createElement('div');
        bar.className = 'theme-bar';
        bar.appendChild(box);
        document.body.prepend(bar);
        apply(savedMode(), false);
    });
})();
