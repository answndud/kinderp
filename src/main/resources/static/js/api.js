/**
 * 공통 API 클라이언트와 화면 유틸리티.
 *
 * - Api: 모든 REST 호출은 여기를 거친다. CSRF 헤더, JSON 직렬화, ApiResponse 언래핑, 오류 메시지를 한곳에서 처리한다.
 * - Html: 문자열로 마크업을 만들 때 쓰는 이스케이프.
 * - Labels: 서버 enum 값을 화면용 한국어 라벨과 배지 색으로 바꾼다.
 * - Toast: 화면을 막지 않는 짧은 결과 알림. 확인이 필요한 경우에만 UI.confirm(SweetAlert)을 쓴다.
 */
(() => {
    const CSRF_COOKIE = 'XSRF-TOKEN';
    const CSRF_HEADER = 'X-XSRF-TOKEN';
    const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

    function readCookie(name) {
        const prefix = `${name}=`;
        const found = (document.cookie || '')
            .split(';')
            .map((cookie) => cookie.trim())
            .find((cookie) => cookie.startsWith(prefix));
        return found ? decodeURIComponent(found.substring(prefix.length)) : null;
    }

    class ApiError extends Error {
        constructor(message, { status, code, payload } = {}) {
            super(message);
            this.name = 'ApiError';
            this.status = status;
            this.code = code;
            this.payload = payload;
        }
    }

    function toQuery(params) {
        if (!params) return '';
        const search = new URLSearchParams();
        Object.entries(params).forEach(([key, value]) => {
            if (value === undefined || value === null || value === '') return;
            if (Array.isArray(value)) {
                value.forEach((item) => search.append(key, item));
            } else {
                search.append(key, value);
            }
        });
        const query = search.toString();
        return query ? `?${query}` : '';
    }

    async function request(method, url, { body, params, headers = {}, raw = false } = {}) {
        const upperMethod = method.toUpperCase();
        const finalHeaders = new Headers({ Accept: 'application/json', ...headers });
        const init = { method: upperMethod, credentials: 'same-origin', headers: finalHeaders };

        if (body !== undefined) {
            if (body instanceof FormData) {
                init.body = body;
            } else {
                finalHeaders.set('Content-Type', 'application/json');
                init.body = JSON.stringify(body);
            }
        }

        if (UNSAFE_METHODS.has(upperMethod)) {
            const token = readCookie(CSRF_COOKIE);
            if (token) finalHeaders.set(CSRF_HEADER, token);
        }

        let response;
        try {
            response = await window.fetch(url + toQuery(params), init);
        } catch (networkError) {
            throw new ApiError('서버에 연결하지 못했습니다. 네트워크 상태를 확인해 주세요.', { status: 0 });
        }

        if (raw) {
            if (!response.ok) {
                const payload = await response.json().catch(() => ({}));
                throw new ApiError(payload.message || `요청이 실패했습니다 (${response.status})`, {
                    status: response.status,
                    code: payload.code,
                    payload
                });
            }
            return response;
        }

        const payload = response.status === 204 ? {} : await response.json().catch(() => ({}));

        if (response.status === 401) {
            window.location.assign('/login');
            throw new ApiError('로그인이 필요합니다.', { status: 401 });
        }

        if (!response.ok || payload.success === false) {
            throw new ApiError(payload.message || `요청이 실패했습니다 (${response.status})`, {
                status: response.status,
                code: payload.code,
                payload
            });
        }

        return Object.prototype.hasOwnProperty.call(payload, 'data') ? payload.data : payload;
    }

    window.ApiError = ApiError;
    window.Api = Object.freeze({
        request,
        get: (url, params) => request('GET', url, { params }),
        post: (url, body) => request('POST', url, { body }),
        put: (url, body) => request('PUT', url, { body }),
        patch: (url, body) => request('PATCH', url, { body }),
        delete: (url) => request('DELETE', url),
        csrfToken: () => readCookie(CSRF_COOKIE),
        csrfHeaderName: CSRF_HEADER
    });

    const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

    window.Html = Object.freeze({
        escape(value) {
            if (value === null || value === undefined) return '';
            return String(value).replace(/[&<>"']/g, (char) => ESCAPES[char]);
        }
    });

    /*
     * 서버 enum → [라벨, 배지 톤]. 톤은 tailwind.input.css의 badge-* 클래스와 같다.
     */
    const LABELS = {
        role: {
            PRINCIPAL: ['원장', 'primary'],
            TEACHER: ['교사', 'info'],
            PARENT: ['학부모', 'neutral']
        },
        memberStatus: {
            ACTIVE: ['활성', 'success'],
            PENDING: ['승인 대기', 'warning'],
            INACTIVE: ['비활성', 'neutral'],
            REJECTED: ['거절', 'danger']
        },
        attendance: {
            PRESENT: ['출석', 'success'],
            ABSENT: ['결석', 'danger'],
            LATE: ['지각', 'warning'],
            EARLY_LEAVE: ['조퇴', 'warning'],
            SICK_LEAVE: ['병결', 'info']
        },
        requestStatus: {
            PENDING: ['검토 대기', 'warning'],
            APPROVED: ['승인', 'success'],
            REJECTED: ['거절', 'danger'],
            CANCELLED: ['취소', 'neutral']
        },
        applicationStatus: {
            PENDING: ['검토 대기', 'warning'],
            WAITLISTED: ['대기열', 'info'],
            OFFERED: ['입학 제안', 'primary'],
            APPROVED: ['승인', 'success'],
            REJECTED: ['거절', 'danger'],
            CANCELLED: ['취소', 'neutral'],
            OFFER_EXPIRED: ['제안 만료', 'neutral']
        },
        delivery: {
            PENDING: ['대기', 'warning'],
            PROCESSING: ['처리 중', 'info'],
            DELIVERED: ['전달 완료', 'success'],
            DEAD_LETTER: ['전달 실패', 'danger']
        },
        channel: {
            APP: ['앱', 'neutral'],
            EMAIL: ['이메일', 'neutral'],
            PUSH: ['푸시', 'neutral'],
            INCIDENT_WEBHOOK: ['장애 웹훅', 'neutral']
        },
        authResult: {
            SUCCESS: ['성공', 'success'],
            FAILURE: ['실패', 'danger'],
            BLOCKED: ['차단', 'danger']
        },
        provider: {
            LOCAL: ['이메일', 'neutral'],
            GOOGLE: ['Google', 'neutral'],
            KAKAO: ['Kakao', 'neutral']
        },
        gender: {
            MALE: ['남', 'neutral'],
            FEMALE: ['여', 'neutral']
        }
    };

    window.Labels = Object.freeze({
        text(group, value) {
            return LABELS[group]?.[value]?.[0] ?? (value ?? '-');
        },
        tone(group, value) {
            return LABELS[group]?.[value]?.[1] ?? 'neutral';
        },
        /** 이스케이프된 배지 HTML. */
        badge(group, value) {
            const text = window.Html.escape(this.text(group, value));
            return `<span class="badge badge-${this.tone(group, value)}">${text}</span>`;
        }
    });

    window.Toast = Object.freeze({
        show(message, type = 'info', durationMs = 3000) {
            const region = document.getElementById('toastRegion');
            if (!region) {
                window.UI?.alert?.({ title: message });
                return;
            }
            const toast = document.createElement('div');
            toast.className = `toast toast-${type}`;
            toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
            toast.textContent = message;
            region.appendChild(toast);
            window.setTimeout(() => toast.remove(), durationMs);
        },
        success(message) {
            this.show(message, 'success');
        },
        error(message) {
            this.show(message, 'error', 5000);
        }
    });
})();
