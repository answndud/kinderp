(() => {
    const page = document.getElementById('settings-page');
    if (!page) return;

    const escape = window.Html.escape;
    const sessionList = document.getElementById('sessionList');
    const sessionError = document.getElementById('sessionErrorBanner');
    const revokeOthersButton = document.getElementById('revokeOtherSessionsButton');

    function setFormBusy(form, busy, idleLabel) {
        form.setAttribute('aria-busy', String(busy));
        const button = form.querySelector('button[type="submit"]');
        if (!button) return;
        button.disabled = busy;
        button.textContent = busy ? '처리 중…' : idleLabel;
    }

    function validatePasswords(password, confirmation) {
        if (password !== confirmation) {
            window.Toast.error('새 비밀번호와 확인 비밀번호가 일치하지 않습니다.');
            return false;
        }
        if (password.length < 8) {
            window.Toast.error('비밀번호는 최소 8자 이상이어야 합니다.');
            return false;
        }
        return true;
    }

    function bindPasswordForms() {
        const passwordForm = document.getElementById('passwordForm');
        const bootstrapForm = document.getElementById('bootstrapPasswordForm');

        passwordForm?.addEventListener('submit', async (event) => {
            event.preventDefault();
            const currentPassword = document.getElementById('currentPassword').value;
            const newPassword = document.getElementById('newPassword').value;
            const confirmPassword = document.getElementById('confirmPassword').value;
            if (!validatePasswords(newPassword, confirmPassword)) return;

            setFormBusy(passwordForm, true, '비밀번호 변경');
            try {
                await window.Api.patch('/api/v1/members/password', { currentPassword, newPassword });
                // 로그아웃 폼 제출로 화면이 바뀌므로 토스트 대신 확인 대화상자로 알린다.
                await window.UI.success('비밀번호가 변경되었습니다. 다시 로그인해 주세요.');
                document.getElementById('logoutAfterPasswordChange').submit();
            } catch (error) {
                window.Toast.error(error.message || '비밀번호 변경에 실패했습니다.');
                setFormBusy(passwordForm, false, '비밀번호 변경');
            }
        });

        bootstrapForm?.addEventListener('submit', async (event) => {
            event.preventDefault();
            const newPassword = document.getElementById('bootstrapNewPassword').value;
            const confirmPassword = document.getElementById('bootstrapConfirmPassword').value;
            if (!validatePasswords(newPassword, confirmPassword)) return;

            setFormBusy(bootstrapForm, true, '로컬 비밀번호 설정');
            try {
                await window.Api.post('/api/v1/members/password/bootstrap', { newPassword });
                await window.UI.success('로컬 비밀번호가 설정되었습니다. 이제 이메일/비밀번호 로그인도 사용할 수 있습니다.');
                window.location.reload();
            } catch (error) {
                window.Toast.error(error.message || '로컬 비밀번호 설정에 실패했습니다.');
                setFormBusy(bootstrapForm, false, '로컬 비밀번호 설정');
            }
        });
    }

    function setSessionError(message) {
        sessionError.textContent = message || '';
        sessionError.classList.toggle('hidden', !message);
    }

    function formatDateTime(value) {
        if (!value) return '-';
        const date = window.AppTime.parse(value);
        if (Number.isNaN(date.getTime())) return '-';
        return window.AppTime.formatTime(date, {
            year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
        });
    }

    function renderSessionMessage(message) {
        sessionList.innerHTML = `<p class="px-5 py-6 text-sm text-gray-500">${escape(message)}</p>`;
        sessionList.setAttribute('aria-busy', 'false');
    }

    function sessionRow(session) {
        const deviceLabel = session.deviceLabel || '알 수 없는 기기';
        const current = Boolean(session.current);
        const badge = current
            ? '<span class="badge badge-success">현재 기기</span>'
            : '<span class="badge badge-neutral">다른 기기</span>';
        const meta = [
            ['IP', session.clientIp || '알 수 없음'],
            ['세션 ID', `${(session.sessionId || '').slice(0, 8)}…`],
            ['최초 로그인', formatDateTime(session.createdAt)],
            ['최근 활동', formatDateTime(session.lastSeenAt)],
            ['토큰 갱신', formatDateTime(session.lastRefreshedAt)],
            ['만료 예정', formatDateTime(session.expiresAt)]
        ].map(([label, value]) => `<div><dt class="inline text-gray-500">${label}</dt> <dd class="inline text-gray-700">${escape(value)}</dd></div>`).join('');

        return `<div class="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
            <div class="min-w-0 space-y-2">
                <div class="flex flex-wrap items-center gap-2">
                    <h3 class="text-sm font-medium text-gray-900">${escape(deviceLabel)}</h3>${badge}
                </div>
                <dl class="grid gap-x-5 gap-y-1 text-xs sm:grid-cols-2">${meta}</dl>
                <p class="break-all text-xs text-gray-400">${escape(session.userAgent || '기기 정보 없음')}</p>
            </div>
            <button type="button" class="js-revoke-session-button btn btn-danger-ghost btn-sm self-start"
                    data-session-id="${escape(session.sessionId)}" data-current="${current}"
                    data-device-label="${escape(deviceLabel)}">${current ? '이 기기 로그아웃' : '세션 종료'}</button>
        </div>`;
    }

    function renderSessions(sessions) {
        revokeOthersButton.disabled = !sessions.some((session) => !session.current);
        if (!sessions.length) {
            renderSessionMessage('현재 계정에 연결된 활성 세션이 없습니다. 다시 로그인하면 기기별 세션 정보가 표시됩니다.');
            return;
        }
        sessionList.innerHTML = sessions.map(sessionRow).join('');
        sessionList.setAttribute('aria-busy', 'false');
    }

    async function loadSessions() {
        setSessionError('');
        sessionList.setAttribute('aria-busy', 'true');
        sessionList.innerHTML = '<p class="px-5 py-6 text-sm text-gray-500">활성 세션을 불러오는 중입니다.</p>';
        try {
            const sessions = await window.Api.get('/api/v1/auth/sessions');
            renderSessions(Array.isArray(sessions) ? sessions : []);
        } catch (error) {
            revokeOthersButton.disabled = true;
            setSessionError(error.message || '활성 세션 목록을 불러오지 못했습니다.');
            renderSessionMessage('활성 세션을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
        }
    }

    async function revokeSession(button) {
        if (button.dataset.processing === 'true') return;
        const current = button.dataset.current === 'true';
        const label = button.dataset.deviceLabel || '알 수 없는 기기';
        const confirmed = await window.UI.confirm({
            title: current ? '이 기기에서 로그아웃할까요?' : `${label} 세션을 종료할까요?`,
            text: current ? '현재 기기의 로그인 정보가 모두 무효화됩니다.' : '해당 기기는 즉시 다시 로그인해야 합니다.',
            icon: 'warning',
            confirmText: current ? '이 기기 로그아웃' : '세션 종료'
        });
        if (!confirmed) return;

        button.dataset.processing = 'true';
        button.disabled = true;
        try {
            await window.Api.delete(`/api/v1/auth/sessions/${encodeURIComponent(button.dataset.sessionId)}`);
            if (current) {
                window.location.href = '/login';
                return;
            }
            window.Toast.success('선택한 세션을 종료했습니다.');
            await loadSessions();
        } catch (error) {
            setSessionError(error.message || '세션 종료에 실패했습니다.');
            button.disabled = false;
            delete button.dataset.processing;
        }
    }

    sessionList.addEventListener('click', (event) => {
        const button = event.target.closest('.js-revoke-session-button');
        if (button) revokeSession(button);
    });

    revokeOthersButton.addEventListener('click', async () => {
        if (revokeOthersButton.disabled || revokeOthersButton.dataset.processing === 'true') return;
        const confirmed = await window.UI.confirm({
            title: '다른 기기 세션을 모두 종료할까요?',
            text: '현재 기기를 제외한 모든 세션이 즉시 만료됩니다.',
            icon: 'warning',
            confirmText: '다른 기기 로그아웃'
        });
        if (!confirmed) return;

        revokeOthersButton.dataset.processing = 'true';
        revokeOthersButton.disabled = true;
        try {
            await window.Api.delete('/api/v1/auth/sessions/others');
            window.Toast.success('다른 기기 세션을 모두 종료했습니다.');
            await loadSessions();
        } catch (error) {
            revokeOthersButton.disabled = false;
            setSessionError(error.message || '다른 기기 세션 종료에 실패했습니다.');
        } finally {
            delete revokeOthersButton.dataset.processing;
        }
    });

    document.querySelectorAll('.js-unlink-social-button').forEach((button) => {
        button.addEventListener('click', async () => {
            if (button.dataset.processing === 'true') return;
            const provider = button.dataset.provider;
            const label = button.dataset.providerLabel;
            const confirmed = await window.UI.confirm({
                title: `${label} 연결을 해제할까요?`,
                text: '해제 후에는 해당 소셜 로그인으로 더 이상 로그인할 수 없습니다.',
                icon: 'warning',
                confirmText: '연결 해제'
            });
            if (!confirmed) return;

            button.dataset.processing = 'true';
            button.disabled = true;
            try {
                await window.Api.delete(`/api/v1/members/social-link/${encodeURIComponent(provider)}`);
                window.location.href = `/settings?socialLinkStatus=success&reason=unlinked&provider=${encodeURIComponent(provider)}`;
            } catch (error) {
                window.Toast.error(error.message || '소셜 연결 해제에 실패했습니다.');
                button.disabled = false;
                delete button.dataset.processing;
            }
        });
    });

    bindPasswordForms();
    loadSessions();
})();
