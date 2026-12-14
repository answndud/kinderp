(() => {
    const form = document.getElementById('kindergartenForm');
    const submitButton = document.getElementById('createKindergartenSubmit');
    if (!form || !submitButton) return;

    const valueOf = (id) => document.getElementById(id).value.trim();

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        submitButton.disabled = true;

        try {
            await window.Api.post('/api/v1/kindergartens', {
                name: valueOf('name'),
                address: valueOf('address'),
                phone: valueOf('phone'),
                openTime: valueOf('openTime'),
                closeTime: valueOf('closeTime')
            });
            // 홈으로 이동하므로 토스트 대신 확인 대화상자로 알린다.
            await window.UI.success('유치원 등록이 완료되었습니다.');
            window.location.href = '/';
        } catch (error) {
            window.Toast.error(error.message || '유치원 등록에 실패했습니다.');
            submitButton.disabled = false;
        }
    });
})();
