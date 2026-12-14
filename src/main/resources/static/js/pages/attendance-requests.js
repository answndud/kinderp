(() => {
    const page = document.querySelector('main[data-attendance-requests]');
    if (!page) return;

    const isParent = page.dataset.parent === 'true';
    const kindergartenId = page.dataset.kindergartenId;
    const createForm = document.getElementById('createRequestForm');
    const reviewFilterForm = document.getElementById('reviewFilterForm');
    const list = document.getElementById('requestList');
    const loadingIndicator = document.getElementById('requestLoadingIndicator');
    const requestCount = document.getElementById('requestCountValue');
    const kidSelect = document.getElementById('kidId');
    const createSubmit = document.getElementById('createRequestSubmit');
    const classroomFilter = document.getElementById('filterClassroomId');
    const escape = (value) => window.Html.escape(value);
    let pendingSubmission = null;

    const setLoading = (loading) => {
        loadingIndicator.classList.toggle('hidden', !loading);
        list.setAttribute('aria-busy', String(loading));
    };

    const renderMessage = (message, isError = false) => {
        list.innerHTML = `<div class="empty-state"><p class="empty-state-description${isError ? ' text-red-600' : ''}">${escape(message)}</p></div>`;
    };

    const formatDateTime = (value) => (value ? String(value).replace('T', ' ').slice(0, 16) : '-');

    const renderActions = (request) => {
        const id = escape(request.id);
        if (isParent) {
            const badge = window.Labels.badge('requestStatus', request.status);
            const cancel = request.status === 'PENDING'
                ? `<button type="button" data-request-action="cancel" data-id="${id}" class="btn btn-danger-ghost btn-sm">요청 취소</button>`
                : '';
            return `<div class="flex items-center gap-2">${badge}${cancel}</div>`;
        }
        return `<div class="flex gap-2">
            <button type="button" data-request-action="approve" data-id="${id}" class="btn btn-primary btn-sm flex-1 sm:flex-none">승인</button>
            <button type="button" data-request-action="reject" data-id="${id}" class="btn btn-secondary btn-sm flex-1 sm:flex-none">거절</button>
        </div>`;
    };

    const renderRow = (request) => {
        const meta = [
            `${escape(request.date)} 출결`,
            `요청자 ${escape(request.requester?.name)}`,
            `접수 ${escape(formatDateTime(request.createdAt))}`
        ];
        if (request.reviewedBy) meta.push(`처리자 ${escape(request.reviewedBy.name)}`);
        const note = request.note
            ? `<p class="mt-2 max-w-[60ch] text-sm text-ink">${escape(request.note)}</p>`
            : '';
        const rejection = request.rejectionReason
            ? `<p class="mt-1.5 text-xs font-medium text-red-600">거절 사유: ${escape(request.rejectionReason)}</p>`
            : '';
        return `<div class="row-item flex-col items-stretch sm:flex-row sm:items-start">
            <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                    <span class="text-lg text-ink">${escape(request.kid?.name)}</span>
                    <span class="eyebrow">요청 상태</span>
                    ${window.Labels.badge('attendance', request.requestedStatus)}
                </div>
                <p class="cell-secondary mt-1">${meta.join(' · ')}</p>
                ${note}${rejection}
            </div>
            <div class="shrink-0">${renderActions(request)}</div>
        </div>`;
    };

    const buildPendingParams = () => ({
        date: document.getElementById('filterDate')?.value,
        classroomId: classroomFilter?.value
    });

    const loadMyKids = async () => {
        try {
            const kids = await window.Api.get('/api/v1/kids/my-kids');
            kidSelect.replaceChildren(new Option(kids?.length ? '원생을 선택하세요' : '연결된 원생이 없습니다', ''));
            (kids || []).forEach((kid) => kidSelect.add(new Option(`${kid.name} (${kid.classroomName})`, kid.id)));
        } catch (error) {
            kidSelect.replaceChildren(new Option('원생 목록을 불러오지 못했습니다', ''));
            window.Toast.error(error.message || '원생 목록을 불러오지 못했습니다.');
        }
    };

    const loadClassrooms = async () => {
        if (!classroomFilter || !kindergartenId) return;
        try {
            const data = await window.Api.get('/api/v1/classrooms', { kindergartenId });
            const classrooms = Array.isArray(data) ? data : (data?.content || []);
            classrooms.forEach((classroom) => classroomFilter.add(new Option(classroom.name, classroom.id)));
        } catch (error) {
            window.AppLog?.warn('반 목록 로드 실패:', error);
        }
    };

    const loadRequests = async () => {
        setLoading(true);
        try {
            const requests = isParent
                ? await window.Api.get('/api/v1/attendance-requests/my')
                : await window.Api.get('/api/v1/attendance-requests/pending', buildPendingParams());
            const items = requests ?? [];
            requestCount.textContent = String(items.length);
            if (!items.length) {
                renderMessage(isParent
                    ? '아직 요청 이력이 없습니다. 필요한 경우 요청 양식에서 변경 요청을 제출하세요.'
                    : '승인 대기 요청이 없습니다. 날짜나 반 필터를 조정해 다시 확인할 수 있습니다.');
                return;
            }
            list.innerHTML = items.map(renderRow).join('');
        } catch (error) {
            requestCount.textContent = '-';
            renderMessage(error.message || '요청을 불러오지 못했습니다.', true);
        } finally {
            setLoading(false);
        }
    };

    const createIdempotencyKey = () => window.crypto?.randomUUID?.() || `attendance-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;

    const runAction = async (button, call, successMessage) => {
        button.disabled = true;
        button.dataset.processing = 'true';
        try {
            await call();
            window.Toast.success(successMessage);
            await loadRequests();
        } catch (error) {
            window.Toast.error(error.message || '처리에 실패했습니다.');
            button.disabled = false;
            delete button.dataset.processing;
        }
    };

    const handleRequestAction = async (event) => {
        const button = event.target.closest('button[data-request-action]');
        if (!button || button.dataset.processing === 'true') return;
        const requestId = encodeURIComponent(button.dataset.id);
        const action = button.dataset.requestAction;

        if (action === 'cancel') {
            const ok = await window.UI.confirm({
                title: '요청 취소',
                text: '이 출결 변경 요청을 취소할까요? 취소한 요청은 이력으로 남습니다.',
                confirmText: '요청 취소',
                cancelText: '유지',
                icon: 'warning'
            });
            if (!ok) return;
            await runAction(button, () => window.Api.post(`/api/v1/attendance-requests/${requestId}/cancel`), '요청이 취소되었습니다.');
            return;
        }
        if (action === 'approve') {
            await runAction(button, () => window.Api.post(`/api/v1/attendance-requests/${requestId}/approve`), '출결 변경 요청을 승인했습니다.');
            return;
        }
        if (action === 'reject') {
            const promptResult = await window.UI.promptTextarea({
                title: '출결 변경 요청 거절',
                label: '거절 사유',
                placeholder: '보호자가 확인할 수 있는 사유를 입력하세요.',
                confirmText: '거절 처리',
                cancelText: '취소',
                required: true
            });
            const reason = promptResult?.isConfirmed ? promptResult.value?.trim() : '';
            if (!reason) return;
            await runAction(button, () => window.Api.post(`/api/v1/attendance-requests/${requestId}/reject`, { reason }), '출결 변경 요청을 거절했습니다.');
        }
    };

    createForm?.addEventListener('submit', async (event) => {
        event.preventDefault();
        createSubmit.disabled = true;
        createSubmit.setAttribute('aria-busy', 'true');
        const body = {
            kidId: Number(kidSelect.value),
            date: document.getElementById('requestDate').value,
            status: document.getElementById('requestStatus').value,
            note: document.getElementById('requestNote').value || null
        };
        // 같은 내용을 다시 보내면 같은 키를 재사용해 서버가 중복 생성을 막게 한다.
        const fingerprint = JSON.stringify(body);
        if (!pendingSubmission || pendingSubmission.payloadFingerprint !== fingerprint) {
            pendingSubmission = { payloadFingerprint: fingerprint, key: createIdempotencyKey() };
        }
        try {
            await window.Api.request('POST', '/api/v1/attendance-requests', {
                body,
                headers: { 'Idempotency-Key': pendingSubmission.key }
            });
            createForm.reset();
            pendingSubmission = null;
            window.Toast.success('출결 변경 요청이 등록되었습니다.');
            await loadRequests();
        } catch (error) {
            window.Toast.error(error.message || '요청 생성에 실패했습니다.');
        } finally {
            createSubmit.disabled = false;
            createSubmit.removeAttribute('aria-busy');
        }
    });

    reviewFilterForm?.addEventListener('submit', (event) => {
        event.preventDefault();
        loadRequests();
    });
    list.addEventListener('click', handleRequestAction);

    if (isParent) loadMyKids();
    loadClassrooms();
    loadRequests();
})();
