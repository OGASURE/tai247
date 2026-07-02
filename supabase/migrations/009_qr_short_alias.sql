alter table qr_codes add column if not exists short_alias text;
create unique index if not exists idx_qr_codes_short_alias on qr_codes(short_alias) where short_alias is not null;
