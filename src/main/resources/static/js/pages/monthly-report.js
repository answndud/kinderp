(() => {
    const page = document.getElementById('monthly-report-page');
    if (!page) return;

    const form = document.getElementById('monthlyReportForm');
    const monthPicker = document.getElementById('monthPicker');
    const classroomSelect = document.getElementById('classroomSelect');
    const body = document.getElementById('monthlyReportBody');
    const title = document.getElementById('reportTitle');
    const subtitle = document.getElementById('reportSubtitle');
    const escape = (value) => window.Html.escape(value);

    const currentSeoulMonth = () => window.AppTime.todayInputValue().slice(0, 7);

    const setMessage = (message, isError = false) => {
        body.innerHTML = `<tr><td colspan="8"><div class="empty-state"><p class="empty-state-description${isError ? ' text-red-600' : ''}">${escape(message)}</p></div></td></tr>`;
    };

    const count = (value) => escape(Number(value || 0));

    const renderRow = (kid) => {
        const total = Number(kid.totalDays || 0);
        const attended = Number(kid.presentDays || 0) + Number(kid.lateDays || 0);
        const rate = total > 0 ? `${Math.round((attended / total) * 100)}%` : '-';
        return `<tr>
            <td class="cell-primary whitespace-nowrap">${escape(kid.kidName)}</td>
            <td class="num">${count(kid.presentDays)}</td>
            <td class="num">${count(kid.absentDays)}</td>
            <td class="num">${count(kid.lateDays)}</td>
            <td class="num">${count(kid.earlyLeaveDays)}</td>
            <td class="num">${count(kid.sickLeaveDays)}</td>
            <td class="num">${count(kid.totalDays)}</td>
            <td class="num font-semibold text-ink">${rate}</td>
        </tr>`;
    };

    const renderTotal = (kids) => {
        const sum = (key) => kids.reduce((acc, kid) => acc + Number(kid[key] || 0), 0);
        const total = sum('totalDays');
        const attended = sum('presentDays') + sum('lateDays');
        const rate = total > 0 ? `${Math.round((attended / total) * 100)}%` : '-';
        return `<tr class="border-t border-rule">
            <th scope="row" class="px-6 py-4 text-left text-2xs font-semibold uppercase tracking-wider text-ink">합계</th>
            <td class="num font-semibold">${sum('presentDays')}</td>
            <td class="num font-semibold">${sum('absentDays')}</td>
            <td class="num font-semibold">${sum('lateDays')}</td>
            <td class="num font-semibold">${sum('earlyLeaveDays')}</td>
            <td class="num font-semibold">${sum('sickLeaveDays')}</td>
            <td class="num font-semibold">${total}</td>
            <td class="num font-semibold">${rate}</td>
        </tr>`;
    };

    const loadMonthlyReport = async () => {
        const selectedMonth = monthPicker.value;
        const classroomId = classroomSelect.value;
        if (!selectedMonth || !classroomId) {
            setMessage('반과 월을 선택하면 원생별 출결 요약이 표시됩니다.');
            return;
        }

        const [year, month] = selectedMonth.split('-').map(Number);
        body.setAttribute('aria-busy', 'true');
        setMessage('리포트를 불러오는 중입니다.');
        try {
            const report = await window.Api.get(
                `/api/v1/attendance/classroom/${encodeURIComponent(classroomId)}/monthly-report`,
                { year, month }
            );
            title.textContent = `${report.classroomName} 출석 리포트`;
            subtitle.textContent = `${report.year}년 ${String(report.month).padStart(2, '0')}월 · 출석률은 출석과 지각을 합산한 비율입니다.`;
            if (!report.kids?.length) {
                setMessage('선택한 조건에 표시할 원생 출결 기록이 없습니다.');
                return;
            }
            body.innerHTML = report.kids.map(renderRow).join('') + renderTotal(report.kids);
        } catch (error) {
            setMessage(error.message || '월간 리포트를 불러오지 못했습니다. 잠시 후 다시 조회해 주세요.', true);
        } finally {
            body.setAttribute('aria-busy', 'false');
        }
    };

    const loadClassrooms = async () => {
        try {
            const me = await window.Api.get('/api/v1/members/me');
            if (!me?.kindergartenId) return [];
            const data = await window.Api.get('/api/v1/classrooms', { kindergartenId: me.kindergartenId });
            return Array.isArray(data) ? data : (data?.content || []);
        } catch (error) {
            window.AppLog?.error('반 목록 로드 실패:', error);
            return null;
        }
    };

    form.addEventListener('submit', (event) => {
        event.preventDefault();
        loadMonthlyReport();
    });

    document.addEventListener('DOMContentLoaded', async () => {
        monthPicker.value = currentSeoulMonth();
        const classrooms = await loadClassrooms();
        if (classrooms === null) {
            classroomSelect.innerHTML = '<option value="">반 목록을 불러오지 못했습니다</option>';
            setMessage('반 목록을 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.', true);
            return;
        }
        classroomSelect.replaceChildren(new Option(classrooms.length ? '반을 선택하세요' : '등록된 반이 없습니다', ''));
        classrooms.forEach((classroom) => classroomSelect.add(new Option(classroom.name, classroom.id)));
        if (classrooms.length) {
            classroomSelect.value = String(classrooms[0].id);
            loadMonthlyReport();
        }
    });

    window.loadMonthlyReport = loadMonthlyReport;
})();
