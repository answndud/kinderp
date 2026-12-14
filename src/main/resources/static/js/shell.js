/**
 * 앱 셸: 모바일 사이드바, 사용자 메뉴, 알림 패널.
 * 패널은 하나만 열리고, 바깥 클릭이나 Esc로 닫힌다.
 */
(() => {
    const sidebar = document.getElementById('appSidebar');
    const backdrop = document.getElementById('appSidebarBackdrop');
    const sidebarToggle = document.getElementById('sidebarToggle');

    const panels = [
        { button: document.getElementById('headerUserBtn'), panel: document.getElementById('headerUserPanel') },
        {
            button: document.getElementById('headerNotificationBtn'),
            panel: document.getElementById('headerNotificationPanel'),
            onOpen: () => window.Notifications?.refresh()
        }
    ].filter(({ button, panel }) => button && panel);

    function setSidebar(open) {
        if (!sidebar) return;
        sidebar.dataset.open = String(open);
        backdrop?.classList.toggle('hidden', !open);
        sidebarToggle?.setAttribute('aria-expanded', String(open));
        sidebarToggle?.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
    }

    function closePanels(except) {
        panels.forEach((entry) => {
            if (entry === except) return;
            entry.panel.classList.add('hidden');
            entry.button.setAttribute('aria-expanded', 'false');
        });
    }

    sidebarToggle?.addEventListener('click', () => setSidebar(sidebar?.dataset.open !== 'true'));
    backdrop?.addEventListener('click', () => setSidebar(false));

    panels.forEach((entry) => {
        entry.button.addEventListener('click', (event) => {
            event.stopPropagation();
            const willOpen = entry.panel.classList.contains('hidden');
            closePanels(entry);
            entry.panel.classList.toggle('hidden', !willOpen);
            entry.button.setAttribute('aria-expanded', String(willOpen));
            if (willOpen) entry.onOpen?.();
        });
    });

    document.addEventListener('click', (event) => {
        panels.forEach((entry) => {
            if (!entry.panel.contains(event.target) && !entry.button.contains(event.target)) {
                entry.panel.classList.add('hidden');
                entry.button.setAttribute('aria-expanded', 'false');
            }
        });
    });

    document.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;
        closePanels();
        setSidebar(false);
    });
})();
