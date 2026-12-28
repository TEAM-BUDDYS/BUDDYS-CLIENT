# Amplitude

BUDDYS는 [버디즈 데이터트래킹 플랜](https://app.notion.com/p/43c696fa1a0780a3b4e3f8729dd649f5)을 기준으로 주요 사용자 행동을 Amplitude Browser SDK 2로 수집합니다.

## Configuration

- `NEXT_PUBLIC_AMPLITUDE_API_KEY`: 해당 프로젝트의 API Key 또는 Legacy API Key. Secret Key는 사용하지 않습니다.
- `NEXT_PUBLIC_AMPLITUDE_SERVER_ZONE`: EU 데이터 센터 프로젝트인 경우에만 `EU`를 지정합니다. 기본값은 US입니다.
- 환경변수는 빌드 시 브라우저 번들에 반영됩니다. 배포 서비스의 Production 환경에도 설정하고 다시 빌드해야 합니다.
- 키가 없으면 SDK를 초기화하거나 이벤트를 보내지 않습니다. 키가 있으면 개발 서버에서도 수집하므로 운영 키로 테스트한 데이터는 운영 프로젝트에 들어갑니다.
- 개발 환경을 분리할 때는 개발용 Amplitude 프로젝트를 생성하고 로컬·Preview 환경에 해당 프로젝트의 키를 지정합니다. 동일 프로젝트에서 키만 추가하면 데이터가 분리되지 않습니다.

## Implementation

- `src/instrumentation-client.ts`에서 초기화하며, 공용 helper에서도 초기화 여부를 확인합니다. SDK가 준비되는 동안의 호출은 SDK의 queue로 처리합니다.
- `src/shared/analytics/amplitude.ts`에서 이벤트와 사용자 속성을 정의합니다.
- 로그인·세션 복구 시 서버의 사용자 ID를 문자열로 설정합니다. 로그아웃·탈퇴·세션 해제 시 사용자 ID와 device ID를 초기화합니다.
- 한 자리 숫자 사용자 ID도 수집하도록 `minIdLength: 1`을 설정합니다.
- 화면 이벤트는 `useAnalyticsPageEvent`에서 pathname과 이벤트명으로 중복을 방지합니다. 재렌더링·query 갱신·개발 모드 effect 재실행으로 같은 진입을 중복 집계하지 않습니다.
- 자동 수집과 원격 설정을 끕니다. URL query, OAuth code, 폼 입력, 채팅 내용은 자동 수집하지 않습니다.
- SDK 오류는 서비스의 로그인·등록·북마크 처리를 중단하지 않습니다.

## Events

| Event                         | 기록 시점                                            | Properties                   |
| ----------------------------- | ---------------------------------------------------- | ---------------------------- |
| `signup_completed`            | 카카오·구글 로그인 성공 응답의 `isNewUser: true`     | 없음                         |
| `onboarding_completed`        | 온보딩 완료 화면 진입                                | 없음                         |
| `partner_post_create_started` | 신규 동행글 작성 화면 진입                           | 없음                         |
| `partner_post_created`        | 신규 등록 서버 성공 응답                             | `post_id`, `country`, `city` |
| `recruit_status_changed`      | 모집중 → 모집완료 서버 성공 응답                     | `post_id`, `status: closed`  |
| `partner_post_viewed`         | 상세 데이터 로드 후 화면 진입                        | `post_id`, `is_own_post`     |
| `chat_started`                | 동행글에서 채팅방 생성 성공 응답의 `isNewRoom: true` | `post_id`                    |
| `course_create_started`       | 신규 코스 작성 화면 진입                             | 없음                         |
| `course_created`              | 신규 등록 서버 성공 응답                             | `course_id`                  |
| `course_post_viewed`          | 상세 데이터 로드 후 화면 진입                        | `course_id`, `is_own_post`   |
| `bookmark_toggled`            | 코스 북마크 변경 서버 성공 응답                      | `course_id`, `is_bookmarked` |

- 수정 화면은 작성 시작·신규 등록 이벤트에서 제외합니다.
- ID는 문자열, `is_own_post`와 `is_bookmarked`는 boolean입니다. 국가·도시는 작성 폼에서 선택한 이름입니다.
- 북마크는 저장·해제 성공 후 전송합니다. 실패하면 전송하지 않으며, `is_bookmarked`는 성공 응답의 변경 후 상태입니다.
- 내 글 조회는 전송하되 도달률 분석에서 `is_own_post: true`를 제외합니다. 코스 저장률은 `is_bookmarked: true`만 집계합니다.
- 모집완료 전송 시점은 저장 성공 기준으로 확정했습니다.

## Signup And Chat Conditions

- 신규 가입은 로그인 응답의 `isNewUser === true`만 사용합니다. 온보딩 미완료인 기존 회원, JWT 재발급과 세션 복구에서는 `signup_completed`를 전송하지 않습니다.
- 채팅은 동행글의 채팅하기 버튼에서 성공 응답과 유효한 방 ID를 확인하고, `isNewRoom === true`일 때만 전송합니다. 기존 방 재진입, 프로필 등 동행글 ID를 알 수 없는 진입점에서는 전송하지 않습니다.
- `isNewRoom`은 전송 조건으로만 사용하며 `is_new_room` 이벤트 속성은 추가하지 않습니다.
- 채팅 응답의 `success`가 명시적으로 `false`이면 실패로 처리합니다. 선택 필드인 `success`가 생략되어도 유효한 방 ID가 있으면 기존과 같이 진입합니다.
- 채팅 이벤트는 mutation 옵션에서 처리해 응답 전에 화면을 떠나도 수집합니다. 요청 당시 게시물과 세션을 사용하며, 세션이 종료되거나 바뀌면 전송하지 않습니다. 화면 이동과 토스트는 화면이 마운트된 경우에만 처리합니다.

## Dispatch User Properties

- `dispatch_start`, `dispatch_end`: 서버의 `exchangeStartDate`, `exchangeEndDate`를 `YYYY-MM` 형식으로 설정합니다. 값이 없으면 해당 사용자 속성을 해제합니다.
- `dispatch_status`: 브라우저의 로컬 현재 월을 기준으로 시작 월 전은 `before`, 시작 월부터 종료 월까지는 `during`, 종료 월 후는 `after`입니다. 누락·잘못된 월·역전된 기간은 `unknown`입니다. UTC 변환은 하지 않습니다.
- 온보딩 저장 성공 시 입력값으로 즉시 identify하고, 완료 상태 전환으로 `ProfileAnalytics`가 마운트되면 내 프로필을 새로 조회해 서버 값으로 다시 확인합니다. 완료 이벤트에도 파견 속성이 적용되도록 입력값 갱신을 먼저 수행합니다.
- 온보딩을 마친 사용자의 앱 진입과 창 포커스 복귀 시 내 프로필을 조회하고 상태를 다시 계산합니다. API Key가 없으면 분석을 위한 추가 프로필 조회도 하지 않습니다.
- 온보딩 요청 이후 세션이 종료·변경되거나 응답 사용자가 다르면 이전 응답의 속성과 완료 상태를 적용하지 않습니다. 동일 사용자의 정상 토큰 갱신은 세션 변경으로 취급하지 않습니다.
- 파견 월 필드가 생략된 프로필 응답은 기존 속성을 유지합니다. 명시적인 `null`만 미입력으로 처리합니다.
- 탭 가시성 감지에 더해 `window.focus`도 구독하며, 컴포넌트가 내려가면 listener를 제거합니다.
- 프로필 쿼리는 기존 `USER_QUERY_KEY.ME()`를 공유합니다. 초기 캐시만으로 identify하지 않으며, 조회 실패는 화면과 온보딩 완료를 차단하지 않습니다. 동일 사용자·기간·상태의 중복 identify는 생략합니다.
- 비접속 중 상태는 갱신되지 않으며, 앱을 계속 열어 둔 상태의 월 변경을 위한 별도 타이머는 두지 않습니다. 다음 접속 또는 포커스 복귀 시 갱신합니다.
- 파견 전 사용자의 분석 기간은 파견 시작 월 한 달, 파견 중·미입력 사용자는 가입 후 7일입니다. 이 기간은 Amplitude 퍼널 설정에 반영하며 클라이언트에서 이벤트 전송을 제한하지 않습니다.

## Verification

- lint, TypeScript, 운영 빌드 검사 후 배포 환경에서 로그인·온보딩·작성·조회·북마크 동작을 수행하고 Amplitude에서 이벤트명·속성·사용자 ID를 확인합니다.
- 광고 차단기·네트워크 오류가 있는 경우에도 서비스 기능이 정상 동작하는지 확인합니다.

## References

- [Browser SDK 2 시작하기](https://amplitude.com/docs/sdks/analytics/browser/browser-sdk-2/get-started)
- [자동 수집 및 원격 설정](https://amplitude.com/docs/sdks/analytics/browser/browser-sdk-2/autocapture)
