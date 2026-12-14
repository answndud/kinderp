/**
 * 알림 (모든 로그인 화면 공통). 레이아웃이 불러온다.
 * 상단바 배지·드롭다운과 /notifications 목록은 'notifications-changed' 이벤트로 함께 갱신된다.
 * data-action: Notifications.open / markRead / markAllRead / remove
 */
window.Notifications = window.Notifications || {
    _pollTimerId: null,

    refresh() {
        window.htmx?.trigger(document.body, 'notifications-changed');
    },

    startAutoRefresh(intervalMs = 30000) {
        if (this._pollTimerId) return;

        this._pollTimerId = window.setInterval(() => {
            if (document.visibilityState === 'visible') this.refresh();
        }, intervalMs);

        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') this.refresh();
        });
        window.addEventListener('focus', () => this.refresh());
    },

    async _run(request, failureMessage) {
        try {
            await request();
            this.refresh();
            return true;
        } catch (error) {
            window.Toast?.error(error.message || failureMessage);
            return false;
        }
    },

    async open(notificationId, linkUrl) {
        if (notificationId) {
            await this._run(() => window.Api.put(`/api/v1/notifications/${encodeURIComponent(notificationId)}/read`),
                '알림을 읽음 처리하지 못했습니다.');
        }

        if (linkUrl && linkUrl !== 'null' && linkUrl !== 'undefined' && linkUrl.trim() !== '') {
            window.location.href = linkUrl;
        }
    },

    async markRead(notificationId) {
        if (!notificationId) return;
        await this._run(() => window.Api.put(`/api/v1/notifications/${encodeURIComponent(notificationId)}/read`),
            '알림을 읽음 처리하지 못했습니다.');
    },

    async markAllRead() {
        const ok = await window.UI.confirm({
            title: '모두 읽음 처리',
            text: '읽지 않은 알림을 모두 읽음으로 표시할까요?',
            confirmText: '모두 읽음',
            cancelText: '취소'
        });
        if (!ok) return;

        if (await this._run(() => window.Api.put('/api/v1/notifications/read-all'), '알림을 읽음 처리하지 못했습니다.')) {
            window.Toast?.success('모든 알림을 읽음 처리했습니다.');
        }
    },

    async remove(notificationId) {
        if (!notificationId) return;

        const ok = await window.UI.confirm({
            title: '알림 삭제',
            text: '이 알림을 삭제할까요? 삭제한 알림은 되돌릴 수 없습니다.',
            confirmText: '삭제',
            cancelText: '취소',
            danger: true
        });
        if (!ok) return;

        if (await this._run(() => window.Api.delete(`/api/v1/notifications/${encodeURIComponent(notificationId)}`),
            '알림을 삭제하지 못했습니다.')) {
            window.Toast?.success('알림을 삭제했습니다.');
        }
    }
};

document.addEventListener('DOMContentLoaded', () => {
    window.Notifications.startAutoRefresh();
});
