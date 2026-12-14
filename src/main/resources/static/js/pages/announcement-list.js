(() => {
    const updateFilterState = (importantOnly) => {
        document.getElementById('allBtn')?.setAttribute('aria-pressed', String(!importantOnly));
        document.getElementById('importantBtn')?.setAttribute('aria-pressed', String(importantOnly));
    };

    document.body.addEventListener('htmx:afterSwap', (event) => {
        const responseUrl = event.detail?.xhr?.responseURL || '';
        if (!responseUrl.includes('/announcements/list')) return;
        updateFilterState(new URL(responseUrl, window.location.origin).searchParams.get('importantOnly') === 'true');
    });

    document.body.addEventListener('htmx:responseError', (event) => {
        if (!(event.detail?.pathInfo?.requestPath || '').includes('/announcements/list')) return;
        window.Toast?.error('공지사항을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
    });
})();
