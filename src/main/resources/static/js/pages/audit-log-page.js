(() => {
    const page = document.querySelector('[data-audit-kind]');
    if (!page) return;

    const isAuth = page.dataset.auditKind === 'auth';
    const config = isAuth
        ? {
            endpoint: '/api/v1/auth/audit-logs',
            exportEndpoint: '/api/v1/auth/audit-logs/export',
            exportFilename: 'auth-audit-logs.csv',
            columnCount: 7,
            emptyTitle: '조건에 맞는 인증 이벤트가 없습니다.',
            errorLabel: '인증 감사 로그',
            filterFields: [['eventType', '이벤트'], ['result', '결과'], ['provider', '로그인 방식'], ['email', '이메일'], ['reason', '원인']]
        }
        : {
            endpoint: '/api/v1/domain-audit-logs',
            exportEndpoint: '/api/v1/domain-audit-logs/export',
            exportFilename: 'domain-audit-logs.csv',
            columnCount: 6,
            emptyTitle: '조건에 맞는 업무 감사 로그가 없습니다.',
            errorLabel: '업무 감사 로그',
            filterFields: [['action', '액션'], ['targetType', '대상'], ['actorName', '행위자'], ['summary', '요약']]
        };

    // 서버 enum에 한국어 필드가 없어 화면 라벨을 여기서 정한다. 없는 값은 원래 이름을 그대로 보여준다.
    const PAGE_LABELS = {
        authEvent: {
            LOGIN: '로그인',
            REFRESH: '토큰 갱신',
            SOCIAL_LINK: '소셜 연결',
            SOCIAL_UNLINK: '소셜 해제'
        },
        domainAction: {
            KID_APPLICATION_WAITLISTED: '입학 신청 대기열 등록',
            KID_APPLICATION_OFFERED: '입학 제안',
            KID_APPLICATION_OFFER_ACCEPTED: '입학 제안 수락',
            KID_APPLICATION_APPROVED: '입학 신청 승인',
            KID_APPLICATION_REJECTED: '입학 신청 거절',
            KID_APPLICATION_CANCELLED: '입학 신청 취소',
            KID_APPLICATION_OFFER_EXPIRED: '입학 제안 만료',
            KINDERGARTEN_APPLICATION_APPROVED: '교사 지원 승인',
            KINDERGARTEN_APPLICATION_REJECTED: '교사 지원 거절',
            ANNOUNCEMENT_UPDATED: '공지 수정',
            ANNOUNCEMENT_DELETED: '공지 삭제',
            ATTENDANCE_CHANGE_REQUEST_SUBMITTED: '출결 변경 요청 접수',
            ATTENDANCE_CHANGE_REQUEST_APPROVED: '출결 변경 요청 승인',
            ATTENDANCE_CHANGE_REQUEST_REJECTED: '출결 변경 요청 거절',
            ATTENDANCE_CHANGE_REQUEST_CANCELLED: '출결 변경 요청 취소',
            NOTIFICATION_OUTBOX_RETRIED: '알림 재시도'
        },
        domainTarget: {
            KID_APPLICATION: '입학 신청',
            KINDERGARTEN_APPLICATION: '교사 지원',
            ANNOUNCEMENT: '공지',
            ATTENDANCE_CHANGE_REQUEST: '출결 변경 요청',
            NOTIFICATION_OUTBOX: '알림 전달'
        }
    };

    const labelText = (group, value) => {
        if (PAGE_LABELS[group]) return PAGE_LABELS[group][value] ?? (value || '-');
        return window.Labels.text(group, value);
    };

    const form = document.getElementById('auditFilterForm');
    const tableBody = document.getElementById('auditTableBody');
    const loadingIndicator = document.getElementById('loadingIndicator');
    const errorBanner = document.getElementById('errorBanner');
    const prevPageButton = document.getElementById('prevPageButton');
    const nextPageButton = document.getElementById('nextPageButton');
    const paginationSummary = document.getElementById('paginationSummary');
    const exportCsvButton = document.getElementById('exportCsvButton');
    const status = document.getElementById('auditStatus');
    if (!form || !tableBody) return;

    const escape = value => window.Html.escape(value);

    let currentPage = 0;
    let currentTotalPages = 0;

    const formatDateTime = value => (value ? window.AppTime.formatDateTime(value) : '-');

    const relabelSelectOptions = () => {
        form.querySelectorAll('select[data-label-group]').forEach(select => {
            const group = select.dataset.labelGroup;
            Array.from(select.options).forEach(option => {
                if (option.value) option.textContent = labelText(group, option.value);
            });
        });
    };

    const collectFilters = () => {
        const filters = {};
        new FormData(form).forEach((value, key) => {
            const normalized = String(value).trim();
            if (normalized) filters[key] = normalized;
        });
        return filters;
    };

    const updateLocation = filters => {
        const query = new URLSearchParams(filters).toString();
        window.history.replaceState({}, '', `${window.location.pathname}${query ? `?${query}` : ''}`);
    };

    const initializeFormFromQuery = () => {
        const params = new URLSearchParams(window.location.search);
        Array.from(form.elements).forEach(element => {
            if (element.name && params.has(element.name)) element.value = params.get(element.name);
        });
        if (!params.has('size')) document.getElementById('size').value = '20';
    };

    const getInitialPage = () => {
        const pageNumber = Number(new URLSearchParams(window.location.search).get('page') || '0');
        return Number.isNaN(pageNumber) || pageNumber < 0 ? 0 : pageNumber;
    };

    const buildFilterSummary = () => {
        const parts = config.filterFields
            .map(([id, label]) => {
                const element = document.getElementById(id);
                const value = element?.value?.trim();
                if (!value) return null;
                const display = element.tagName === 'SELECT' ? element.selectedOptions[0]?.textContent : value;
                return `${label} ${display}`;
            })
            .filter(Boolean);
        const from = document.getElementById('from')?.value;
        const to = document.getElementById('to')?.value;
        if (from || to) parts.push(`기간 ${from || '시작'} ~ ${to || '현재'}`);
        return parts.length ? parts.join(' · ') : '전체 로그';
    };

    const messageRow = innerHtml => `<tr><td colspan="${config.columnCount}" class="py-10 text-center">${innerHtml}</td></tr>`;

    const emptyState = (title, description) => messageRow(`
        <div class="empty-state">
            <p class="empty-state-title">${escape(title)}</p>
            ${description ? `<p class="empty-state-description">${escape(description)}</p>` : ''}
        </div>`);

    const renderAuthRow = log => `
        <tr>
            <td class="whitespace-nowrap tabular-nums text-muted">${escape(formatDateTime(log.createdAt))}</td>
            <td class="whitespace-nowrap"><span class="badge badge-neutral">${escape(labelText('authEvent', log.eventType))}</span></td>
            <td class="whitespace-nowrap">${window.Labels.badge('authResult', log.result)}</td>
            <td>
                <div class="cell-primary">${escape(log.email || '-')}</div>
                <div class="cell-secondary">회원 #${escape(log.memberId ?? '-')}</div>
            </td>
            <td class="whitespace-nowrap">${log.provider ? window.Labels.badge('provider', log.provider) : '-'}</td>
            <td class="whitespace-nowrap">${escape(log.reason || '-')}</td>
            <td class="whitespace-nowrap tabular-nums text-muted">${escape(log.clientIp || '-')}</td>
        </tr>`;

    const renderDomainRow = log => `
        <tr>
            <td class="whitespace-nowrap tabular-nums text-muted">${escape(formatDateTime(log.createdAt))}</td>
            <td class="whitespace-nowrap">
                <div class="cell-primary">${escape(log.actorName || '시스템')}</div>
                <div class="cell-secondary">${log.actorRole ? escape(window.Labels.text('role', log.actorRole)) : '-'}</div>
            </td>
            <td class="whitespace-nowrap">${escape(labelText('domainAction', log.action))}</td>
            <td class="whitespace-nowrap">
                <div>${escape(labelText('domainTarget', log.targetType))}</div>
                <div class="cell-secondary">#${escape(log.targetId ?? '-')}</div>
            </td>
            <td class="min-w-[12rem] max-w-[20rem]">${escape(log.summary || '-')}</td>
            <td class="max-w-[16rem] text-xs text-muted">${log.metadataJson
                ? `<details><summary class="cursor-pointer font-semibold text-ink underline underline-offset-2">보기</summary><pre class="mt-2 max-h-32 overflow-auto whitespace-pre-wrap break-words border border-rule bg-[#F7F7F8] p-2 font-mono text-[11px] leading-5">${escape(log.metadataJson)}</pre></details>`
                : '-'}</td>
        </tr>`;

    const renderPage = pageData => {
        currentPage = pageData.number || 0;
        currentTotalPages = pageData.totalPages || 0;
        const total = Number(pageData.totalElements || 0);
        paginationSummary.textContent = total === 0
            ? '0건'
            : `총 ${total.toLocaleString()}건 중 ${currentPage * pageData.size + 1}-${currentPage * pageData.size + pageData.numberOfElements} · ${currentPage + 1}/${Math.max(currentTotalPages, 1)}쪽`;
        prevPageButton.disabled = currentPage <= 0;
        nextPageButton.disabled = currentPage + 1 >= currentTotalPages;
        if (!pageData.content?.length) {
            tableBody.innerHTML = emptyState(config.emptyTitle, '필터 조건이나 기간을 바꿔 다시 조회하세요.');
            return;
        }
        tableBody.innerHTML = pageData.content.map(isAuth ? renderAuthRow : renderDomainRow).join('');
    };

    const renderError = message => {
        tableBody.innerHTML = emptyState(`${config.errorLabel}를 불러오지 못했습니다.`, '권한, 로그인 상태, 네트워크를 확인한 뒤 다시 조회하세요.');
        errorBanner.textContent = message;
        errorBanner.classList.remove('hidden');
        paginationSummary.textContent = '-';
        prevPageButton.disabled = true;
        nextPageButton.disabled = true;
        if (status) status.textContent = '로그를 불러오지 못했습니다.';
    };

    const setLoading = loading => {
        loadingIndicator?.classList.toggle('hidden', !loading);
        form.setAttribute('aria-busy', String(loading));
        tableBody.setAttribute('aria-busy', String(loading));
    };

    const loadAuditLogs = async pageNumber => {
        setLoading(true);
        errorBanner.classList.add('hidden');
        const filters = { ...collectFilters(), page: String(pageNumber) };
        updateLocation(filters);
        try {
            const data = await window.Api.get(config.endpoint, filters);
            renderPage(data);
            const refreshedAt = window.AppTime.formatTime(new Date(), { hour: '2-digit', minute: '2-digit' });
            if (status) status.textContent = `${Number(data.totalElements || 0).toLocaleString()}건 · ${buildFilterSummary()} · 마지막 갱신 ${refreshedAt}`;
        } catch (error) {
            renderError(error.message || `${config.errorLabel} 조회에 실패했습니다.`);
        } finally {
            setLoading(false);
        }
    };

    const filenameFrom = response => {
        const disposition = response.headers.get('Content-Disposition') || '';
        const encoded = disposition.match(/filename\*=UTF-8''([^;]+)/i);
        if (encoded) return decodeURIComponent(encoded[1]);
        const plain = disposition.match(/filename="?([^";]+)"?/i);
        return plain ? plain[1] : config.exportFilename;
    };

    const exportCsv = async () => {
        const originalText = exportCsvButton.textContent;
        exportCsvButton.disabled = true;
        exportCsvButton.textContent = '내보내는 중...';
        try {
            const filters = collectFilters();
            delete filters.size;
            const response = await window.Api.request('GET', config.exportEndpoint, {
                params: filters,
                headers: { Accept: 'text/csv' },
                raw: true
            });
            const url = URL.createObjectURL(await response.blob());
            const link = document.createElement('a');
            link.href = url;
            link.download = filenameFrom(response);
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
            window.Toast.success('CSV 파일을 내려받았습니다.');
        } catch (error) {
            window.Toast.error(error.message || 'CSV 내보내기에 실패했습니다.');
        } finally {
            exportCsvButton.disabled = false;
            exportCsvButton.textContent = originalText;
        }
    };

    document.addEventListener('DOMContentLoaded', () => {
        relabelSelectOptions();
        initializeFormFromQuery();
        form.addEventListener('submit', event => { event.preventDefault(); loadAuditLogs(0); });
        document.getElementById('resetFiltersButton').addEventListener('click', () => {
            form.reset();
            document.getElementById('size').value = '20';
            loadAuditLogs(0);
        });
        prevPageButton.addEventListener('click', () => { if (currentPage > 0) loadAuditLogs(currentPage - 1); });
        nextPageButton.addEventListener('click', () => { if (currentPage + 1 < currentTotalPages) loadAuditLogs(currentPage + 1); });
        exportCsvButton?.addEventListener('click', exportCsv);
        loadAuditLogs(getInitialPage());
    });
})();
