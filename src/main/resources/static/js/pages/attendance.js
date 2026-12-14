(() => {
    const page = document.getElementById('attendance-page');
    if (!page) return;

    const userRole = page.dataset.role || '';
    const isStaff = userRole === 'PRINCIPAL' || userRole === 'TEACHER';
    // 학부모 화면은 parent-attendance.js가 그린다(반 단위 출결에는 다른 가정의 아이가 포함된다).
    if (!isStaff) return;
    const dateInput = document.getElementById('selectedDate');
    const classroomSelect = document.getElementById('classroomFilter');
    const tableBody = document.getElementById('attendanceBody');
    const mobileList = document.getElementById('attendanceMobile');
    const statusLine = document.getElementById('attendanceStatus');

    const STATUSES = ['PRESENT', 'ABSENT', 'LATE', 'EARLY_LEAVE', 'SICK_LEAVE'];
    const escape = (value) => window.Html.escape(value);

    function setAttendanceStatus(message, isError = false) {
        statusLine.textContent = message;
        statusLine.classList.toggle('text-red-600', isError);
        statusLine.classList.toggle('text-muted', !isError);
    }

    function renderMessage(message, isError = false) {
        const text = `<p class="empty-state-description${isError ? ' text-red-600' : ''}">${escape(message)}</p>`;
        tableBody.innerHTML = `<tr><td colspan="7"><div class="empty-state">${text}</div></td></tr>`;
        mobileList.innerHTML = `<div class="empty-state">${text}</div>`;
        summaryBand.classList.add('hidden');
    }

    function currentBadge(status) {
        return status
            ? window.Labels.badge('attendance', status)
            : '<span class="badge badge-neutral">미기록</span>';
    }

    function statusOptions(selected) {
        return STATUSES
            .map((value) => `<option value="${value}"${selected === value ? ' selected' : ''}>${escape(window.Labels.text('attendance', value))}</option>`)
            .join('');
    }

    function controls(row, kidName, { compact }) {
        const width = compact ? 'w-full' : '';
        const kidId = escape(row.kidId);
        return {
            status: `<select aria-label="${kidName} 출결 상태" class="attendance-status select ${compact ? 'w-full' : 'w-28'}" data-kid-id="${kidId}">${statusOptions(row.status || 'PRESENT')}</select>`,
            dropOff: `<input type="time" aria-label="${kidName} 등원 시간" class="drop-off-time input ${compact ? 'w-full' : 'w-32'}" data-kid-id="${kidId}" value="${escape(row.dropOffTime || '')}">`,
            pickUp: `<input type="time" aria-label="${kidName} 하원 시간" class="pick-up-time input ${compact ? 'w-full' : 'w-32'}" data-kid-id="${kidId}" value="${escape(row.pickUpTime || '')}">`,
            note: `<input type="text" aria-label="${kidName} 출결 메모" class="attendance-note input ${width || 'w-48'}" data-kid-id="${kidId}" placeholder="결석·지각 사유" value="${escape(row.note || '')}">`,
            save: `<button type="button" data-action="saveAttendance" data-kid-id="${kidId}" class="btn btn-primary btn-sm${compact ? ' btn-block' : ''}">저장</button>`
        };
    }

    function renderTableRow(row, index) {
        const kidName = escape(row.kidName || '이름 없음');
        const c = controls(row, kidName, { compact: false });
        return `<tr data-attendance-row="${escape(row.kidId)}">
            <td class="whitespace-nowrap"><span class="mr-3 inline-block w-6 tabular-nums text-subtle" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span><span class="cell-primary">${kidName}</span></td>
            <td data-current-status>${currentBadge(row.status)}</td>
            <td>${c.status}</td>
            <td>${c.dropOff}</td>
            <td>${c.pickUp}</td>
            <td>${c.note}</td>
            <td class="text-right">${c.save}</td>
        </tr>`;
    }

    function renderMobileRow(row, index) {
        const kidName = escape(row.kidName || '이름 없음');
        const c = controls(row, kidName, { compact: true });
        return `<div class="space-y-3 px-6 py-4" data-attendance-row="${escape(row.kidId)}">
            <div class="flex items-center justify-between gap-3">
                <p class="cell-primary"><span class="mr-2 tabular-nums text-subtle" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>${kidName}</p>
                <span data-current-status>${currentBadge(row.status)}</span>
            </div>
            <div class="grid grid-cols-2 gap-2">
                <div class="col-span-2">${c.status}</div>
                ${c.dropOff}
                ${c.pickUp}
                <div class="col-span-2">${c.note}</div>
            </div>
            ${c.save}
        </div>`;
    }

    const summaryBand = document.getElementById('attendanceSummary');

    function renderSummary(rows) {
        const count = (...keys) => rows.filter((row) => keys.includes(row.status)).length;
        document.getElementById('sumTotal').textContent = rows.length;
        document.getElementById('sumAttended').textContent = count('PRESENT', 'LATE');
        document.getElementById('sumAbsent').textContent = count('ABSENT', 'SICK_LEAVE');
        document.getElementById('sumNone').textContent = rows.filter((row) => !row.status).length;
        summaryBand.classList.remove('hidden');
    }

    function summarize(rows) {
        const counts = rows.reduce((acc, row) => {
            const key = row.status || 'NONE';
            acc[key] = (acc[key] || 0) + 1;
            return acc;
        }, {});
        const attended = (counts.PRESENT || 0) + (counts.LATE || 0);
        const parts = [`${rows.length}명`, `출석·지각 ${attended}명`];
        if (counts.ABSENT || counts.SICK_LEAVE) parts.push(`결석·병결 ${(counts.ABSENT || 0) + (counts.SICK_LEAVE || 0)}명`);
        if (counts.NONE) parts.push(`미기록 ${counts.NONE}명`);
        parts.push(`마지막 갱신 ${window.AppTime.formatTime(new Date(), { hour: '2-digit', minute: '2-digit' })}`);
        return parts.join(' · ');
    }

    async function loadAttendance() {
        const date = dateInput.value;
        const classroomId = classroomSelect.value;
        if (!classroomId) {
            setAttendanceStatus('반을 선택하면 원생별 출결을 확인할 수 있습니다.');
            renderMessage('반을 선택하면 출결 목록이 표시됩니다.');
            return;
        }

        setAttendanceStatus('출결 목록을 불러오는 중입니다.');
        let rows;
        try {
            const data = await window.Api.get('/api/v1/attendance/daily', { date, classroomId });
            rows = Array.isArray(data) ? data : [];
        } catch (error) {
            setAttendanceStatus(error.message || '출결 목록을 불러오지 못했습니다.', true);
            renderMessage('출결 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.', true);
            return;
        }

        if (rows.length === 0) {
            setAttendanceStatus('선택한 반에 표시할 출결 대상이 없습니다.');
            renderMessage('선택한 반에 표시할 출결 대상이 없습니다.');
            return;
        }

        setAttendanceStatus(summarize(rows));
        renderSummary(rows);
        tableBody.innerHTML = rows.map(renderTableRow).join('');
        mobileList.innerHTML = rows.map(renderMobileRow).join('');
    }

    async function loadClassrooms() {
        try {
            const me = await window.Api.get('/api/v1/members/me');
            if (!me?.kindergartenId) {
                classroomSelect.innerHTML = '<option value="">소속 유치원이 없습니다</option>';
                return;
            }
            const data = await window.Api.get('/api/v1/classrooms', { kindergartenId: me.kindergartenId });
            const classrooms = Array.isArray(data) ? data : (data?.content || []);
            classroomSelect.replaceChildren(new Option(classrooms.length ? '반을 선택하세요' : '등록된 반이 없습니다', ''));
            classrooms.forEach((classroom) => classroomSelect.add(new Option(classroom.name, classroom.id)));
            if (classrooms.length > 0) {
                classroomSelect.value = String(classrooms[0].id);
            }
        } catch (error) {
            classroomSelect.innerHTML = '<option value="">반 목록을 불러오지 못했습니다</option>';
            setAttendanceStatus('반 목록을 불러오지 못했습니다. 새로고침 후 다시 시도하세요.', true);
            throw error;
        }
    }

    function shiftDate(value, days) {
        const [year, month, day] = value.split('-').map(Number);
        const date = new Date(Date.UTC(year, month - 1, day + days));
        return date.toISOString().slice(0, 10);
    }

    async function showBulkModal(type) {
        const date = dateInput.value;
        const classroomId = classroomSelect.value;
        if (!classroomId) {
            window.Toast.error('일괄 변경하려면 먼저 반을 선택해 주세요.');
            return;
        }

        const label = type === 'absent' ? '결석' : '출석';
        let note = '';
        if (type === 'absent') {
            const result = await window.UI.promptTextarea({
                title: '전체 결석 처리',
                label: `${date} 이 반 원생 전체를 결석으로 기록합니다. 사유를 입력해 주세요.`,
                placeholder: '예) 개인 사정, 병결 등',
                confirmText: '적용',
                cancelText: '취소'
            });
            if (!result.isConfirmed) return;
            note = result.value || '';
        } else {
            const ok = await window.UI.confirm({
                title: '전체 출석 처리',
                text: `${date} 이 반 원생 전체를 출석으로 기록할까요?`,
                confirmText: '적용',
                cancelText: '취소',
                icon: 'question'
            });
            if (!ok) return;
        }

        try {
            await window.Api.post('/api/v1/attendance/bulk', {
                classroomId: Number(classroomId),
                date,
                status: type === 'absent' ? 'ABSENT' : 'PRESENT',
                note: note || null
            });
            window.Toast.success(`전체 ${label} 처리를 완료했습니다.`);
            await loadAttendance();
        } catch (error) {
            window.Toast.error(error.message || '일괄 처리에 실패했습니다.');
        }
    }

    async function saveAttendance(kidId, trigger) {
        const scope = trigger?.closest('[data-attendance-row]') || document.querySelector(`[data-attendance-row="${kidId}"]`);
        if (!scope) {
            window.Toast.error('저장할 출결 행을 찾지 못했습니다. 화면을 새로고침한 뒤 다시 시도해 주세요.');
            return;
        }

        const status = scope.querySelector('.attendance-status').value;
        const payload = {
            kidId,
            date: dateInput.value,
            status,
            dropOffTime: scope.querySelector('.drop-off-time').value || null,
            pickUpTime: scope.querySelector('.pick-up-time').value || null,
            note: scope.querySelector('.attendance-note').value || null
        };

        if (trigger) trigger.disabled = true;
        try {
            await window.Api.post('/api/v1/attendance/upsert', payload);
            document.querySelectorAll(`[data-attendance-row="${kidId}"] [data-current-status]`)
                .forEach((cell) => { cell.innerHTML = currentBadge(status); });
            window.Toast.success('출결 정보를 저장했습니다.');
        } catch (error) {
            window.Toast.error(error.message || '저장에 실패했습니다.');
        } finally {
            if (trigger) trigger.disabled = false;
        }
    }

    // app.js의 data-action 디스패처가 이름으로 찾는 전역 핸들러
    window.showBulkModal = showBulkModal;
    window.saveAttendance = saveAttendance;
    window.loadAttendance = loadAttendance;

    document.addEventListener('DOMContentLoaded', async () => {
        if (isStaff) document.getElementById('quickActions').classList.remove('hidden');

        // 날짜는 UTC가 아니라 서비스 시간대(Asia/Seoul) 기준으로 맞춘다.
        dateInput.value = window.AppTime.todayInputValue();

        document.getElementById('prevDay').addEventListener('click', () => {
            dateInput.value = shiftDate(dateInput.value, -1);
            loadAttendance();
        });
        document.getElementById('nextDay').addEventListener('click', () => {
            dateInput.value = shiftDate(dateInput.value, 1);
            loadAttendance();
        });
        dateInput.addEventListener('change', loadAttendance);
        classroomSelect.addEventListener('change', loadAttendance);

        try {
            await loadClassrooms();
        } catch {
            renderMessage('반 목록을 불러오지 못했습니다.', true);
            return;
        }
        loadAttendance();
    });
})();
