(() => {
    const page = document.getElementById('notepad-page');
    const classroomSelect = document.getElementById('filterClassroom');
    const kidSelect = document.getElementById('filterKid');
    const statusElement = document.getElementById('notepadStatus');
    if (!page || !classroomSelect || !kidSelect) return;

    const isParent = page.dataset.role === 'PARENT';
    let kindergartenId = page.dataset.kindergartenId || null;

    const setStatus = (message, isError = false) => {
        if (!statusElement) return;
        statusElement.textContent = message;
        statusElement.classList.toggle('text-red-600', isError);
        statusElement.classList.toggle('text-gray-500', !isError);
    };

    const setOptions = (select, placeholderLabel, items) => {
        select.replaceChildren(new Option(placeholderLabel, ''));
        (items || []).forEach((item) => select.add(new Option(item.name, item.id)));
    };

    const updateListStatus = () => {
        const list = document.getElementById('notepad-list');
        if (!list || list.dataset.loading === 'true') return;
        const itemCount = list.querySelectorAll('a[href^="/notepad/"]').length;
        setStatus(itemCount > 0 ? `${itemCount}개의 알림장을 표시하고 있습니다.` : '조건에 맞는 알림장이 없습니다.');
    };

    const reloadList = () => {
        setStatus('필터를 적용하는 중입니다.');
        window.htmx?.trigger(document.body, 'filters-changed');
    };

    const ensureKindergartenId = async () => {
        if (kindergartenId) return kindergartenId;
        const me = await window.Api.get('/api/v1/members/me');
        kindergartenId = me?.kindergartenId || null;
        return kindergartenId;
    };

    const loadClassrooms = async () => {
        const id = await ensureKindergartenId();
        return id ? window.Api.get('/api/v1/classrooms', { kindergartenId: id }) : [];
    };

    const loadKidsByClassroom = (classroomId) => (classroomId
        ? window.Api.get('/api/v1/kids', { classroomId })
        : Promise.resolve([]));

    const initializeClassroomFilter = async () => {
        try {
            const classrooms = (await loadClassrooms()) || [];
            setOptions(classroomSelect, classrooms.length ? '전체 반' : '등록된 반이 없습니다', classrooms);
            if (!isParent) kidSelect.disabled = true;
        } catch (error) {
            if (!isParent) setStatus('반 목록을 불러오지 못했습니다. 새로고침 후 다시 시도하세요.', true);
        }
    };

    const initializeParentFilters = async () => {
        await initializeClassroomFilter();
        try {
            const kids = (await window.Api.get('/api/v1/kids/my-kids')) || [];
            setOptions(kidSelect, '전체 원생', kids);
            kidSelect.disabled = kids.length === 0;
            if (kids.length > 0) kidSelect.value = kids[0].id;
        } catch (error) {
            setStatus('내 원생 목록을 불러오지 못했습니다. 다시 시도하세요.', true);
        }
        reloadList();
    };

    classroomSelect.addEventListener('change', async () => {
        setOptions(kidSelect, '전체 원생', []);

        if (!isParent) {
            try {
                const kids = (await loadKidsByClassroom(classroomSelect.value)) || [];
                setOptions(kidSelect, '전체 원생', kids);
                kidSelect.disabled = !classroomSelect.value;
            } catch (error) {
                setStatus('원생 목록을 불러오지 못했습니다. 다시 시도하세요.', true);
            }
        }
        reloadList();
    });

    kidSelect.addEventListener('change', reloadList);

    document.body.addEventListener('htmx:afterSettle', () => {
        if (document.getElementById('notepad-list')) updateListStatus();
    });

    document.body.addEventListener('htmx:responseError', (event) => {
        if ((event.detail?.pathInfo?.requestPath || event.detail?.path || '').includes('/notepad')) {
            setStatus('알림장을 불러오지 못했습니다. 네트워크 상태를 확인하세요.', true);
        }
    });

    const initialize = () => (isParent ? initializeParentFilters() : initializeClassroomFilter());
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initialize, { once: true });
    } else {
        initialize();
    }
})();
