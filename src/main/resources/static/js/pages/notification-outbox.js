(() => {
    const STATUS_ORDER = ['PENDING', 'PROCESSING', 'DELIVERED', 'DEAD_LETTER'];
    const COLUMN_COUNT = 9;

    document.addEventListener('DOMContentLoaded', () => {
        const page = document.getElementById('notification-outbox-page');
        if (!page) return;

        const summaryEndpoint = page.dataset.summaryEndpoint || '/api/v1/notification-outbox/summary';
        const timelineEndpoint = page.dataset.timelineEndpoint || '/api/v1/notification-outbox';
        const escape = window.Html.escape;

        const statusSummary = document.getElementById('statusSummary');
        const channelSummary = document.getElementById('channelSummary');
        const tableBody = document.getElementById('deadLetterTableBody');
        const errorBanner = document.getElementById('errorBanner');
        const statusFilter = document.getElementById('statusFilter');
        const channelFilter = document.getElementById('channelFilter');
        const keywordFilter = document.getElementById('keywordFilter');
        const pageSize = document.getElementById('pageSize');
        const refreshButton = document.getElementById('refreshButton');
        const prevPageButton = document.getElementById('prevPageButton');
        const nextPageButton = document.getElementById('nextPageButton');
        const paginationSummary = document.getElementById('paginationSummary');
        const lastRefreshedAt = document.getElementById('lastRefreshedAt');

        let currentPage = 0;
        let currentTotalPages = 0;
        let refreshing = false;

        bindEvents();
        refresh();

        function bindEvents() {
            refreshButton.addEventListener('click', () => refresh(currentPage));
            statusFilter.addEventListener('change', () => refresh(0));
            channelFilter.addEventListener('change', () => refresh(0));
            keywordFilter.addEventListener('keydown', (event) => {
                if (event.key === 'Enter') refresh(0);
            });
            pageSize.addEventListener('change', () => refresh(0));
            prevPageButton.addEventListener('click', () => {
                if (currentPage > 0) refresh(currentPage - 1);
            });
            nextPageButton.addEventListener('click', () => {
                if (currentPage + 1 < currentTotalPages) refresh(currentPage + 1);
            });
            tableBody.addEventListener('click', (event) => {
                const button = event.target.closest('.retry-button');
                if (button) retryOutbox(button);
            });
        }

        async function refresh(pageNumber = 0) {
            if (refreshing) return;
            refreshing = true;
            refreshButton.disabled = true;
            refreshButton.textContent = '갱신 중...';
            hideError();
            try {
                await Promise.all([loadSummary(), loadTimeline(pageNumber)]);
                lastRefreshedAt.textContent = `마지막 갱신 ${window.AppTime.formatTime(new Date(), { hour: '2-digit', minute: '2-digit' })}`;
            } finally {
                refreshing = false;
                refreshButton.disabled = false;
                refreshButton.textContent = '새로고침';
            }
        }

        async function loadSummary() {
            try {
                renderSummary(await window.Api.get(summaryEndpoint));
            } catch (error) {
                showError(error.message || '상태 요약을 불러오지 못했습니다.');
                statusSummary.innerHTML = `
                    <div class="stat col-span-2 lg:col-span-4">
                        <p class="stat-label">상태 요약</p>
                        <p class="stat-meta text-red-600">불러오지 못했습니다.</p>
                    </div>`;
                channelSummary.innerHTML = '<p class="py-3 text-sm text-red-600">불러오지 못했습니다.</p>';
            }
        }

        async function loadTimeline(pageNumber) {
            currentPage = pageNumber;
            tableBody.innerHTML = messageRow('<p class="text-sm text-muted">전달 이력을 불러오는 중...</p>');

            const params = {
                page: String(pageNumber),
                size: pageSize.value,
                status: statusFilter.value,
                channel: channelFilter.value,
                q: keywordFilter.value.trim()
            };
            try {
                renderTimeline(await window.Api.get(timelineEndpoint, params));
            } catch (error) {
                showError(error.message || '전달 이력을 불러오지 못했습니다.');
                paginationSummary.textContent = '-';
                prevPageButton.disabled = true;
                nextPageButton.disabled = true;
                tableBody.innerHTML = messageRow(`
                    <div class="empty-state">
                        <p class="empty-state-title">전달 이력을 불러오지 못했습니다.</p>
                        <p class="empty-state-description">권한, 로그인 상태, 네트워크를 확인한 뒤 새로고침하세요.</p>
                    </div>`);
            }
        }

        function renderSummary(data) {
            const statusCounts = data?.statusCounts || {};
            const statuses = [
                ...STATUS_ORDER,
                ...Object.keys(statusCounts).filter((status) => !STATUS_ORDER.includes(status))
            ];
            statusSummary.innerHTML = statuses.map((status) => {
                const count = Number(statusCounts[status] || 0);
                const isAlert = status === 'DEAD_LETTER' && count > 0;
                return `
                    <div class="stat">
                        <p class="stat-label">${escape(window.Labels.text('delivery', status))}</p>
                        <p class="stat-value${isAlert ? ' text-red-600' : ''}">${count.toLocaleString()}</p>
                        <p class="stat-meta">${isAlert ? '재시도 검토 필요' : '건'}</p>
                    </div>`;
            }).join('');

            const channelCounts = Object.entries(data?.deadLetterCountsByChannel || {});
            channelSummary.innerHTML = channelCounts.length === 0
                ? '<p class="py-3 text-sm text-muted">전달 실패가 쌓인 채널이 없습니다.</p>'
                : channelCounts
                    .sort(([, a], [, b]) => Number(b) - Number(a))
                    .map(([channel, count]) => `
                        <div class="flex items-center justify-between gap-3 py-3">
                            ${window.Labels.badge('channel', channel)}
                            <span class="text-xl tabular-nums text-red-600">${Number(count).toLocaleString()}건</span>
                        </div>`)
                    .join('');
        }

        function renderTimeline(pageData) {
            currentPage = pageData.number;
            currentTotalPages = pageData.totalPages;
            prevPageButton.disabled = pageData.first;
            nextPageButton.disabled = pageData.last || pageData.totalPages === 0;
            paginationSummary.textContent = pageData.totalElements === 0
                ? '0건'
                : `총 ${pageData.totalElements.toLocaleString()}건 중 ${pageData.number * pageData.size + 1}-${pageData.number * pageData.size + pageData.numberOfElements}`;

            if (!pageData.content || pageData.content.length === 0) {
                tableBody.innerHTML = messageRow(`
                    <div class="empty-state">
                        <p class="empty-state-title">조건에 맞는 전달 이력이 없습니다.</p>
                        <p class="empty-state-description">상태, 채널, 검색어를 바꿔 다시 확인하세요.</p>
                    </div>`);
                return;
            }

            tableBody.innerHTML = pageData.content.map(renderRow).join('');
        }

        function renderRow(item) {
            const receiver = item.receiverEmail || `회원 #${item.receiverMemberId ?? '-'}`;
            const processedAt = item.deadLetteredAt || item.lastAttemptAt || item.nextAttemptAt;
            const action = item.status === 'DEAD_LETTER'
                ? `<button type="button" class="retry-button btn btn-secondary btn-sm" data-outbox-id="${escape(item.id)}">재시도</button>`
                : '';
            return `
                <tr>
                    <td class="num whitespace-nowrap text-muted">#${escape(item.id)}</td>
                    <td class="whitespace-nowrap">${window.Labels.badge('channel', item.channel)}</td>
                    <td class="max-w-[14rem] overflow-hidden text-ellipsis whitespace-nowrap" title="${escape(receiver)}">${escape(receiver)}</td>
                    <td class="cell-primary min-w-[14rem]">${escape(item.title || '-')}</td>
                    <td class="whitespace-nowrap">${window.Labels.badge('delivery', item.status)}</td>
                    <td class="num whitespace-nowrap">${escape(item.attemptCount)} / ${escape(item.maxAttempts)}</td>
                    <td class="whitespace-nowrap text-right tabular-nums text-muted" title="${escape(formatDateTime(processedAt))}">${escape(formatCompact(processedAt))}</td>
                    <td class="min-w-[14rem] text-xs ${item.lastError ? 'text-red-600' : 'text-subtle'}">${escape(item.lastError || '-')}</td>
                    <td class="whitespace-nowrap text-right">${action}</td>
                </tr>`;
        }

        async function retryOutbox(button) {
            const outboxId = button.dataset.outboxId;
            const confirmed = await window.UI.confirm({
                title: '재시도할까요?',
                text: `알림 #${outboxId}을(를) 대기 상태로 되돌려 다시 전송합니다.`,
                icon: 'question',
                confirmText: '재시도'
            });
            if (!confirmed) return;

            button.disabled = true;
            button.textContent = '처리 중...';
            try {
                await window.Api.post(`${timelineEndpoint}/${encodeURIComponent(outboxId)}/retry`);
            } catch (error) {
                window.Toast.error(error.message || '재시도 예약에 실패했습니다.');
                button.disabled = false;
                button.textContent = '재시도';
                return;
            }
            window.Toast.success('재시도 대기 상태로 전환했습니다.');
            refresh(0);
        }

        function messageRow(innerHtml) {
            return `<tr><td colspan="${COLUMN_COUNT}" class="py-10 text-center">${innerHtml}</td></tr>`;
        }

        function showError(message) {
            errorBanner.textContent = message;
            errorBanner.classList.remove('hidden');
        }

        function hideError() {
            errorBanner.classList.add('hidden');
            errorBanner.textContent = '';
        }

        function formatCompact(value) {
            if (!value) return '-';
            const date = new Date(value);
            if (Number.isNaN(date.getTime())) return '-';
            const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
                timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit',
                hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
            }).formatToParts(date).map((part) => [part.type, part.value]));
            return `${parts.month}.${parts.day} ${parts.hour}:${parts.minute}`;
        }

        function formatDateTime(value) {
            return value ? window.AppTime.formatDateTime(value) : '-';
        }
    });
})();
