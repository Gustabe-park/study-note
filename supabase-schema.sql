-- Supabase SQL Editor에서 그대로 실행하세요.

create table if not exists categories (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  label text not null,
  position int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  language text not null check (language in ('python', 'c')),
  category text not null references categories(id),
  description text not null default '',
  position int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists snippets (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references topics(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  code text not null,
  note text not null default '',
  position int not null default 0,
  created_at timestamptz not null default now()
);

alter table categories enable row level security;
alter table topics enable row level security;
alter table snippets enable row level security;

create policy "categories_owner_all" on categories
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "topics_owner_all" on topics
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "snippets_owner_all" on snippets
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 실시간 동기화(PC/폰 자동 반영)를 위해 realtime publication에 추가
alter publication supabase_realtime add table categories;
alter publication supabase_realtime add table topics;
alter publication supabase_realtime add table snippets;

-- 기본 대단원 5개는 앱이 처음 로그인했을 때 자동으로 만들어줍니다 (app.js 참고).
