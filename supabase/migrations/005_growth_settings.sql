create table if not exists growth_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_at timestamptz not null default now()
);

insert into growth_settings (key, value, description)
values
('defaults', '{
  "unknownLabel": "Unknown",
  "defaultChannel": "qr",
  "defaultSource": "qr",
  "defaultMedium": "qr",
  "defaultProduct": "qr",
  "defaultService": "qr",
  "defaultCurrency": "NGN"
}'::jsonb, 'Default labels and fallback values for Growth Intelligence'),

('hashing', '{
  "visitorHashLength": 40,
  "sessionHashLength": 40
}'::jsonb, 'Hash length controls'),

('session', '{
  "mode": "daily_source_campaign",
  "timezone": "UTC"
}'::jsonb, 'Session grouping rules'),

('geo', '{
  "enabled": false,
  "provider": null,
  "storeCity": true,
  "storeRegion": true,
  "storeCountry": true
}'::jsonb, 'Location enrichment settings'),

('attribution', '{
  "utmPriority": true,
  "captureReferer": true,
  "captureEntryPoint": true
}'::jsonb, 'Attribution rules')
on conflict (key) do nothing;
