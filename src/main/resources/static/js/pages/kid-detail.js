(() => {
    const page = document.getElementById('kid-detail-page');
    if (!page) return;

    const { Api, Html, Toast, UI } = window;
    const kidId = Number(page.dataset.kidId);
    const modal = document.getElementById('parent-manage-modal');
    let lastFocused = null;

    function openModal() {
        lastFocused = document.activeElement;
        modal.classList.remove('hidden');
        document.getElementById('parent-select')?.focus();
    }

    function closeModal() {
        modal.classList.add('hidden');
        lastFocused?.focus?.();
    }

    modal?.addEventListener('click', (event) => {
        if (event.target === modal || event.target.closest('[data-modal-close]')) closeModal();
    });

    document.addEventListener('keydown', (event) => {
        // SweetAlert 확인창이 위에 떠 있으면 그 창이 먼저 Escape를 처리한다.
        if (event.key !== 'Escape' || document.querySelector('.swal2-container')) return;
        if (modal && !modal.classList.contains('hidden')) closeModal();
    });

    /** 페이지의 학부모 카드를 서버 렌더링과 같은 마크업으로 다시 그린다. */
    function renderPageParents(parents) {
        const container = document.getElementById('kid-parents');
        if (!container) return;
        if (!parents.length) {
            container.innerHTML = `
                <div class="empty-state">
                    <p class="empty-state-title">연결된 학부모가 없습니다</p>
                    <p class="empty-state-description">학부모 관리에서 보호자를 연결하세요.</p>
                </div>`;
            return;
        }
        container.innerHTML = `<div class="list">${parents.map((parent) => `
            <div class="flex items-baseline justify-between gap-4 py-3">
                <p class="text-lg text-ink">${Html.escape(parent.parentName)}</p>
                <span class="badge badge-neutral">${Html.escape(parent.relationship)}</span>
            </div>`).join('')}</div>`;
    }

    function renderModalParents(parents) {
        const list = document.getElementById('parent-list');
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

    async function refresh() {
        const [kid, parents] = await Promise.all([
            Api.get(`/api/v1/kids/${kidId}`),
            Api.get('/api/v1/members/parents').catch(() => [])
        ]);
        const linked = kid?.parents || [];
        const linkedIds = linked.map((parent) => parent.parentId);
        const available = (parents || []).filter((parent) => !linkedIds.includes(parent.id));

        renderModalParents(linked);
        renderPageParents(linked);
        document.getElementById('parent-select').innerHTML = available.length
            ? '<option value="">선택</option>' + available.map((p) => `<option value="${p.id}">${Html.escape(p.name)}</option>`).join('')
            : '<option value="">추가할 수 있는 학부모가 없습니다</option>';
        document.getElementById('relationship-select').value = '';
    }

    async function openParentManageModal() {
        try {
            await refresh();
        } catch (error) {
            Toast.error(error.message || '원생 정보를 불러오지 못했습니다.');
            return;
        }
        openModal();
    }

    async function assignParent() {
        const parentId = document.getElementById('parent-select')?.value;
        const relationship = document.getElementById('relationship-select')?.value;
        if (!parentId || !relationship) {
            Toast.error('학부모와 관계를 선택해 주세요.');
            return;
        }
        try {
            await Api.post(`/api/v1/kids/${kidId}/parents`, { parentId: Number(parentId), relationship });
            Toast.success('학부모가 연결되었습니다.');
            await refresh();
        } catch (error) {
            Toast.error(error.message || '학부모 연결에 실패했습니다.');
        }
    }

    async function removeParent(targetKidId, parentId, parentName) {
        const confirmed = await UI.confirm({
            title: '학부모 연결 해제',
            text: `${parentName}님의 연결을 해제하시겠습니까?`,
            icon: 'warning',
            confirmText: '해제',
            cancelText: '취소'
        });
        if (!confirmed) return;
        try {
            await Api.delete(`/api/v1/kids/${targetKidId}/parents/${parentId}`);
            Toast.success('학부모 연결이 해제되었습니다.');
            await refresh();
        } catch (error) {
            Toast.error(error.message || '학부모 연결 해제에 실패했습니다.');
        }
    }

    window.openParentManageModal = openParentManageModal;
    window.assignParent = assignParent;
    window.removeParent = removeParent;
})();
