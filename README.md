# 코딩 학습 노트

Python / C 학습 내용을 탭(주제)별로 정리하는 웹앱입니다.
- 탭 = 하나의 주제 (예: "파이썬 리스트", "C 배열")
- 각 탭 = 언어(Python/C) + 설명 + 여러 개의 예제 코드
- 탭 이름은 더블클릭으로 바로 변경 가능
- 코드에는 Python/C 문법 하이라이팅 적용 (Prism.js)

## 1. 지금 바로 로컬 모드로 써보기

별도 설정 없이 `index.html`을 브라우저로 열면 바로 사용할 수 있습니다.
단, 이 모드는 **해당 브라우저에만 저장**되고 다른 기기와 동기화되지 않습니다.

## 2. PC ↔ 폰 동기화 켜기 (Supabase)

### 2-1. Supabase 프로젝트 생성
1. https://supabase.com 가입 후 "New project" 생성 (무료 플랜으로 충분)
2. 프로젝트가 만들어지면 좌측 메뉴 **SQL Editor** 클릭
3. 이 폴더의 `supabase-schema.sql` 내용을 전체 복사해서 붙여넣고 실행 (Run)

### 2-2. 이메일 로그인 확인
좌측 메뉴 **Authentication > Providers**에서 Email이 켜져 있는지 확인하세요 (기본값으로 켜져 있음).
테스트를 빠르게 하고 싶다면 **Authentication > Settings**에서 "Confirm email"을 꺼두면
회원가입 즉시 로그인할 수 있습니다 (개인용 앱이라 꺼도 무방).

### 2-3. API 키 연결
좌측 메뉴 **Settings > API**에서 다음 두 값을 복사합니다.
- Project URL
- anon public key

`config.js` 파일을 열어 아래처럼 채워 넣으세요.

```js
window.APP_CONFIG = {
  supabaseUrl: "https://xxxxxxxx.supabase.co",
  supabaseAnonKey: "eyJhbGciOi...",
};
```

저장 후 `index.html`을 새로고침하면 로그인 화면이 나타납니다. 이메일/비밀번호로 회원가입 → 로그인하면
이제부터 만드는 탭/설명/예제 코드는 모두 Supabase에 저장되고, 다른 기기에서 같은 계정으로 로그인하면
그대로 보이고 실시간으로 동기화됩니다.

## 3. 폰에서도 쓸 수 있게 배포하기

로컬 파일(`file://`)은 폰에서 열기 번거로우니, 무료 정적 호스팅에 올려서 URL로 접속하는 걸 권장합니다.

### Netlify 사용 (제일 간단)
1. https://app.netlify.com 가입
2. "Add new site" > "Deploy manually"
3. `coding_notes_app` 폴더를 통째로 드래그 앤 드롭
4. 발급된 URL(예: `https://your-app.netlify.app`)을 PC와 폰 브라우저에서 열면 끝

### Vercel 사용
```bash
npm install -g vercel
cd coding_notes_app
vercel --prod
```

배포된 URL은 북마크하거나 폰 홈 화면에 추가(Add to Home Screen)해두면 앱처럼 쓸 수 있습니다.

## 4. 파일 구조

```
coding_notes_app/
  index.html          진입점
  style.css           스타일
  app.js              화면 로직 (탭, 모달, 렌더링)
  config.js           Supabase 접속 정보 (비워두면 로컬 모드)
  db-local.js         로컬(localStorage) 백엔드
  db-supabase.js       Supabase 백엔드 (인증 + 실시간 동기화)
  supabase-schema.sql  DB 테이블/보안 정책 SQL
```

## 5. 나중에 다른 언어 추가하려면

- `db-*.js`의 `language` 값 체크(`c`, `python`)와 `supabase-schema.sql`의
  `check (language in ('python','c'))` 부분에 원하는 언어를 추가
- `index.html`에서 Prism 컴포넌트 스크립트 추가 (예: `prism-javascript.min.js`)
- `app.js`의 `LANG_LABEL`과 `openNewTopicModal`의 언어 선택 버튼에 항목 추가
