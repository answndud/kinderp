(() => {
    const page = document.getElementById('dashboardPage');
    const kindergartenId = page?.dataset.kindergartenId;

    function percent(value) {
        const numeric = Number(value);
        return Number.isFinite(numeric) ? Math.min(100, Math.max(0, numeric)) : 0;
    }

    function setText(id, value) {
        const element = document.getElementById(id);
        if (element) element.textContent = value ?? '-';
    }

    function renderMeter(meterId, valueId, rawValue) {
        const value = percent(rawValue);
        const meter = document.getElementById(meterId);
        if (meter) {
            meter.setAttribute('aria-valuenow', value.toFixed(1));
            meter.firstElementChild.style.width = `${value}%`;
        }
        setText(valueId, value.toFixed(1));
    }

    /** 대기 건수 배지: 0이면 회색, 있으면 경고색으로 눈에 띄게 한다. */
    function renderQueue(id, count, { danger = false } = {}) {
        const badge = document.getElementById(id);
        if (!badge) return;
        if (count === null) {
            badge.textContent = '확인 불가';
            badge.className = 'badge badge-neutral';
            return;
        }
        badge.textContent = count > 0 ? `${count}건 대기` : '없음';
        const tone = count > 0 ? (danger ? 'danger' : 'warning') : 'neutral';
        badge.className = `badge badge-${tone}`;
    }

    async function countOf(loader) {
        try {
            return await loader();
        } catch {
            return null;
        }
    }

    async function loadStatistics() {
        const stats = await window.Api.get('/api/v1/dashboard/statistics');
        setText('totalKids', stats.totalKids);
        setText('totalTeachers', stats.totalTeachers);
        setText('totalParents', stats.totalParents);
        setText('todayAttendanceCount', stats.todayAttendanceCount);
        setText('todayAttendanceMeta', stats.totalKids > 0
            ? `재원 ${stats.totalKids}명 중 ${Math.round((stats.todayAttendanceCount / stats.totalKids) * 100)}%`
            : '명');
        setText('totalAnnouncements', stats.totalAnnouncements);
        renderMeter('meter7Days', 'attendanceRate7Days', stats.attendanceRate7Days);
        renderMeter('meter30Days', 'attendanceRate30Days', stats.attendanceRate30Days);
        renderMeter('meterAnnouncement', 'announcementReadRate', stats.announcementReadRate);

        const notChecked = Math.max(0, stats.totalKids - stats.todayAttendanceCount);
        const attendanceBadge = document.getElementById('queueAttendance');
        if (attendanceBadge) {
            attendanceBadge.textContent = notChecked > 0 ? `미출석 ${notChecked}명` : '모두 출석';
            attendanceBadge.className = `badge badge-${notChecked > 0 ? 'info' : 'neutral'}`;
        }
    }

    async function loadQueues() {
        const kgParam = kindergartenId ? { kindergartenId } : undefined;
        const [requests, kidApps, teacherApps, outbox] = await Promise.all([
            countOf(async () => (await window.Api.get('/api/v1/attendance-requests/pending')).length),
            countOf(async () => (await window.Api.get('/api/v1/kid-applications/pending', kgParam)).length),
            countOf(async () => (await window.Api.get('/api/v1/kindergarten-applications/pending', kgParam)).length),
            countOf(async () => (await window.Api.get('/api/v1/notification-outbox/summary')).statusCounts?.DEAD_LETTER ?? 0)
        ]);
        renderQueue('queueAttendanceRequests', requests);
        renderQueue('queueKidApplications', kidApps);
        renderQueue('queueTeacherApplications', teacherApps);
        renderQueue('queueDeadLetters', outbox, { danger: true });
    }

    async function load() {
        try {
            await Promise.all([loadStatistics(), loadQueues()]);
            setText('dashboardStatus', `마지막 갱신 ${window.AppTime.formatTime(new Date(), { hour: '2-digit', minute: '2-digit' })}`);
        } catch (error) {
            setText('dashboardStatus', error.message || '지표를 불러오지 못했습니다.');
        }
    }

    load();
})();
