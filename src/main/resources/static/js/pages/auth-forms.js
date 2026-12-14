document.addEventListener('alpine:init', () => {
    Alpine.data('loginForm', () => ({
        email: '',
        password: '',
        isLoading: false,
        error: '',
        showPassword: false,
        togglePassword() {
            this.showPassword = !this.showPassword;
        },
        async handleSubmit() {
            this.isLoading = true;
            this.error = '';
            try {
                // raw: 로그인 실패(401)에서 공통 클라이언트가 /login으로 다시 이동하지 않고 메시지를 보여 주기 위해.
                await window.Api.request('POST', '/api/v1/auth/login', {
                    body: { email: this.email, password: this.password },
                    raw: true
                });
                window.location.href = '/';
            } catch (error) {
                this.error = error.message || '로그인에 실패했습니다.';
            } finally {
                this.isLoading = false;
            }
        }
    }));

    Alpine.data('signupForm', () => ({
        email: '',
        password: '',
        passwordConfirm: '',
        name: '',
        phone: '',
        role: 'PARENT',
        isLoading: false,
        error: '',
        errors: {},
        passwordsMatch() {
            return this.password === this.passwordConfirm && this.password.length > 0;
        },
        async handleSubmit() {
            this.isLoading = true;
            this.error = '';
            this.errors = {};
            try {
                await window.Api.post('/api/v1/auth/signup', {
                    email: this.email,
                    password: this.password,
                    passwordConfirm: this.passwordConfirm,
                    name: this.name,
                    phone: this.phone,
                    role: this.role
                });
                await window.UI.success('회원가입이 완료되었습니다. 로그인 페이지로 이동합니다.');
                window.location.href = '/login';
            } catch (error) {
                const fieldErrors = error.payload?.data;
                if (fieldErrors && typeof fieldErrors === 'object') {
                    this.errors = fieldErrors;
                    this.error = error.message || '입력값을 확인해 주세요.';
                } else {
                    this.error = error.message || '회원가입에 실패했습니다.';
                }
            } finally {
                this.isLoading = false;
            }
        }
    }));
});
