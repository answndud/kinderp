(() => {
    const previewButton = document.getElementById('previewBtn');
    const previewArea = document.getElementById('previewArea');
    const previewContent = document.getElementById('previewContent');
    const content = document.getElementById('content');
    if (!previewButton || !previewArea || !previewContent || !content) return;

    const form = content.closest('form');

    const renderPreview = () => {
        previewContent.textContent = content.value || '내용이 없습니다.';
    };

    previewButton.addEventListener('click', () => {
        const isOpen = previewArea.classList.toggle('hidden') === false;
        renderPreview();
        previewButton.setAttribute('aria-expanded', String(isOpen));
        previewButton.textContent = isOpen ? '미리보기 닫기' : '미리보기';
    });

    content.addEventListener('input', () => {
        content.style.height = 'auto';
        content.style.height = `${content.scrollHeight}px`;
        if (!previewArea.classList.contains('hidden')) renderPreview();
    });

    form?.addEventListener('submit', () => {
        form.setAttribute('aria-busy', 'true');
        const submitButton = form.querySelector('button[type="submit"]');
        if (submitButton) {
            submitButton.disabled = true;
            submitButton.textContent = '저장 중…';
        }
    });
})();
