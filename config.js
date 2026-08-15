// ------------------------------------------------------------------
// Supabase 설정
// ------------------------------------------------------------------
// 아래 두 값을 비워두면 앱은 "로컬 모드"로 동작합니다.
// (이 브라우저에만 데이터가 저장되고, 다른 기기와는 동기화되지 않습니다)
//
// PC <-> 폰 동기화를 켜려면:
//   1. https://supabase.com 에서 무료 프로젝트 생성
//   2. supabase-schema.sql 내용을 SQL Editor에서 실행
//   3. 프로젝트 Settings > API 에서 Project URL, anon public key 복사
//   4. 아래 두 값에 붙여넣기
// 자세한 절차는 README.md 참고
// ------------------------------------------------------------------

window.APP_CONFIG = {
  supabaseUrl: "https://hmggbwtwyikwdkntnjus.supabase.co",
  supabaseAnonKey: "sb_publishable_4qcI9pNcIW9exNH6Api43w_Lc1JJ5V8",
};
