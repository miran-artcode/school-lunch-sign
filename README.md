# 교직원 급식 확인

급식실 입구 태블릿에서 교직원이 자기 이름을 눌러 급식을 기록하는 웹앱입니다. 매달 명단을 출력해 서명 종이를 바꾸고 횟수를 세던 일을 대신합니다. Firebase(Google Cloud)의 Hosting, Firestore, Authentication으로 돌아갑니다.

- 앱: <https://school-lunch-sign.web.app>
- 체험(예시 명단, 브라우저에만 저장): <https://school-lunch-sign.web.app/?demo>

## 쓰는 방법

**체크 화면(태블릿)**

- 교사, 직원, 강사 탭을 고르고 이름을 누르면 오늘 식사가 기록됩니다. 기록되면 이름 칸에 확인 도장이 찍힙니다.
- 인원이 많으면 이름 첫 글자(초성) 버튼으로 좁힐 수 있습니다.
- 잘못 눌렀으면 확인 창의 "잘못 눌렀어요"를 누르거나, 5분 안에 이름을 다시 눌러 취소합니다.
- 설정에서 서명 받기를 켜면 이름을 누른 뒤 손가락으로 서명합니다.
- 인터넷이 끊겨도 체크는 그대로 됩니다. 기록은 태블릿에 보관했다가 연결되면 저절로 올라가고, 그동안 화면 위에 노란 띠와 보관 중인 건수가 보입니다.
- 한 번 연 태블릿은 앱 파일을 기기에 보관하므로(`sw.js`), 인터넷이 끊긴 채 새로 고침하거나 앱을 다시 열어도 화면이 뜹니다.
- 노란 띠가 떠 있을 때는 로그아웃하거나 브라우저 데이터를 지우지 마세요. 올라가지 않은 기록이 남아 있습니다.

**관리 화면(관리자 로그인)**

- 오늘 현황: 날짜별로 먹은 사람과 아직 체크하지 않은 사람을 보고, 빠뜨린 사람을 추가하거나 잘못된 기록을 지웁니다. 그날 명단을 인쇄합니다.
- 명단: 한 명씩 추가하거나 엑셀에서 붙여넣습니다. 구분 변경, 비고(동명이인 구분), 퇴직·휴직자 비활성화.
- 월별 집계: 이름 × 날짜 표, 개인별 횟수와 금액, 엑셀 내려받기, 서명부 인쇄(A4 가로).
- 설정: 화면 제목, 교사·직원·강사 단가, 서명 받기, 급식 없는 날(방학 등), 계정(관리자, 체크 태블릿).

처음 주소를 열면 첫 관리자 계정을 만드는 화면이 나옵니다. 그다음 설정의 계정에서 태블릿용 아이디를 만들어 태블릿에서 한 번 로그인해 두면 됩니다.

주소 뒤에 `?demo`를 붙이면 예시 명단이 든 체험 모드로 열립니다. 체험 모드 데이터는 그 브라우저에만 저장됩니다.

## 구조

```
public/             호스팅되는 파일 (빌드 과정 없음)
  index.html
  sw.js             서비스 워커: 앱 파일을 기기에 보관해 오프라인에서도 화면을 연다
  css/style.css
  js/app.js         시작, 로그인, 화면 전환
  js/kiosk.js       체크 화면
  js/admin.js       관리 화면
  js/store-firebase.js  Firestore·Auth 저장소
  js/store-demo.js  체험 모드 저장소(localStorage)
  js/month.js       월별 집계 계산
  js/print.js       인쇄 양식
  js/export.js      엑셀 내보내기(SheetJS)
  js/signpad.js     서명 받기
  js/firebase-config.js  Firebase 웹 앱 설정값
firestore.rules     보안 규칙
firebase.json       Hosting, Firestore, Auth(이메일/비밀번호) 설정
```

### 데이터

| 컬렉션 | 내용 |
| --- | --- |
| `staff/{id}` | 이름, 구분(teacher/employee/lecturer), 비고, 재직 여부 |
| `meals/{날짜_교직원ID}` | 날짜, 교직원, 체크 시각, 체크 당시 구분, 입력 방식 |
| `signs/{날짜_교직원ID}` | 서명 이미지(서명 받기를 켰을 때) |
| `settings/main` | 화면 제목, 단가, 서명 받기, 급식 없는 날 |
| `users/{이메일}` | 역할(admin/kiosk) |
| `meta/setup` | 첫 관리자 등록 여부 |

식사 기록의 문서 ID가 `날짜_교직원ID`라서 같은 사람이 하루에 두 번 기록되지 않습니다.

### 보안

- `users`에 등록된 계정만 명단을 보고 체크할 수 있습니다. 명단이 바깥에 드러나지 않도록 체크 화면도 로그인해서 씁니다.
- 명단, 설정, 계정은 관리자만 바꿉니다. 체크 태블릿 계정은 기록을 만들고, 만든 지 5분 안에만 취소할 수 있습니다.
- 태블릿을 잃어버리면 설정의 계정에서 그 아이디의 권한을 빼면 됩니다.

## 내 Firebase 프로젝트에 올리기

1. [Firebase CLI](https://firebase.google.com/docs/cli)를 설치하고 `firebase login`.
2. 프로젝트와 웹 앱을 만듭니다. 표시 이름은 영문만 됩니다.

   ```sh
   firebase projects:create 프로젝트-ID --display-name "School Lunch"
   firebase apps:create web lunch-web --project 프로젝트-ID
   firebase apps:sdkconfig web --project 프로젝트-ID
   ```

3. 마지막 명령이 보여 준 값을 `public/js/firebase-config.js`에 넣고, `.firebaserc`의 프로젝트 ID를 바꿉니다.
4. Firebase 콘솔의 Firestore Database에서 데이터베이스를 서울 리전(`asia-northeast3`)으로 만듭니다. 이 단계를 건너뛰고 배포하면 미국 리전에 자동으로 만들어집니다.
5. 배포합니다. 이메일/비밀번호 로그인도 이때 켜집니다.

   ```sh
   firebase deploy
   ```

무료 요금제(Spark)로 충분합니다. 교직원 100명이 매일 체크해도 하루 무료 한도의 일부만 씁니다.
