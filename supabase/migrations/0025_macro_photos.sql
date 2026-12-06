-- ============================================================
-- Lobar Parda — 0025: Makros rasmlari
--  * Har bir makrosga bir nechta rasm (masalan, shu to'plam bilan tikilgan parda namunalari).
--  * Rasmlar "macro-photos" papkasida: ko'rish hamma uchun ochiq havola orqali,
--    yuklash va o'chirish — "Katalog va narxlarni o'zgartirish" ruxsati bilan.
-- Supabase SQL Editor'da bir marta Run qilinadi. Qayta Run qilinsa ham xato bermaydi.
-- ============================================================

alter table public.macros add column if not exists photos text[] not null default '{}';

insert into storage.buckets (id, name, public) values ('macro-photos', 'macro-photos', true)
  on conflict (id) do update set public = true;

drop policy if exists macro_photos_insert on storage.objects;
create policy macro_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'macro-photos' and public.has_perm('catalog.edit'));
drop policy if exists macro_photos_delete on storage.objects;
create policy macro_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'macro-photos' and public.has_perm('catalog.edit'));
