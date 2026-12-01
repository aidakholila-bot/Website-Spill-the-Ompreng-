-- Spill the Ompreng! — skema Supabase awal
-- Jalankan seluruh file ini melalui Supabase Dashboard > SQL Editor.
-- Data identitas, kronologi lengkap, dan path bukti berada di tabel privat.
-- Publik hanya dapat membaca statistik agregat serta timeline yang disiapkan admin.

create extension if not exists pgcrypto;

create table if not exists public.report_submissions (
  id uuid primary key,
  category text not null check (category in ('menu_tidak_layak','sanitasi_sppg','dugaan_keracunan','distribusi','pemenuhan_gizi','lainnya')),
  category_source text not null default 'manual' check (category_source in ('ai','manual','rules-fallback')),
  ai_confidence numeric(4,3) not null default 0 check (ai_confidence >= 0 and ai_confidence <= 1),
  sppg_name text not null check (length(trim(sppg_name)) between 1 and 180),
  kecamatan text not null check (length(trim(kecamatan)) between 1 and 100),
  kabupaten_kota text not null check (length(trim(kabupaten_kota)) between 1 and 100),
  provinsi text not null check (length(trim(provinsi)) between 1 and 100),
  incident_date date not null,
  narrative text not null check (length(trim(narrative)) between 20 and 5000),
  evidence_paths text[] not null default '{}',
  reporter_name text not null check (length(trim(reporter_name)) between 1 and 100),
  status text not null default 'received' check (status = 'received'),
  created_at timestamptz not null default now()
);

create table if not exists public.report_stats_totals (
  id integer primary key check (id = 1),
  total_reports bigint not null default 0,
  updated_at timestamptz not null default now()
);
insert into public.report_stats_totals (id, total_reports) values (1, 0) on conflict (id) do nothing;

create table if not exists public.report_stats_categories (
  category text primary key check (category in ('menu_tidak_layak','sanitasi_sppg','dugaan_keracunan','distribusi','pemenuhan_gizi','lainnya')),
  label text not null,
  total_reports bigint not null default 0,
  updated_at timestamptz not null default now()
);
insert into public.report_stats_categories (category, label) values
('menu_tidak_layak','Menu kurang layak'),
('sanitasi_sppg','Kebersihan dan sanitasi SPPG'),
('dugaan_keracunan','Dugaan kasus keracunan'),
('distribusi','Distribusi buruk'),
('pemenuhan_gizi','Ketidaksesuaian pemenuhan gizi'),
('lainnya','Aduan lainnya')
on conflict (category) do nothing;

create table if not exists public.report_stats_regions (
  region_key text primary key,
  kabupaten_kota text not null,
  provinsi text not null,
  total_reports bigint not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.report_stats_monthly (
  month_key text primary key check (month_key ~ '^[0-9]{4}-[0-9]{2}$'),
  total_reports bigint not null default 0,
  updated_at timestamptz not null default now()
);

-- Timeline hanya berisi ringkasan yang sudah disetujui admin untuk publikasi.
-- Jangan masukkan nama pelapor, nomor kontak, atau tautan berkas privat di sini.
create table if not exists public.public_timeline (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('menu_tidak_layak','sanitasi_sppg','dugaan_keracunan','distribusi','pemenuhan_gizi','lainnya')),
  area_label text not null,
  excerpt text not null check (length(trim(excerpt)) between 1 and 600),
  created_at timestamptz not null default now()
);

-- Laporan baru otomatis menambah statistik; trigger tidak membuka isi laporan.
create or replace function public.update_report_stats_after_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_month text;
  v_region_key text;
