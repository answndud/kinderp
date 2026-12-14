(() => {
    const page = document.getElementById('kid-form-page');
    const form = document.getElementById('kid-form');
    if (!page || !form) return;

    const { Api, Toast } = window;
    const formMode = page.dataset.formMode || 'create';
    const kidId = page.dataset.kidId || '';
    const classroomId = page.dataset.kidClassroomId || '';
    let kindergartenId = page.dataset.kindergartenId || null;
    const submitButton = form.querySelector('button[type="submit"]');
    const errorBox = document.getElementById('kid-form-error');

    function showError(message) {
        errorBox.textContent = message;
        errorBox.classList.toggle('hidden', !message);
    }

    async function ensureKindergartenId() {
        if (kindergartenId) return kindergartenId;
        try {
            const me = await Api.get('/api/v1/members/me');
            kindergartenId = me?.kindergartenId || null;
        } catch {
            kindergartenId = null;
        }
        return kindergartenId;
    }

    function setClassroomOptions(select, classrooms, placeholder = '반을 선택하세요') {
        select.replaceChildren(new Option(placeholder, ''));
        classrooms.forEach((classroom) => select.add(new Option(classroom.name, classroom.id)));
        if (classroomId) select.value = classroomId;
    }

    async function loadClassrooms() {
        const select = document.getElementById('classroomId');
        const id = await ensureKindergartenId();
        if (!id) {
            setClassroomOptions(select, [], '소속 유치원이 없습니다');
            return;
        }
        try {
            setClassroomOptions(select, (await Api.get('/api/v1/classrooms', { kindergartenId: id })) || []);
        } catch (error) {
            setClassroomOptions(select, [], '반 목록을 불러오지 못했습니다');
            showError(error.message || '반 목록을 불러오지 못했습니다.');
        }
    }

    function collectFormData() {
        const data = new FormData(form);
        const name = data.get('name')?.trim();
        const birthDate = data.get('birthDate');
        const admissionDate = data.get('admissionDate');
        const gender = data.get('gender');
        const selectedClassroomId = data.get('classroomId');
        if (!name || !birthDate || !admissionDate || !gender || !selectedClassroomId) {
            throw new Error('모든 필수 값을 입력해 주세요.');
        }
        return { name, birthDate, admissionDate, gender, classroomId: Number(selectedClassroomId) };
    }

    function setSubmitting(submitting) {
        form.setAttribute('aria-busy', String(submitting));
        form.dataset.submitting = String(submitting);
        if (submitButton) {
            submitButton.disabled = submitting;
            submitButton.textContent = submitting ? '저장 중…' : (formMode === 'edit' ? '정보 수정' : '원생 등록');
        }
    }

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (form.dataset.submitting === 'true') return;
        showError('');
        setSubmitting(true);
        try {
            const body = collectFormData();
            if (formMode === 'edit') {
                await Api.put(`/api/v1/kids/${kidId}`, body);
            } else {
                await Api.post('/api/v1/kids', body);
            }
            Toast.success(formMode === 'edit' ? '원생 정보가 수정되었습니다.' : '원생이 등록되었습니다.');
            window.location.href = formMode === 'edit' ? `/kids/${kidId}` : '/kids';
        } catch (error) {
            showError(error.message || '요청 처리 중 오류가 발생했습니다.');
            setSubmitting(false);
        }
    });

    (async () => {
        await loadClassrooms();
        if (formMode === 'create') {
            const admission = document.getElementById('admissionDate');
            if (admission && !admission.value) admission.value = window.AppTime.todayInputValue();
        }
    })();
})();
