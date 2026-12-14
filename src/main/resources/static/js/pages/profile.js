(() => {
    const page = document.getElementById('profile-page');
    if (!page) return;

    function renderProfile({ name, phone }) {
        page.dataset.memberName = name;
        page.dataset.memberPhone = phone || '';
        page.querySelectorAll('[data-profile-field="name"]').forEach((element) => {
            element.textContent = name;
        });
        page.querySelectorAll('[data-profile-field="phone"]').forEach((element) => {
            element.textContent = phone || '-';
        });
    }

    async function editProfile() {
        const escape = window.Html.escape;
        const result = await window.Swal.fire({
            title: '프로필 수정',
            html: `
                <div class="space-y-4 text-left">
                    <div class="field">
                        <label for="swal-name" class="label">이름</label>
                        <input id="swal-name" autocomplete="name" class="input" value="${escape(page.dataset.memberName || '')}">
                    </div>
                    <div class="field">
                        <label for="swal-phone" class="label">전화번호 <span class="font-normal normal-case text-muted">(선택)</span></label>
                        <input id="swal-phone" type="tel" autocomplete="tel" class="input" value="${escape(page.dataset.memberPhone || '')}" placeholder="01012345678">
                    </div>
                </div>
            `,
            focusConfirm: false,
            showCancelButton: true,
            reverseButtons: true,
            confirmButtonText: '저장',
            cancelButtonText: '취소',
            customClass: {
                popup: 'kp-swal',
                actions: 'kp-swal-actions',
                confirmButton: 'btn btn-primary',
                cancelButton: 'btn btn-secondary'
            },
            buttonsStyling: false,
            preConfirm: () => {
                const name = document.getElementById('swal-name').value.trim();
                const phone = document.getElementById('swal-phone').value.trim();
                if (!name) {
                    window.Swal.showValidationMessage('이름을 입력해 주세요.');
                    return false;
                }
                return { name, phone: phone || null };
            }
        });
        if (!result.isConfirmed) return;

        try {
            await window.Api.patch('/api/v1/members/profile', result.value);
            renderProfile(result.value);
            window.Toast.success('프로필을 수정했습니다.');
        } catch (error) {
            window.Toast.error(error.message || '프로필 수정에 실패했습니다.');
        }
    }

    window.editProfile = editProfile;
})();
