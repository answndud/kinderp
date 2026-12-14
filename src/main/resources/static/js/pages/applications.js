document.addEventListener('DOMContentLoaded', () => {
    const pageRoot = document.getElementById('applications-page');
    const currentKindergartenId = Number(pageRoot?.dataset.kindergartenId) || null;
    const currentRole = pageRoot?.dataset.role || null;
    const currentStatus = pageRoot?.dataset.status || null;

    const trigger = (eventName) => {
        if (window.htmx) window.htmx.trigger(document.body, eventName);
    };
    const refreshApplications = () => trigger('applications-changed');
    const notifyRefresh = () => trigger('notifications-changed');
    const afterChange = ({ stats = false } = {}) => {
        refreshApplications();
        notifyRefresh();
        if (stats) trigger('dashboard-stats-changed');
    };

    const fetchList = async (url, params) => {
        try {
            const data = await window.Api.get(url, params);
            return Array.isArray(data) ? data : (data?.content || []);
        } catch (error) {
            window.AppLog?.warn('목록 조회 실패:', url, error);
            return [];
        }
    };

    const setOptions = (selectEl, placeholderText, items, labelFn) => {
        if (!selectEl) return;
        selectEl.replaceChildren(new Option(placeholderText, ''));
        (items || []).forEach((item) => {
            selectEl.add(new Option(labelFn ? labelFn(item) : item.name, item.id));
        });
    };

    /** 실패 시 서버 메시지를 토스트로 보여 주고 false를 돌려준다. */
    const run = async (call, successMessage) => {
        try {
            await call();
            window.Toast.success(successMessage);
            return true;
        } catch (error) {
            window.Toast.error(error.message || '요청 중 오류가 발생했습니다.');
            return false;
        }
    };

    // 페이지별 업무 액션이 공통 data-action 이벤트 위임과 연결될 수 있도록 공개한다.
    window.Applications = {
        refresh: refreshApplications,
        notifyRefresh,

        async approveTeacher(applicationId) {
            await window.Api.put(`/api/v1/kindergarten-applications/${applicationId}/approve`);
            afterChange({ stats: true });
        },

        async applyTeacher(kindergartenId, message) {
            await window.Api.post('/api/v1/kindergarten-applications', {
                kindergartenId: Number(kindergartenId),
                message: message && message.trim() !== '' ? message : null
            });
            afterChange({ stats: true });
        },

        async applyParent(payload) {
            await window.Api.post('/api/v1/kid-applications', payload);
            afterChange({ stats: true });
        },

        async loadKindergartens(selectEl) {
            const kindergartens = await fetchList('/api/v1/kindergartens');
            setOptions(selectEl, kindergartens.length ? '유치원을 선택하세요' : '신청 가능한 유치원이 없습니다', kindergartens,
                (item) => `${item.name} · ${item.address || '주소 미등록'}`);
        },

        async loadClassroomsByKindergarten(selectEl, kindergartenId) {
            if (!kindergartenId) {
                setOptions(selectEl, '유치원을 먼저 선택하세요', [], null);
                return;
            }
            const classrooms = await fetchList('/api/v1/classrooms', { kindergartenId });
            setOptions(selectEl, '희망 반을 선택하세요', classrooms, (item) => item.name);
        },

        async loadCurrentClassroomOptions() {
            if (!currentKindergartenId) return {};
            const classrooms = await fetchList('/api/v1/classrooms', { kindergartenId: currentKindergartenId });
            return classrooms.reduce((options, classroom) => {
                options[classroom.id] = classroom.name;
                return options;
            }, {});
        },

        async initPendingForms() {
            const teacherForm = document.getElementById('teacher-apply-form');
            if (teacherForm && !teacherForm.dataset.bound) {
                teacherForm.dataset.bound = 'true';
                const teacherSelect = document.getElementById('teacher-kindergarten-select');
                await this.loadKindergartens(teacherSelect);

                teacherForm.addEventListener('submit', async (event) => {
                    event.preventDefault();
                    const kindergartenId = teacherSelect.value;
                    const message = document.getElementById('teacher-apply-message')?.value || '';
                    if (!kindergartenId) {
                        window.Toast.error('지원할 유치원을 선택해 주세요.');
                        return;
                    }
                    const ok = await run(() => this.applyTeacher(kindergartenId, message), '유치원 지원 신청이 접수되었습니다.');
                    if (ok) teacherForm.reset();
                });
            }

            const parentForm = document.getElementById('parent-apply-form');
            if (parentForm && !parentForm.dataset.bound) {
                parentForm.dataset.bound = 'true';
                const parentKindergartenSelect = document.getElementById('parent-kindergarten-select');
                const preferredClassroomSelect = document.getElementById('parent-preferred-classroom');

                await this.loadKindergartens(parentKindergartenSelect);
                await this.loadClassroomsByKindergarten(preferredClassroomSelect, parentKindergartenSelect.value);

                parentKindergartenSelect.addEventListener('change', async () => {
                    await this.loadClassroomsByKindergarten(preferredClassroomSelect, parentKindergartenSelect.value);
                });

                parentForm.addEventListener('submit', async (event) => {
                    event.preventDefault();
                    const kindergartenId = parentKindergartenSelect.value;
                    if (!kindergartenId) {
                        window.Toast.error('신청할 유치원을 선택해 주세요.');
                        return;
                    }
                    const preferredClassroomId = preferredClassroomSelect.value;
                    const notes = document.getElementById('parent-notes')?.value || '';
                    const payload = {
                        kindergartenId: Number(kindergartenId),
                        kidName: document.getElementById('parent-kid-name')?.value || '',
                        birthDate: document.getElementById('parent-birth-date')?.value || '',
                        gender: document.getElementById('parent-gender')?.value || '',
                        preferredClassroomId: preferredClassroomId ? Number(preferredClassroomId) : null,
                        notes: notes.trim() !== '' ? notes : null
                    };
                    const ok = await run(() => this.applyParent(payload), '입학 신청이 접수되었습니다.');
                    if (ok) {
                        parentForm.reset();
                        await this.loadClassroomsByKindergarten(preferredClassroomSelect, parentKindergartenSelect.value);
                    }
                });
            }
        },

        async uiApproveTeacher(applicationId, teacherName) {
            const ok = await window.UI.confirm({
                title: '교사 지원 승인',
                text: `${teacherName} 선생님의 지원을 승인할까요? 승인 후 소속 교사로 전환됩니다.`,
                confirmText: '승인',
                cancelText: '취소',
                icon: 'question'
            });
            if (!ok) return;
            const done = await run(() => window.Api.put(`/api/v1/kindergarten-applications/${applicationId}/approve`), '교사 지원을 승인했습니다.');
            if (done) afterChange({ stats: true });
        },

        async uiRejectTeacher(applicationId, teacherName) {
            const reason = await window.UI.promptTextarea({
                title: '교사 지원 거절',
                label: `${teacherName} 선생님에게 남길 거절 사유`,
                placeholder: '예) 이번 학기 정원이 마감되었습니다.',
                confirmText: '거절',
                required: true
            });
            if (!reason?.isConfirmed) return;
            const done = await run(
                () => window.Api.put(`/api/v1/kindergarten-applications/${applicationId}/reject`, { reason: reason.value.trim() }),
                '교사 지원을 거절했습니다.'
            );
            if (done) afterChange();
        },

        async uiCancelTeacher(applicationId, kindergartenName) {
            const ok = await window.UI.confirm({
                title: '지원 신청 취소',
                text: `${kindergartenName} 지원 신청을 취소할까요?`,
                confirmText: '신청 취소',
                cancelText: '유지',
                icon: 'warning'
            });
            if (!ok) return;
            const done = await run(() => window.Api.put(`/api/v1/kindergarten-applications/${applicationId}/cancel`), '지원 신청을 취소했습니다.');
            if (done) afterChange();
        },

        async uiApproveKid(applicationId, kidName) {
            const classroomOptions = await this.loadCurrentClassroomOptions();
            if (Object.keys(classroomOptions).length === 0) {
                window.Toast.error('배정 가능한 반을 먼저 등록해 주세요.');
                return;
            }
            const result = await window.UI.promptSelect({
                title: '입학 신청 승인',
                label: `${kidName} 원아를 배정할 반`,
                options: classroomOptions,
                placeholder: '반을 선택하세요',
                confirmText: '승인',
                required: true
            });
            if (!result?.isConfirmed) return;
            const done = await run(
                () => window.Api.put(`/api/v1/kid-applications/${applicationId}/approve`, { classroomId: Number(result.value) }),
                '입학 신청을 승인했습니다.'
            );
            if (done) afterChange({ stats: true });
        },

        async uiRejectKid(applicationId, kidName) {
            const reason = await window.UI.promptTextarea({
                title: '입학 신청 거절',
                label: `${kidName} 원아 신청의 거절 사유`,
                placeholder: '예) 현재 희망 반 정원이 마감되었습니다.',
                confirmText: '거절',
                required: true
            });
            if (!reason?.isConfirmed) return;
            const done = await run(
                () => window.Api.put(`/api/v1/kid-applications/${applicationId}/reject`, { reason: reason.value.trim() }),
                '입학 신청을 거절했습니다.'
            );
            if (done) afterChange();
        },

        async uiCancelKid(applicationId, kidName) {
            const ok = await window.UI.confirm({
                title: '입학 신청 취소',
                text: `${kidName} 원아의 입학 신청을 취소할까요?`,
                confirmText: '신청 취소',
                cancelText: '유지',
                icon: 'warning'
            });
            if (!ok) return;
            const done = await run(() => window.Api.put(`/api/v1/kid-applications/${applicationId}/cancel`), '입학 신청을 취소했습니다.');
            if (done) afterChange();
        }
    };

    // HTMX로 조각이 바뀌면 폼을 다시 바인딩한다.
    document.body.addEventListener('htmx:afterSwap', async (event) => {
        if (event.detail?.target?.id === 'pending-content') {
            await window.Applications.initPendingForms();
        }
    });

    window.Applications.initPendingForms().catch(() => {});

    // 대기 중인 교사·학부모는 승인되면 대시보드로 자동 이동한다.
    const shouldPoll = (currentRole === 'TEACHER' || currentRole === 'PARENT')
        && (currentStatus === 'PENDING' || !currentKindergartenId);
    if (shouldPoll) {
        window.setInterval(async () => {
            try {
                const me = await window.Api.get('/api/v1/members/me');
                if (me?.status === 'ACTIVE' && me?.kindergartenId) {
                    window.location.href = '/';
                }
            } catch {
                // 다음 주기에 다시 확인한다.
            }
        }, 10000);
    }
});
