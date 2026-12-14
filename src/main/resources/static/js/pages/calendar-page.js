(() => {
    const page = document.getElementById('calendar-page');
    if (!page) return;

    const role = page.dataset.role || null;
    const memberId = page.dataset.memberId || null;
    let kindergartenId = page.dataset.kindergartenId || null;

    const startDateInput = document.getElementById('startDate');
    const endDateInput = document.getElementById('endDate');
    const scopeSelect = document.getElementById('scopeType');
    const classroomSelect = document.getElementById('classroomId');
    const todayBtn = document.getElementById('todayBtn');
    const createEventBtn = document.getElementById('createEventBtn');

    const modal = document.getElementById('eventModal');
    const eventForm = document.getElementById('eventForm');
    const eventScope = document.getElementById('eventScope');
    const eventClassroomWrap = document.getElementById('eventClassroomWrap');
    const eventClassroom = document.getElementById('eventClassroom');
    const eventFormError = document.getElementById('eventFormError');
    const eventSubmitBtn = document.getElementById('eventSubmitBtn');
    const field = (id) => document.getElementById(id);

    const SCOPE_LABELS = { KINDERGARTEN: '유치원 전체', CLASSROOM: '반', PERSONAL: '개인' };

    const toDateString = (date) => window.AppTime.todayInputValue(date);

    const setDefaultRange = () => {
        const parts = new Intl.DateTimeFormat('en-US', {
            timeZone: window.AppTime.timeZone, year: 'numeric', month: 'numeric'
        }).formatToParts(new Date()).reduce((result, part) => {
            result[part.type] = Number(part.value);
            return result;
        }, {});
        startDateInput.value = toDateString(new Date(Date.UTC(parts.year, parts.month - 1, 1, 12)));
        endDateInput.value = toDateString(new Date(Date.UTC(parts.year, parts.month, 0, 12)));
    };

    const triggerReload = () => window.htmx?.trigger(document.body, 'calendar-filters-changed');

    const ensureKindergartenId = async () => {
        if (kindergartenId) return kindergartenId;
        const me = await window.Api.get('/api/v1/members/me').catch(() => null);
        kindergartenId = me?.kindergartenId || null;
        return kindergartenId;
    };

    const loadClassrooms = async () => {
        try {
            if (role === 'PARENT') {
                const kids = (await window.Api.get('/api/v1/kids/my-kids')) || [];
                const unique = new Map();
                kids.forEach((kid) => {
                    if (kid.classroomId && !unique.has(kid.classroomId)) {
                        unique.set(kid.classroomId, { id: kid.classroomId, name: kid.classroomName });
                    }
                });
                return Array.from(unique.values());
            }

            const id = await ensureKindergartenId();
            if (!id) return [];
            const classrooms = (await window.Api.get('/api/v1/classrooms', { kindergartenId: id })) || [];
            if (role === 'TEACHER' && memberId) {
                return classrooms.filter((classroom) => String(classroom.teacherId) === String(memberId));
            }
            return classrooms;
        } catch (error) {
            window.Toast.error(error.message || '반 목록을 불러오지 못했습니다.');
            return [];
        }
    };

    const fillOptions = (select, items, placeholder) => {
        select.replaceChildren();
        if (placeholder !== undefined) select.add(new Option(placeholder, ''));
        items.forEach((item) => select.add(new Option(item.label ?? item.name, item.value ?? item.id)));
    };

    const populateClassroomFilter = async () => {
        fillOptions(classroomSelect, await loadClassrooms(), '전체');
        classroomSelect.disabled = scopeSelect.value !== 'CLASSROOM';
    };

    const removeParentOnlyScopes = () => {
        if (role !== 'PARENT') return;
        Array.from(scopeSelect.options)
            .filter((option) => option.value === 'KINDERGARTEN')
            .forEach((option) => option.remove());
    };

    const normalizeScopeForCreate = (scope) => {
        if (role === 'PARENT') return 'PERSONAL';
        if (role === 'TEACHER' && scope === 'KINDERGARTEN') return 'CLASSROOM';
        return scope;
    };

    const scopeOptionsForRole = () => {
        const scopes = role === 'PRINCIPAL'
            ? ['KINDERGARTEN', 'PERSONAL']
            : role === 'TEACHER' ? ['CLASSROOM', 'PERSONAL'] : ['PERSONAL'];
        return scopes.map((value) => ({ value, label: SCOPE_LABELS[value] }));
    };

    /* ---------- 일정 등록 모달 ---------- */
    let lastFocused = null;

    const showFormError = (message) => {
        eventFormError.textContent = message || '';
        eventFormError.classList.toggle('hidden', !message);
    };

    const toggleEventClassroom = () => {
        eventClassroomWrap.classList.toggle('hidden', eventScope.value !== 'CLASSROOM');
    };

    const openModal = async () => {
        lastFocused = document.activeElement;
        eventForm.reset();
        showFormError('');
        fillOptions(eventScope, scopeOptionsForRole());
        fillOptions(eventClassroom, await loadClassrooms());
        toggleEventClassroom();
        modal.classList.remove('hidden');
        field('eventTitle').focus();
    };

    const closeModal = () => {
        modal.classList.add('hidden');
        lastFocused?.focus?.();
    };

    const readEventForm = () => {
        const scope = normalizeScopeForCreate(eventScope.value);
        const title = field('eventTitle').value.trim();
        const start = field('eventStart').value;
        const end = field('eventEnd').value;
        const location = field('eventLocation').value.trim();
        const description = field('eventDescription').value.trim();

        if (!title) return { error: '제목을 입력해 주세요.', focus: 'eventTitle' };
        if (!start || !end) return { error: '시작/종료 일시는 필수입니다.', focus: start ? 'eventEnd' : 'eventStart' };
        if (scope === 'CLASSROOM' && !eventClassroom.value) return { error: '반을 선택해 주세요.', focus: 'eventClassroom' };

        return {
            value: {
                scopeType: scope,
                classroomId: scope === 'CLASSROOM' ? Number(eventClassroom.value) : null,
                title,
                description: description || null,
                startDateTime: start,
                endDateTime: end,
                eventType: field('eventType').value,
                isAllDay: field('eventAllDay').checked,
                location: location || null,
                repeatType: field('eventRepeat').value,
                repeatEndDate: field('eventRepeatEnd').value || null
            }
        };
    };

    eventScope.addEventListener('change', toggleEventClassroom);
    createEventBtn?.addEventListener('click', openModal);
    modal.querySelectorAll('[data-event-modal-close]').forEach((button) => button.addEventListener('click', closeModal));
    modal.addEventListener('click', (event) => {
        if (event.target === modal) closeModal();
    });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !modal.classList.contains('hidden')) closeModal();
    });

    eventForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const { value, error, focus } = readEventForm();
        if (error) {
            showFormError(error);
            if (focus) field(focus)?.focus();
            return;
        }

        showFormError('');
        eventSubmitBtn.disabled = true;
        try {
            await window.Api.post('/api/v1/calendar/events', value);
            closeModal();
            window.Toast.success('일정을 등록했습니다.');
            triggerReload();
        } catch (requestError) {
            showFormError(requestError.message || '일정 등록에 실패했습니다.');
        } finally {
            eventSubmitBtn.disabled = false;
        }
    });

    /* ---------- 필터 ---------- */
    scopeSelect.addEventListener('change', () => {
        classroomSelect.disabled = scopeSelect.value !== 'CLASSROOM';
        if (scopeSelect.value !== 'CLASSROOM') classroomSelect.value = '';
        triggerReload();
    });
    startDateInput.addEventListener('change', triggerReload);
    endDateInput.addEventListener('change', triggerReload);
    classroomSelect.addEventListener('change', triggerReload);

    todayBtn.addEventListener('click', () => {
        const today = toDateString(new Date());
        startDateInput.value = today;
        endDateInput.value = today;
        triggerReload();
    });

    document.body.addEventListener('htmx:responseError', (event) => {
        if (!(event.detail?.pathInfo?.requestPath || '').includes('/calendar/list')) return;
        const list = document.getElementById('calendar-list');
        if (list) {
            list.setAttribute('aria-busy', 'false');
            list.innerHTML = '<div class="empty-state"><p class="empty-state-title">일정을 불러오지 못했습니다</p>'
                + '<p class="empty-state-description">조회 조건을 확인한 뒤 다시 시도해 주세요.</p></div>';
        }
    });

    const initialize = async () => {
        setDefaultRange();
        removeParentOnlyScopes();
        await populateClassroomFilter();
        triggerReload();
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initialize, { once: true });
    } else {
        initialize();
    }
})();
