-- =====================================================================
-- schema.sql  |  WebGIS SPPG Kab. Tulang Bawang
-- Jalankan PERTAMA di Supabase > SQL Editor, lalu jalankan seed.sql
-- =====================================================================
create extension if not exists postgis;

drop function if exists sekolah_dalam_radius(int, date);
drop table if exists sekolah cascade;
drop table if exists sppg cascade;
drop table if exists kecamatan cascade;
drop sequence if exists sppg_seq;

-- 1) Batas kecamatan (poligon disimpan sebagai GeoJSON + geometry PostGIS)
create table kecamatan (
  adm3_pcode text primary key,
  adm3_name  text not null unique,
  geojson    jsonb not null,                 -- Feature utuh, dipakai Leaflet
  geom       geometry(MultiPolygon, 4326)    -- dipakai analisis PostGIS
);

-- 2) SPPG (dapur MBG)  -> tabel yang bisa di-CRUD dari web
create sequence sppg_seq start 25;           -- ID baru: SPPG-25, SPPG-26, ...
create table sppg (
  sppg_id            text primary key
                     default ('SPPG-' || lpad(nextval('sppg_seq')::text, 2, '0')),
  nama               text not null,
  kecamatan          text not null references kecamatan(adm3_name) on update cascade,
  lng                double precision not null check (lng between 94 and 142),
  lat                double precision not null check (lat between -11 and 7),
  kapasitas          integer not null default 3000 check (kapasitas >= 0),
  beban_pct          numeric(6,1),
  tgl_operasi        date not null,
  tgl_operasi_status text default 'SIMULASI',
  status             text default 'Beroperasi',
  sumber1            text,
  sumber2            text,
  geom               geometry(Point, 4326)
                     generated always as (st_setsrid(st_makepoint(lng, lat), 4326)) stored,
  created_at         timestamptz not null default now()
);

-- 3) Sekolah sasaran (dari OpenStreetMap)
create table sekolah (
  id               bigint generated always as identity primary key,
  nama             text not null,
  kecamatan        text not null references kecamatan(adm3_name) on update cascade,
  jenjang          text,
  npsn             text,
  murid_est        integer,
  murid_est_metode text,
  sumber           text,
  lng              double precision not null,
  lat              double precision not null,
  geom             geometry(Point, 4326)
                   generated always as (st_setsrid(st_makepoint(lng, lat), 4326)) stored
);

create index kecamatan_geom_gix on kecamatan using gist (geom);
create index sppg_geom_gix      on sppg      using gist (geom);
create index sekolah_geom_gix   on sekolah   using gist (geom);

-- 4) Row Level Security
alter table kecamatan enable row level security;
alter table sppg      enable row level security;
alter table sekolah   enable row level security;

create policy "baca publik kecamatan" on kecamatan for select using (true);
create policy "baca publik sekolah"   on sekolah   for select using (true);

-- SPPG: baca + tambah + ubah + hapus dibuka untuk DEMO tugas.
-- (Untuk produksi: ganti ke 'to authenticated' dan pakai Supabase Auth.)
create policy "baca publik sppg"  on sppg for select using (true);
create policy "tambah sppg"       on sppg for insert with check (true);
create policy "ubah sppg"         on sppg for update using (true) with check (true);
create policy "hapus sppg"        on sppg for delete using (true);

-- Hak akses SQL untuk REST API Supabase (RLS tetap membatasi baris yang dapat diakses).
grant usage on schema public to anon, authenticated;
grant select on table kecamatan, sekolah to anon, authenticated;
grant select, insert, update, delete on table sppg to anon, authenticated;
grant usage, select on sequence sppg_seq to anon, authenticated;

-- 5) Analisis spasial di database (PostGIS): status layanan sekolah
--    Panggil: POST /rest/v1/rpc/sekolah_dalam_radius  {"radius_m":6000,"tgl":"2026-10-31"}
create or replace function sekolah_dalam_radius(radius_m int default 6000,
                                                tgl date default current_date)
returns table (sekolah_id bigint, nama_sekolah text, kec text, terlayani boolean)
language sql stable as $$
  select s.id, s.nama, s.kecamatan,
         exists (select 1 from sppg p
                 where p.tgl_operasi <= tgl
                   and st_dwithin(s.geom::geography, p.geom::geography, radius_m))
  from sekolah s
$$;

grant execute on function sekolah_dalam_radius(int, date) to anon, authenticated;
