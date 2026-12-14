(() => {
    const pageRoot = document.getElementById('kids-page');
    if (!pageRoot) return;

    const { Api, Html, Labels, Toast, UI } = window;
    const isPrincipal = pageRoot.dataset.role === 'PRINCIPAL';
    const pageSize = 8;

    let kindergartenId = Number(pageRoot.dataset.kindergartenId) || null;
    let classroomsCache = [];
    let classroomCounts = {};
    let currentPage = 1;
    let totalPages = 1;
    let changeClassroomKidId = null;

    const element = (id) => document.getElementById(id);

    /* ---------- 모달 ---------- */
    let lastFocused = null;

    function openModal(modal) {
        lastFocused = document.activeElement;
        modal.classList.remove('hidden');
        modal.querySelector('select, input, button:not([data-modal-close])')?.focus();
    }

    function closeModal(modal) {
        modal.classList.add('hidden');
        lastFocused?.focus?.();
    }

    document.querySelectorAll('.modal-backdrop').forEach((modal) => {
        modal.addEventListener('click', (event) => {
            if (event.target === modal || event.target.closest('[data-modal-close]')) closeModal(modal);
        });
    });

    document.addEventListener('keydown', (event) => {
        // SweetAlert 확인창이 위에 떠 있으면 그 창이 먼저 Escape를 처리한다.
        if (event.key !== 'Escape' || document.querySelector('.swal2-container')) return;
        const open = document.querySelector('.modal-backdrop:not(.hidden)');
        if (open) closeModal(open);
    });

    /* ---------- 데이터 ---------- */
    async function ensureKindergartenId() {
        if (kindergartenId) return kindergartenId;
        try {
            const me = await Api.get('/api/v1/members/me');
            kindergartenId = me?.kindergartenId || null;
        } catch {
            kindergartenId = null;
        }
        return kindergartenId;
    }

    function renderClassroomOptions() {
        const select = element('classroom-filter');
        const selected = select.value;
        select.innerHTML = '<option value="">전체</option>' + classroomsCache
            .map((c) => `<option value="${c.id}">${Html.escape(c.name)} (${classroomCounts[c.id] || 0}명)</option>`)
            .join('');
        select.value = selected;
    }

    async function loadClassroomCounts() {
        const id = await ensureKindergartenId();
        if (!id) return;
        try {
            const list = await Api.get('/api/v1/kids/classroom-counts', { kindergartenId: id });
            classroomCounts = {};
            (list || []).forEach((item) => {
                classroomCounts[item.classroomId] = item.count;
            });
        } catch {
            classroomCounts = {};
        }
    }

    async function loadClassrooms() {
        const id = await ensureKindergartenId();
        const select = element('classroom-filter');
        if (!id) {
            select.innerHTML = '<option value="">소속 유치원 없음</option>';
            return;
        }
        try {
            classroomsCache = (await Api.get('/api/v1/classrooms', { kindergartenId: id })) || [];
        } catch {
            select.innerHTML = '<option value="">반 목록을 불러오지 못했습니다</option>';
            return;
        }
        await loadClassroomCounts();
        renderClassroomOptions();
    }

    /* ---------- 목록 ---------- */
    function setListState(title, description = '') {
        const container = element('kid-list');
        container.innerHTML = `
            <div class="empty-state">
                <p class="empty-state-title">${Html.escape(title)}</p>
                ${description ? `<p class="empty-state-description">${Html.escape(description)}</p>` : ''}
            </div>`;
        container.setAttribute('aria-busy', 'false');
    }

    function updatePagination(totalCount) {
        const prev = element('kid-prev');
        const next = element('kid-next');
        prev.disabled = currentPage <= 1;
        next.disabled = currentPage >= totalPages;
        prev.dataset.page = String(Math.max(1, currentPage - 1));
        next.dataset.page = String(Math.min(totalPages, currentPage + 1));
        element('kid-page-indicator').textContent = `${currentPage} / ${totalPages}`;
        element('kid-summary').textContent = `총 ${totalCount}명`;
    }

    function rowActions(kid) {
        if (!isPrincipal) return '';
        const name = Html.escape(kid.name);
        return `
            <div class="flex justify-end gap-0.5 whitespace-nowrap">
                <button type="button" data-action="openChangeClassroom" data-id="${kid.id}" data-name="${name}" data-classroom-id="${kid.classroomId || ''}" class="btn btn-ghost btn-sm">반 변경</button>
                <button type="button" data-action="showParentManageModal" data-id="${kid.id}" class="btn btn-ghost btn-sm">학부모</button>
                <button type="button" data-action="openDeleteKid" data-id="${kid.id}" data-name="${name}" class="btn btn-danger-ghost btn-sm">삭제</button>
            </div>`;
    }

    function renderRow(kid) {
        const meta = [kid.age ? `${kid.age}세` : null, kid.gender ? Labels.text('gender', kid.gender) : null]
            .filter(Boolean)
            .join(' · ');
        const classroom = kid.classroomName
            ? Html.escape(kid.classroomName)
            : '<span class="badge badge-neutral">미배정</span>';
        return `
            <tr>
                <td>
                    <a href="/kids/${kid.id}" class="cell-primary text-lg font-medium hover:underline hover:underline-offset-4">${Html.escape(kid.name)}</a>
                    <div class="cell-secondary whitespace-nowrap">${Html.escape(meta || '-')}<span class="sm:hidden"> · ${classroom}</span></div>
                </td>
                <td class="hidden whitespace-nowrap sm:table-cell">${classroom}</td>
                <td class="hidden tabular-nums sm:table-cell">${Html.escape(kid.birthDate || '-')}</td>
                <td class="hidden tabular-nums md:table-cell">${Html.escape(kid.admissionDate || '-')}</td>
                ${isPrincipal ? `<td class="text-right">${rowActions(kid)}</td>` : ''}
            </tr>`;
    }

    function renderTable(kids) {
        const container = element('kid-list');
        container.innerHTML = `
            <table class="table">
                <thead>
                    <tr>
                        <th scope="col">이름</th>
                        <th scope="col" class="hidden sm:table-cell">반</th>
                        <th scope="col" class="hidden sm:table-cell">생년월일</th>
                        <th scope="col" class="hidden md:table-cell">입소일</th>
                        ${isPrincipal ? '<th scope="col" class="text-right"><span class="sr-only">작업</span></th>' : ''}
                    </tr>
                </thead>
                <tbody>${kids.map(renderRow).join('')}</tbody>
            </table>`;
        container.setAttribute('aria-busy', 'false');
    }

    async function loadKids({ refreshCounts = false, page = currentPage } = {}) {
        const id = await ensureKindergartenId();
        element('kid-list').setAttribute('aria-busy', 'true');

        if (!id) {
            totalPages = 1;
            currentPage = 1;
            setListState('소속 유치원이 없습니다', '승인·배정을 먼저 완료하면 원생 목록을 볼 수 있습니다.');
            updatePagination(0);
            return;
        }

        const params = {
            kindergartenId: id,
            page: Math.max(page - 1, 0),
            size: pageSize,
            sort: element('sort-filter').value || 'name',
            classroomId: element('classroom-filter').value,
            name: element('name-filter').value.trim()
        };

        let data;
        try {
            [data] = await Promise.all([
                Api.get('/api/v1/kids/page', params),
                refreshCounts ? loadClassroomCounts() : Promise.resolve()
            ]);
        } catch (error) {
            setListState('원생 목록을 불러오지 못했습니다', error.message);
            element('kid-summary').textContent = '총 -명';
            return;
        }

        if (refreshCounts && classroomsCache.length) renderClassroomOptions();

        const kids = data?.content || [];
        totalPages = Math.max(1, data?.totalPages || 1);
        currentPage = Math.min(Math.max(page, 1), totalPages);

        if (!kids.length) {
            setListState('조건에 맞는 원생이 없습니다', '필터를 초기화하거나 새 원생을 등록하세요.');
            updatePagination(0);
            return;
        }

        renderTable(kids);
        updatePagination(data.totalElements ?? kids.length);
    }

    function changePage(page) {
        if (!page || page < 1 || page > totalPages) return;
        currentPage = page;
        loadKids({ page });
    }

    function resetFilters() {
        element('kid-filter-form').reset();
        currentPage = 1;
        loadKids({ page: 1 });
    }

    /* ---------- 반 변경 ---------- */
    async function openChangeClassroom(button) {
        if (!isPrincipal) {
            Toast.error('반 변경은 원장만 할 수 있습니다.');
            return;
        }
        if (!classroomsCache.length) await loadClassrooms();
        if (!classroomsCache.length) {
            Toast.error('반을 먼저 생성해 주세요.');
            return;
        }

        changeClassroomKidId = Number(button.dataset.id);
        element('change-classroom-kid').textContent = button.dataset.name || '원생';
        const select = element('change-classroom-select');
        select.innerHTML = classroomsCache
            .map((c) => `<option value="${c.id}">${Html.escape(c.name)}</option>`)
            .join('');
        if (button.dataset.classroomId) select.value = button.dataset.classroomId;
        openModal(element('change-classroom-modal'));
    }

    element('change-classroom-form').addEventListener('submit', async (event) => {
        event.preventDefault();
        const classroomId = Number(element('change-classroom-select').value);
        if (!classroomId || !changeClassroomKidId) {
            Toast.error('반을 선택해 주세요.');
            return;
        }
        const submit = event.target.querySelector('button[type="submit"]');
        submit.disabled = true;
        try {
            await Api.put(`/api/v1/kids/${changeClassroomKidId}/classroom`, { classroomId });
            closeModal(element('change-classroom-modal'));
            Toast.success('반이 변경되었습니다.');
            await loadKids({ refreshCounts: true, page: currentPage });
        } catch (error) {
            Toast.error(error.message || '반 변경에 실패했습니다.');
        } finally {
            submit.disabled = false;
        }
    });

    /* ---------- 삭제 ---------- */
    async function openDeleteKid(button) {
        const kidId = Number(button.dataset.id);
        const kidName = button.dataset.name || '원생';
        const confirmed = await UI.confirm({
            title: '원생 삭제',
            text: `${kidName} 원생을 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.`,
            icon: 'warning',
            confirmText: '삭제',
            cancelText: '취소'
        });
        if (!confirmed) return;

        try {
            await Api.delete(`/api/v1/kids/${kidId}`);
            Toast.success('원생이 삭제되었습니다.');
            await loadKids({ refreshCounts: true, page: currentPage });
        } catch (error) {
            Toast.error(error.message || '원생 삭제에 실패했습니다.');
        }
    }

    /* ---------- 학부모 관리 ---------- */
    function renderParentList(kidId, parents) {
        const list = element('parent-list');
        if (!parents.length) {
            list.innerHTML = '<p class="py-3 text-sm text-muted">연결된 학부모가 없습니다.</p>';
            return;
        }
        list.innerHTML = parents.map((parent) => `
            <div class="row-item border-t-0 px-0 py-3">
                <div class="min-w-0">
                    <p class="text-lg text-ink">${Html.escape(parent.parentName)}</p>
                    <p class="text-xs text-muted">${Html.escape(parent.relationship)}</p>
                </div>
                <button type="button" data-action="removeParent" data-kid-id="${kidId}" data-id="${parent.parentId}" data-name="${Html.escape(parent.parentName)}" class="btn btn-danger-ghost btn-sm">연결 해제</button>
            </div>`).join('');
    }

    async function showParentManageModal(kidId) {
        let kid;
        let parents;
        try {
            [kid, parents] = await Promise.all([
                Api.get(`/api/v1/kids/${kidId}`),
                Api.get('/api/v1/members/parents').catch(() => [])
            ]);
        } catch (error) {
            Toast.error(error.message || '원생 정보를 불러오지 못했습니다.');
            return;
        }
        if (!kid) {
            Toast.error('원생 정보를 찾을 수 없습니다.');
            return;
        }

        const linked = kid.parents || [];
        const linkedIds = linked.map((parent) => parent.parentId);
        const available = (parents || []).filter((parent) => !linkedIds.includes(parent.id));

        element('parent-manage-kid').textContent = `${kid.name} 원생`;
        renderParentList(kidId, linked);
        element('parent-select').innerHTML = available.length
            ? '<option value="">선택</option>' + available.map((p) => `<option value="${p.id}">${Html.escape(p.name)}</option>`).join('')
            : '<option value="">추가할 수 있는 학부모가 없습니다</option>';
        element('relationship-select').value = '';
        element('assign-parent-button').dataset.id = String(kidId);

        const modal = element('parent-manage-modal');
        if (modal.classList.contains('hidden')) openModal(modal);
    }

    async function assignParent(kidId) {
        const parentId = element('parent-select').value;
        const relationship = element('relationship-select').value;
        if (!parentId || !relationship) {
            Toast.error('학부모와 관계를 선택해 주세요.');
            return;
        }
        try {
            await Api.post(`/api/v1/kids/${kidId}/parents`, { parentId: Number(parentId), relationship });
            Toast.success('학부모가 연결되었습니다.');
            await showParentManageModal(kidId);
        } catch (error) {
            Toast.error(error.message || '학부모 연결에 실패했습니다.');
        }
    }

    async function removeParent(kidId, parentId, parentName) {
        const confirmed = await UI.confirm({
            title: '학부모 연결 해제',
            text: `${parentName}님의 연결을 해제하시겠습니까?`,
            icon: 'warning',
            confirmText: '해제',
            cancelText: '취소'
        });
        if (!confirmed) return;
        try {
            await Api.delete(`/api/v1/kids/${kidId}/parents/${parentId}`);
            Toast.success('학부모 연결이 해제되었습니다.');
            await showParentManageModal(kidId);
        } catch (error) {
            Toast.error(error.message || '학부모 연결 해제에 실패했습니다.');
        }
    }

    /* ---------- URL 파라미터로 바로 여는 작업 (?action=edit|parents&kidId=) ---------- */
    async function handlePendingAction() {
        const params = new URLSearchParams(window.location.search);
        const action = params.get('action');
        const kidId = Number(params.get('kidId'));
        if (!action || !kidId) return;
        if (action === 'edit') {
            window.location.assign(`/kids/${kidId}/edit`);
        } else if (action === 'parents') {
            await showParentManageModal(kidId);
        }
    }

    element('kid-filter-form').addEventListener('submit', (event) => {
        event.preventDefault();
        loadKids({ page: 1 });
    });

    Object.assign(window, {
        loadKids,
        changePage,
        resetFilters,
        openChangeClassroom,
        openDeleteKid,
        showParentManageModal,
        assignParent,
        removeParent
    });

    (async () => {
        await loadClassrooms();
        await loadKids({ page: 1 });
        await handlePendingAction();
    })();
})();
