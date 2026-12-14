(() => {
    const page = document.getElementById('classrooms-page');
    const list = document.getElementById('classroom-list');
    const form = document.getElementById('classroom-form');
    const submitButton = document.getElementById('createClassroomSubmit');
    if (!page || !list || !form || !submitButton) return;

    const { Api, Html, Toast } = window;
    let kindergartenId = Number(page.dataset.kindergartenId) || null;

    function setListState(title, description = '', tone = 'muted') {
        const titleClass = tone === 'error' ? 'empty-state-title text-red-700' : 'empty-state-title';
        list.innerHTML = `
            <div class="empty-state">
                <p class="${titleClass}">${Html.escape(title)}</p>
                ${description ? `<p class="empty-state-description">${Html.escape(description)}</p>` : ''}
            </div>`;
        list.setAttribute('aria-busy', 'false');
    }

    function setSummary(text) {
        const summary = document.getElementById('classroom-summary');
        if (summary) summary.textContent = text;
    }

    async function ensureKindergartenId() {
        if (kindergartenId) return kindergartenId;
        try {
            const me = await Api.get('/api/v1/members/me');
            kindergartenId = Number(me?.kindergartenId) || null;
        } catch {
            kindergartenId = null;
        }
        return kindergartenId;
    }

    function renderRow(classroom) {
        const age = classroom.ageGroup
            ? Html.escape(classroom.ageGroup)
            : '<span class="text-gray-400">미지정</span>';
        const teacher = classroom.teacherName
            ? Html.escape(classroom.teacherName)
            : '<span class="badge badge-warning">담임 미배정</span>';
        return `
            <tr>
                <td class="cell-primary">${Html.escape(classroom.name)}</td>
                <td>${age}</td>
                <td>${teacher}</td>
            </tr>`;
    }

    async function loadClassrooms() {
        list.setAttribute('aria-busy', 'true');
        const id = await ensureKindergartenId();
        if (!id) {
            setListState('소속 유치원이 없습니다', '승인·배정을 먼저 완료하면 반 목록을 볼 수 있습니다.');
            return;
        }

        let classrooms;
        try {
            classrooms = await Api.get('/api/v1/classrooms', { kindergartenId: id });
        } catch (error) {
            setListState('반 목록을 불러오지 못했습니다', error.message, 'error');
            return;
        }

        if (!Array.isArray(classrooms) || classrooms.length === 0) {
            setSummary('등록된 반이 없습니다.');
            setListState('등록된 반이 없습니다', '반 생성 양식에서 첫 반을 만드세요.');
            return;
        }

        const unassigned = classrooms.filter((classroom) => !classroom.teacherName).length;
        setSummary(unassigned > 0
            ? `${classrooms.length}개 반 · 담임 미배정 ${unassigned}개`
            : `${classrooms.length}개 반 · 모두 담임 배정`);

        list.innerHTML = `
            <table class="table">
                <thead>
                    <tr>
                        <th scope="col">반 이름</th>
                        <th scope="col">연령대</th>
                        <th scope="col">담임</th>
                    </tr>
                </thead>
                <tbody>${classrooms.map(renderRow).join('')}</tbody>
            </table>`;
        list.setAttribute('aria-busy', 'false');
    }

    async function createClassroom(event) {
        event.preventDefault();
        submitButton.disabled = true;
        try {
            const id = await ensureKindergartenId();
            if (!id) {
                Toast.error('반을 생성하려면 먼저 유치원 소속이 필요합니다.');
                return;
            }

            const name = document.getElementById('classroom-name').value.trim();
            const ageGroup = document.getElementById('classroom-age').value.trim();
            await Api.post('/api/v1/classrooms', { kindergartenId: id, name, ageGroup: ageGroup || null });

            Toast.success('반이 생성되었습니다.');
            form.reset();
            await loadClassrooms();
        } catch (error) {
            Toast.error(error.message || '반 생성에 실패했습니다.');
        } finally {
            submitButton.disabled = false;
        }
    }

    window.loadClassrooms = loadClassrooms;
    form.addEventListener('submit', createClassroom);
    loadClassrooms();
})();
