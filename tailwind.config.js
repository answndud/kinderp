import colors from 'tailwindcss/colors';

/** @type {import('tailwindcss').Config} */
export default {
    content: [
        './src/main/resources/templates/**/*.html',
        './src/main/resources/static/js/**/*.js'
    ],
    // JS가 `badge-${tone}`처럼 조합하는 상태 클래스는 소스에 전체 이름이 없어서 지워지지 않게 남긴다.
    safelist: [
        { pattern: /^(badge|alert|toast)-(neutral|primary|success|warning|danger|info|error)$/ }
    ],
    theme: {
        // 작고 일관된 모서리: 컨트롤 6px, 카드 8px.
        borderRadius: {
            none: '0',
            sm: '4px',
            DEFAULT: '6px',
            md: '6px',
            lg: '8px',
            xl: '8px',
            '2xl': '12px',
            '3xl': '12px',
            full: '9999px'
        },
        boxShadow: {
            none: 'none',
            sm: '0 1px 2px rgba(0,0,0,.04)',
            DEFAULT: '0 1px 2px rgba(0,0,0,.04)',
            md: '0 2px 6px rgba(0,0,0,.06)',
            lg: '0 8px 24px rgba(0,0,0,.08)',
            xl: '0 8px 24px rgba(0,0,0,.08)',
            '2xl': '0 12px 32px rgba(0,0,0,.10)',
            inner: 'none'
        },
        extend: {
            colors: {
                ink: '#18181B',
                rule: '#E4E4E7',
                muted: '#71717A',
                subtle: '#A1A1AA',
                line: '#D4D4D8',
                primary: {
                    50: '#EEF0FB',
                    100: '#E0E4F7',
                    200: '#C3CAEF',
                    300: '#9AA5E2',
                    400: '#6E7BD0',
                    500: '#4F5BBB',
                    600: '#3F46A3',
                    700: '#343A87',
                    800: '#2B306C',
                    900: '#23274F'
                },
                gray: colors.zinc,
                emerald: {
                    50: '#ECFDF5', 100: '#D1FAE5', 200: '#A7F3D0', 300: '#6EE7B7', 400: '#34D399',
                    500: '#10B981', 600: '#059669', 700: '#047857', 800: '#065F46', 900: '#064E3B'
                },
                amber: {
                    50: '#FFFBEB', 100: '#FEF3C7', 200: '#FDE68A', 300: '#FCD34D', 400: '#FBBF24',
                    500: '#F59E0B', 600: '#D97706', 700: '#B45309', 800: '#92400E', 900: '#78350F'
                },
                red: {
                    50: '#FFF1F2', 100: '#FFE4E6', 200: '#FECDD3', 300: '#FDA4AF', 400: '#FB7185',
                    500: '#F43F5E', 600: '#E11D48', 700: '#BE123C', 800: '#9F1239', 900: '#881337'
                },
                sky: {
                    50: '#F0F9FF', 100: '#E0F2FE', 200: '#BAE6FD', 300: '#7DD3FC', 400: '#38BDF8',
                    500: '#0EA5E9', 600: '#0284C7', 700: '#0369A1', 800: '#075985', 900: '#0C4A6E'
                }
            },
            // 한 가지 산세리프만 쓴다. display도 같은 스택.
            fontFamily: {
                display: [
                    '"Pretendard Variable"', 'Pretendard', '-apple-system', 'BlinkMacSystemFont',
                    '"Apple SD Gothic Neo"', '"Segoe UI"', '"Malgun Gothic"', 'system-ui', 'sans-serif'
                ],
                sans: [
                    '"Pretendard Variable"', 'Pretendard', '-apple-system', 'BlinkMacSystemFont',
                    '"Apple SD Gothic Neo"', '"Segoe UI"', '"Malgun Gothic"', 'system-ui', 'sans-serif'
                ]
            },
            fontSize: {
                '2xs': ['0.6875rem', { lineHeight: '1rem' }]
            },
            letterSpacing: {
                label: '0.06em',
                wordmark: '-0.01em'
            }
        }
    },
    plugins: []
};
