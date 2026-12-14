/**
 * 학부모용 출결 화면: 내 자녀별 한 달 출결 기록.
 * 반 단위 API(/attendance/daily)는 교직원 전용이므로 자녀 단위 API만 쓴다.
 */
(() => {
    const root = document.getElementById('parentAttendance');
    if (!root) return;

    const monthInput = document.getElementById('parentMonth');
    const list = document.getElementById('parentAttendanceList');
    const status = document.getElementById('parentAttendanceStatus');
    const escape = (value) => window.Html.escape(value);

    function currentMonth() {
        const today = window.AppTime.todayInputValue();
        return today.slice(0, 7);
    }

    function time(value) {
        return value ? escape(String(value).slice(0, 5)) : '-';
    }

    function summary(records) {
        const count = (...statuses) => records.filter((r) => statuses.includes(r.status)).length;
        return [
            ['출석', count('PRESENT')],
            ['지각', count('LATE')],
            ['조퇴', count('EARLY_LEAVE')],
            ['결석·병결', count('ABSENT', 'SICK_LEAVE')]
        ];
    }

    function renderKid(kid, records) {
        const sorted = [...records].sort((a, b) => String(b.date).localeCompare(String(a.date)));
        const stats = summary(records)
            .map(([label, value]) => `<div class="stat !px-4 !py-4"><p class="stat-label">${label}</p><p class="stat-value !mt-2 !text-[32px]">${value}</p></div>`)
            .join('');
        const rows = sorted.length
            ? sorted.map((r) => `
                <tr>
                    <td class="whitespace-nowrap font-medium tabular-nums">${escape(r.date)}</td>
                    <td>${window.Labels.badge('attendance', r.status)}</td>
                    <td class="tabular-nums">${time(r.dropOffTime)}</td>
                    <td class="tabular-nums">${time(r.pickUpTime)}</td>
                    <td class="hidden text-muted sm:table-cell">${escape(r.note || '')}</td>
                </tr>`).join('')
            : '<tr><td colspan="5"><div class="empty-state"><p class="empty-state-description">이 달에 기록된 출결이 없습니다.</p></div></td></tr>';

        return `
            <section aria-label="${escape(kid.name)} 출결">
                <div class="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-rule pb-3">
                    <h3 class="section-title">${escape(kid.name)}</h3>
                    <p class="eyebrow">${escape(kid.classroomName || '반 미배정')}</p>
                </div>
                <div class="stat-band mb-6 !grid-cols-4">${stats}</div>
                <div class="card">
                    <div class="table-wrap">
                        <table class="table">
                            <caption class="sr-only">${escape(kid.name)} 월간 출결 기록</caption>
                            <thead>
                            <tr>
                                <th scope="col">날짜</th>
                                <th scope="col">상태</th>
                                <th scope="col">등원</th>
                                <th scope="col">하원</th>
                                <th scope="col" class="hidden sm:table-cell">메모</th>
                            </tr>
                            </thead>
                            <tbody>${rows}</tbody>
                        </table>
                    </div>
                </div>
            </section>`;
    }

    let kids = null;

    async function load() {
        const [year, month] = monthInput.value.split('-').map(Number);
        status.textContent = '자녀 출결을 불러오는 중입니다.';
        try {
            kids = kids ?? await window.Api.get('/api/v1/kids/my-kids');
            if (!kids.length) {
                list.innerHTML = `
                    <div class="card"><div class="empty-state">
                        <p class="empty-state-title">연결된 자녀가 없습니다</p>
                        <p class="empty-state-description">입학 신청이 승인되면 이곳에서 자녀 출결을 볼 수 있습니다.</p>
                    </div></div>`;
                status.textContent = '';
                return;
            }
            const results = await Promise.all(kids.map((kid) =>
                window.Api.get(`/api/v1/attendance/kid/${kid.id}/monthly`, { year, month })
                    .then((records) => renderKid(kid, records))
                    .catch((error) => `<div class="alert alert-danger">${escape(kid.name)}: ${escape(error.message)}</div>`)));
            list.innerHTML = results.join('');
            status.textContent = `${year}년 ${month}월 · 자녀 ${kids.length}명`;
        } catch (error) {
            list.innerHTML = '';
            status.textContent = error.message || '자녀 출결을 불러오지 못했습니다.';
        }
    }

    monthInput.value = currentMonth();
    monthInput.addEventListener('change', load);
    load();
})();
