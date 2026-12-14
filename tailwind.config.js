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
        extend: {
            colors: {
                // 브랜드 색은 하나만 둔다. 상태 색(성공·경고·위험)은 Tailwind 기본 팔레트를 쓴다.
                primary: {
                    50: '#f0f7f3',
                    100: '#dbede2',
                    200: '#b9dbc7',
                    300: '#8cc2a4',
                    400: '#5ea37f',
                    500: '#3f8763',
                    600: '#2f6e4f',
                    700: '#275841',
                    800: '#214736',
                    900: '#1c3b2e'
                },
                // 중립 색은 slate 계열로 통일한다(기존 템플릿의 gray-* 도 같은 톤으로 보인다).
                gray: colors.slate
            },
            fontFamily: {
                sans: [
                    'Pretendard',
                    '-apple-system',
                    'BlinkMacSystemFont',
                    'Apple SD Gothic Neo',
                    'Malgun Gothic',
                    'Noto Sans KR',
                    'sans-serif'
                ]
            },
            fontSize: {
                '2xs': ['0.6875rem', { lineHeight: '1rem' }]
            }
        }
    },
    plugins: []
};
