create table if not exists ai_insight_queue (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references growth_events(id) on delete set null,
  event_type text not null,
  priority int not null default 5,
  status text not null default 'pending',
  insight_type text not null default 'marketing_scan',
  payload jsonb not null default '{}'::jsonb,
  result jsonb,
  error text,
  run_after timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_ai_insight_queue_status on ai_insight_queue(status, run_after, priority);
create index if not exists idx_ai_insight_queue_event on ai_insight_queue(event_id);
