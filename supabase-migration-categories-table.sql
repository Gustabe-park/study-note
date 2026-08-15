-- 대단원(카테고리)을 앱에서 자유롭게 추가할 수 있도록,
-- 고정 5개짜리 CHECK 제약을 없애고 정식 categories 테이블로 옮기는 마이그레이션입니다.
-- Supabase SQL Editor에서 한 번만 실행하세요.

-- 1. 기존에 5개 값만 허용하던 제약 제거 (이제 카테고리를 자유롭게 추가해야 하므로)
alter table topics drop constraint if exists topics_category_check;

-- 2. categories 테이블 생성
create table if not exists categories (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  label text not null,
  position int not null default 0,
  created_at timestamptz not null default now()
);

alter table categories enable row level security;

create policy "categories_owner_all" on categories
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

alter publication supabase_realtime add table categories;

-- 3. 기존에 topics.category에 쓰이고 있던 5개 값을 정식 카테고리 행으로 시드
--    (user_id는 기존 topics에서 가져와, SQL 편집기에서 auth.uid()가 NULL로 잡히는 문제를 피함)
insert into categories (id, label, position, user_id)
select v.id, v.label, v.position, owner.user_id
from (values
  ('c', 'C언어', 0),
  ('python', 'Python', 1),
  ('c-examples', 'C언어 예제 코드', 2),
  ('python-examples', 'Python 예제 코드', 3),
  ('ai-examples', 'AI 예제 코드', 4)
) as v(id, label, position)
cross join (select distinct user_id from topics limit 1) as owner
on conflict (id) do nothing;

-- 4. topics.category가 정식으로 categories.id를 참조하도록 외래키 연결
alter table topics add constraint topics_category_fkey foreign key (category) references categories(id);
