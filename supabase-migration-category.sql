-- 이미 만들어진 프로젝트에 category 컬럼을 추가하는 마이그레이션입니다.
-- Supabase SQL Editor에서 한 번만 실행하세요.
-- 기존에 저장된 탭은 전부 자동으로 category='python'(Python 대단원)으로 들어갑니다.

alter table topics
  add column if not exists category text not null default 'python'
  check (category in ('c', 'python', 'c-examples', 'python-examples', 'ai-examples'));
