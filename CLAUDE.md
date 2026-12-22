# 교직원 급식 확인 앱 작업 안내

학교 급식실 태블릿에서 교직원이 자기 이름을 눌러 급식을 기록하는 웹앱이다. 화면, 파일 구조, 데이터는 README.md에 있다.

## 요청하는 사람

수정 요청은 대개 개발자가 아닌 학교 선생님이 claude.ai/code에서 한다. 한국어로, 전문 용어 없이 답한다. 무엇이 어떻게 바뀌는지와 어떻게 확인하는지를 화면 기준으로 설명한다. 어느 화면의 무엇을 바꾸라는 건지 모호하면 고치기 전에 묻는다.

명단, 단가, 급식 없는 날, 태블릿 계정은 관리 화면에서 바꾸는 데이터다. 이런 요청이면 코드를 고치지 말고 관리 화면 어디서 바꾸는지 알려 준다.

## 고치고 반영하는 순서

1. 새 브랜치에서 고친다. main은 보호되어 있어 바로 push할 수 없다.
2. 빌드 과정은 없다. `public/` 파일이 그대로 사이트가 된다. 고친 JS 파일은 `node --check 파일경로`로 문법을 확인한다.
3. PR을 만든다. PR 설명에 바뀐 점과 확인 방법을 선생님이 읽을 수 있는 말로 적는다.
4. 몇 분 뒤 GitHub Actions가 PR에 미리보기 주소를 댓글로 단다. 배포가 실패하면 PR에 빨간 X가 뜬다.
5. 선생님이 PR을 합치면(Merge) 몇 분 뒤 https://school-lunch-sign.web.app 에 반영된다.

미리보기 사이트도 실제 데이터베이스에 연결된다. 확인은 미리보기 주소 끝에 `?demo`를 붙여 체험 모드로 하라고 안내한다. 체험 모드는 예시 명단을 쓰고 그 브라우저에만 저장한다.

## 지킬 것

- 공개 저장소다. 교직원 이름이나 명단, 비밀번호, 계정 아이디를 파일이나 커밋에 넣지 않는다.
- `firestore.rules`(보안 규칙)는 자동 배포되지 않는다. 규칙을 바꿔야 하는 기능이면 PR 제목 앞에 `[보안 규칙 배포 필요]`를 붙이고, 규칙이 배포되기 전에는 합치지 말라고 알린다. 누구나 읽거나 쓸 수 있게 규칙을 푸는 변경은 하지 않는다.
- 저장소 함수는 `public/js/store-firebase.js`(실제)와 `public/js/store-demo.js`(체험) 두 곳에 같은 이름과 동작으로 만든다.
- 새 JS·CSS 파일을 추가하거나 이름을 바꾸면 `public/sw.js`의 PRECACHE 목록도 고친다. 인터넷이 끊긴 태블릿에서도 화면이 열려야 한다.
- 이미 저장된 Firestore 문서와 어긋나게 바꾸지 않는다. 새 필드를 읽을 때는 그 필드가 없는 옛 문서도 처리한다.

## 배포 구조

- `.github/workflows/firebase-hosting-pull-request.yml`: PR마다 미리보기 채널 배포.
- `.github/workflows/firebase-hosting-merge.yml`: main에서 `public/`이나 `firebase.json`이 바뀌면 실제 사이트 배포. Actions 탭에서 손으로 다시 돌릴 수 있다.
- 둘 다 Hosting만 배포한다. 배포 계정(`github-hosting-deploy`)은 Hosting 관리 권한만 있다.
- 보안 규칙은 Firebase 프로젝트 소유자 PC에서 `firebase deploy --only firestore:rules`로 배포한다.
- 실제 사이트는 main의 `public/`을 따른다. 커밋하지 않은 파일을 로컬에서 `firebase deploy`로 올려도, 다음 자동 배포 때 main 내용으로 돌아간다.