begin
  v_month := to_char(new.created_at at time zone 'Asia/Jakarta', 'YYYY-MM');
  v_region_key := lower(trim(new.kabupaten_kota)) || '|' || lower(trim(new.provinsi));

  insert into public.report_stats_totals (id, total_reports, updated_at)
  values (1, 1, now())
  on conflict (id) do update set total_reports = public.report_stats_totals.total_reports + 1, updated_at = now();

  insert into public.report_stats_categories (category, label, total_reports, updated_at)
  values (new.category,
    case new.category
      when 'menu_tidak_layak' then 'Menu kurang layak'
      when 'sanitasi_sppg' then 'Kebersihan dan sanitasi SPPG'
      when 'dugaan_keracunan' then 'Dugaan kasus keracunan'
      when 'distribusi' then 'Distribusi buruk'
      when 'pemenuhan_gizi' then 'Ketidaksesuaian pemenuhan gizi'
      else 'Aduan lainnya'
    end, 1, now())
  on conflict (category) do update set total_reports = public.report_stats_categories.total_reports + 1, updated_at = now();

  insert into public.report_stats_regions (region_key, kabupaten_kota, provinsi, total_reports, updated_at)
  values (v_region_key, trim(new.kabupaten_kota), trim(new.provinsi), 1, now())
  on conflict (region_key) do update set total_reports = public.report_stats_regions.total_reports + 1, updated_at = now();

  insert into public.report_stats_monthly (month_key, total_reports, updated_at)
  values (v_month, 1, now())
  on conflict (month_key) do update set total_reports = public.report_stats_monthly.total_reports + 1, updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_update_report_stats on public.report_submissions;
create trigger trg_update_report_stats after insert on public.report_submissions
for each row execute function public.update_report_stats_after_insert();

-- RLS: publik hanya boleh mengirim laporan, tidak boleh membaca atau mengubah laporan privat.
alter table public.report_submissions enable row level security;
drop policy if exists "Public can submit reports" on public.report_submissions;
create policy "Public can submit reports" on public.report_submissions
for insert to anon, authenticated
with check (
  status = 'received'
  and category in ('menu_tidak_layak','sanitasi_sppg','dugaan_keracunan','distribusi','pemenuhan_gizi','lainnya')
  and length(trim(reporter_name)) between 1 and 100
  and length(trim(narrative)) between 20 and 5000
  and created_at between now() - interval '5 minutes' and now() + interval '5 minutes'
);
revoke all on public.report_submissions from anon, authenticated;
grant insert on public.report_submissions to anon, authenticated;

-- RLS: statistik agregat dapat dibaca publik.
alter table public.report_stats_totals enable row level security;
alter table public.report_stats_categories enable row level security;
alter table public.report_stats_regions enable row level security;
alter table public.report_stats_monthly enable row level security;

drop policy if exists "Public can read total stats" on public.report_stats_totals;
create policy "Public can read total stats" on public.report_stats_totals for select to anon, authenticated using (true);
drop policy if exists "Public can read category stats" on public.report_stats_categories;
create policy "Public can read category stats" on public.report_stats_categories for select to anon, authenticated using (true);
drop policy if exists "Public can read region stats" on public.report_stats_regions;
create policy "Public can read region stats" on public.report_stats_regions for select to anon, authenticated using (true);
drop policy if exists "Public can read monthly stats" on public.report_stats_monthly;
create policy "Public can read monthly stats" on public.report_stats_monthly for select to anon, authenticated using (true);
grant select on public.report_stats_totals, public.report_stats_categories, public.report_stats_regions, public.report_stats_monthly to anon, authenticated;

-- RLS: publik hanya dapat membaca ringkasan yang dipilih untuk timeline.
alter table public.public_timeline enable row level security;
drop policy if exists "Public can read approved public timeline" on public.public_timeline;
create policy "Public can read approved public timeline" on public.public_timeline for select to anon, authenticated using (true);
grant select on public.public_timeline to anon, authenticated;

-- Bukti pendukung berada di bucket privat. Tidak ada policy baca publik.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('evidence-private','evidence-private',false,10485760,array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime'])
on conflict (id) do update set public=false, file_size_limit=10485760, allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "Anonymous can upload report evidence" on storage.objects;
create policy "Anonymous can upload report evidence" on storage.objects
for insert to anon, authenticated with check (bucket_id = 'evidence-private');

-- Aktifkan Realtime pada tabel ringkasan yang tidak menyimpan informasi pribadi.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='report_stats_totals') then alter publication supabase_realtime add table public.report_stats_totals; end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='report_stats_categories') then alter publication supabase_realtime add table public.report_stats_categories; end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='report_stats_regions') then alter publication supabase_realtime add table public.report_stats_regions; end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='report_stats_monthly') then alter publication supabase_realtime add table public.report_stats_monthly; end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='public_timeline') then alter publication supabase_realtime add table public.public_timeline; end if;
end $$;
