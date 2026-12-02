# Styling

BUDDYS-CLIENT는 Tailwind CSS를 기본 스타일링 도구로 사용합니다.

## Current Setup

- Tailwind CSS v4를 사용합니다.
- `src/app/globals.css`에는 `@import "tailwindcss";`를 유지합니다.
- `postcss.config.mjs`는 Tailwind PostCSS 플러그인을 연결합니다.
- 현재 별도 `tailwind.config.ts`는 사용하지 않습니다.

## Rules

- 기본 스타일은 Tailwind utility class로 작성합니다.
- 공통 UI 분리는 `docs/architecture/app-structure.md`의 `Commonization Rules`를 따릅니다.
- 전역 스타일은 `src/app/globals.css`에서 관리합니다.
- 전역 CSS는 reset, Tailwind import, 앱 전체 토큰처럼 전역성이 명확한 경우에만 추가합니다.

## Bottom Navigation

- 네비게이션 높이는 `src/styles/base.css`의 `--bottom-navigation-height`를 사용합니다.
- 일반 웹은 58px, 설치형 iOS 웹앱은 탭 50px + 하단 여백 34px, Android 웹앱은 탭 50px + 하단 여백 14px을 기준으로 합니다.
- 웹앱의 실제 `safe-area-inset-bottom`이 기준 여백보다 크면 실제 값을 사용합니다. 두 값을 합산하지 않습니다.
- root layout의 동기 인라인 스크립트가 본문 표시 전에 실행 환경을 확인합니다. 실행 모드 변경도 같은 스크립트에서 반영합니다.
- 스크립트가 `<html>`의 환경 속성을 hydration 전에 설정하므로 해당 요소에만 `suppressHydrationWarning`을 적용합니다.
- 하단 네비게이션 위에 놓이는 고정 버튼과 본문 하단 여백도 같은 높이 변수를 참조합니다.
- 네비게이션이 flex layout 안에 있으면 높이를 자연스럽게 확보하므로 본문에 네비게이션 높이를 중복 추가하지 않습니다.

- 코스 탐색의 접힌 시트는 내비게이션 높이 + 20px을 표시합니다. Vaul에는 CSS 계산 결과를 측정한 px 값을 전달하며, 지도 오버레이에도 같은 높이를 사용합니다.
- `data-bottom-navigation`이 있는 화면에서는 기본 토스트를 내비게이션 위 14px에 표시합니다. 없는 화면은 기존 72px을 유지하며 개별 토스트의 위치 지정이 우선합니다.
