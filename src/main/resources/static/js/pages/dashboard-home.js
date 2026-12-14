(() => {
    const page = document.getElementById('homePage');
    if (!page) return;

    const role = page.dataset.role;
    const kindergartenId = page.dataset.kindergartenId;
    const isStaff = role === 'PRINCIPAL' || role === 'TEACHER';
    const PERIODS = { week: { days: 7, label: '최근 7일' }, month: { days: 30, label: '최근 30일' } };
    const ACTIVE_PARENT_APPLICATION = new Set(['PENDING', 'WAITLISTED', 'OFFERED']);

    let period = 'week';
    let loading = false;

    function setText(id, value) {
        const element = document.getElementById(id);
        if (element) element.textContent = value ?? '-';
    }

    function dateRange(days) {
        const endDate = window.AppTime.todayInputValue();
        const start = new Date(`${endDate}T00:00:00Z`);
        start.setUTCDate(start.getUTCDate() - (days - 1));
        return { startDate: start.toISOString().slice(0, 10), endDate };
    }

    function eachDate({ startDate, endDate }) {
        const dates = [];
        const cursor = new Date(`${startDate}T00:00:00Z`);
        while (cursor.toISOString().slice(0, 10) <= endDate) {
            dates.push(cursor.toISOString().slice(0, 10));
            cursor.setUTCDate(cursor.getUTCDate() + 1);
        }
        return dates;
    }

    function countCreatedWithin(items, { startDate, endDate }) {
        return (items || []).filter((item) => {
            const day = item.createdAt?.slice(0, 10);
            return day && day >= startDate && day <= endDate;
        }).length;
    }

    /** null을 돌려주면 화면에 '-'로 남기고 상태 줄에 일부 실패를 알린다. */
    async function settle(loader) {
        try {
            return await loader();
        } catch (error) {
            window.AppLog?.error('홈 지표 로드 실패:', error);
            return null;
        }
    }

    async function principalAttendanceRate() {
        const stats = await window.Api.get('/api/v1/dashboard/statistics');
        const rate = period === 'month' ? stats.attendanceRate30Days : stats.attendanceRate7Days;
        return Number.isFinite(rate) ? rate : null;
    }

    async function scopedAttendanceRate(range) {
        const summary = await window.Api.get('/api/v1/attendance/dashboard-summary', range);
        return Number.isFinite(summary?.attendanceRate) ? summary.attendanceRate : null;
    }

    /** 요약 API를 쓸 수 없을 때만 반별 일일 출결을 모아 계산한다. 요청 수가 많으므로 마지막 수단이다. */
    async function attendanceRateFromDailyRecords(range) {
        const classrooms = await window.Api.get('/api/v1/classrooms', { kindergartenId });
        if (!classrooms?.length) return null;

        let present = 0;
        let total = 0;
        for (const date of eachDate(range)) {
            const daily = await Promise.all(classrooms.map((classroom) =>
                window.Api.get('/api/v1/attendance/daily', { date, classroomId: classroom.id }).catch(() => [])));
            daily.flat().forEach((record) => {
                total += 1;
                if (record.status === 'PRESENT' || record.status === 'LATE') present += 1;
            });
        }
        return total > 0 ? (present / total) * 100 : 0;
    }

    async function attendanceRate(range) {
        if (role === 'PRINCIPAL') {
            const rate = await settle(principalAttendanceRate);
            if (rate !== null) return rate;
        } else {
            const rate = await settle(() => scopedAttendanceRate(range));
            if (rate !== null) return rate;
        }
        return settle(() => attendanceRateFromDailyRecords(range));
    }

    async function pendingApplications() {
        if (!isStaff) {
            const mine = await window.Api.get('/api/v1/kid-applications/my');
            return (mine || []).filter((application) => ACTIVE_PARENT_APPLICATION.has(application.status)).length;
        }
        const kidApplications = await window.Api.get('/api/v1/kid-applications/pending', { kindergartenId });
        let count = (kidApplications || []).length;
        if (role === 'PRINCIPAL') {
            const teacherApplications = await window.Api.get('/api/v1/kindergarten-applications/pending', { kindergartenId });
            count += (teacherApplications || []).length;
        }
        return count;
    }

    async function recentNotepads(range) {
        const result = await window.Api.get('/api/v1/notepads', { page: 0, size: 200 });
        return countCreatedWithin(result?.content, range);
    }

    async function recentAnnouncements(range) {
        const result = await window.Api.get('/api/v1/announcements', { kindergartenId, page: 0, size: 200 });
        return countCreatedWithin(result?.content, range);
    }

    function renderPeriod() {
        page.querySelectorAll('[data-period]').forEach((button) => {
            button.setAttribute('aria-pressed', String(button.dataset.period === period));
        });
        page.querySelectorAll('[data-period-label]').forEach((element) => {
            element.textContent = PERIODS[period].label;
        });
    }

    async function load() {
        if (loading) return;
        if (!kindergartenId) {
            setText('homeStatus', '소속 유치원이 정해지면 지표가 표시됩니다.');
            return;
        }

        loading = true;
        page.setAttribute('aria-busy', 'true');
        setText('homeStatus', '지표를 불러오는 중입니다.');
        const range = dateRange(PERIODS[period].days);

        try {
            const [rate, applications, notepads, announcements] = await Promise.all([
                attendanceRate(range),
                settle(pendingApplications),
                settle(() => recentNotepads(range)),
                settle(() => recentAnnouncements(range))
            ]);

            setText('statAttendanceRate', rate === null ? '-' : String(Math.round(rate)));
            setText('statApplicationsPending', applications);
            setText('statNotepads', notepads);
            setText('statAnnouncements', announcements);

            const failed = [rate, applications, notepads, announcements].some((value) => value === null);
            const updatedAt = window.AppTime.formatTime(new Date(), { hour: '2-digit', minute: '2-digit' });
            setText('homeStatus', failed
                ? `일부 지표를 불러오지 못했습니다 · ${updatedAt}`
                : `마지막 갱신 ${updatedAt}`);
        } finally {
            loading = false;
            page.setAttribute('aria-busy', 'false');
        }
    }

    page.querySelectorAll('[data-period]').forEach((button) => {
        button.addEventListener('click', () => {
            const next = button.dataset.period;
            if (next === period || loading || !PERIODS[next]) return;
            period = next;
            renderPeriod();
            load();
        });
    });

    document.body.addEventListener('dashboard-stats-changed', load);

    renderPeriod();
    load();
})();
