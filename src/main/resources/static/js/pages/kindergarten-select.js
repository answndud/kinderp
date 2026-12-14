(() => {
    const list = document.getElementById('kindergartenList');
    if (!list) return;

    const escape = window.Html.escape;

    function renderMessage(title, description) {
        list.innerHTML = `<div class="empty-state">
            <p class="empty-state-title">${escape(title)}</p>
            <p class="empty-state-description">${escape(description)}</p>
        </div>`;
    }

    function kindergartenRow(kindergarten) {
        return `<div class="row-item !px-0">
            <span class="min-w-0">
                <span class="block text-[15px] font-semibold text-ink">${escape(kindergarten.name)}</span>
                <span class="mt-0.5 block text-xs text-muted">${escape(kindergarten.address || '주소 미등록')}</span>
            </span>
            <button type="button" class="btn btn-secondary btn-sm"
                    data-action="selectKindergarten" data-id="${Number(kindergarten.id)}">지원하기</button>
        </div>`;
    }

    async function loadKindergartens() {
        list.setAttribute('aria-busy', 'true');
        try {
            const kindergartens = await window.Api.get('/api/v1/kindergartens');
            if (!Array.isArray(kindergartens) || kindergartens.length === 0) {
                renderMessage('등록된 유치원이 없습니다', '원장 계정이 먼저 유치원을 등록해야 지원할 수 있습니다.');
                return;
            }
            list.innerHTML = kindergartens.map(kindergartenRow).join('');
        } catch (error) {
            renderMessage('유치원 목록을 불러오지 못했습니다', error.message || '잠시 후 다시 시도해 주세요.');
        } finally {
            list.setAttribute('aria-busy', 'false');
        }
    }

    async function selectKindergarten(kindergartenId) {
        const id = Number(kindergartenId);
        if (!id) return;
        const button = list.querySelector(`[data-action="selectKindergarten"][data-id="${id}"]`);

        const confirmed = await window.UI.confirm({
            title: '유치원 소속 선택',
            text: '이 유치원에 지원하시겠습니까? 원장이 승인하면 소속됩니다.',
            confirmText: '지원하기',
            icon: 'question'
        });
        if (!confirmed) return;

        const note = await window.UI.promptTextarea({
            title: '지원 메시지 (선택)',
            label: '원장님에게 전달할 메시지를 입력해 주세요',
            placeholder: '예) 담임 배정이 가능하면 빠르게 합류하고 싶습니다.'
        });
        if (note?.isDismissed) return;

        if (button) button.disabled = true;
        try {
            await window.Api.post('/api/v1/kindergarten-applications', {
                kindergartenId: id,
                message: note?.value?.trim() || null
            });
            // 대기 페이지로 이동하므로 토스트 대신 확인 대화상자로 알린다.
            await window.UI.success('지원이 접수되었습니다. 승인 전까지 대기 페이지로 이동합니다.');
            window.location.href = '/applications/pending';
        } catch (error) {
            window.Toast.error(error.message || '유치원 지원 요청에 실패했습니다.');
            if (button) button.disabled = false;
        }
    }

    window.selectKindergarten = selectKindergarten;
    loadKindergartens();
})();
