-- ============================================================
-- Lobar Parda — 0026: Deraza/eshikning "Ichi" o'lchami
--  * Bo'yi va Eni yonida ixtiyoriy "Ichi" (metrda). Hisob-kitobga ta'sir qilmaydi,
--    chekda va buyurtma sahifasida ko'rinadi.
--  * save_order funksiyasining bazadagi joriy matniga faqat "depth" qo'shiladi
--    (funksiya qayta yozilmaydi — boshqa o'zgarishlar saqlanib qoladi).
-- Supabase SQL Editor'da bir marta Run qilinadi. Qayta Run qilinsa ham xato bermaydi.
-- ============================================================

alter table public.openings add column if not exists depth text;
do $$ begin
  alter table public.openings add constraint openings_depth_len check (depth is null or char_length(depth) <= 20);
exception when duplicate_object then null; end $$;

do $$
declare
  v_def text := pg_get_functiondef('public.save_order(jsonb)'::regprocedure);
  v_new text;
begin
  if position('depth' in v_def) > 0 then
    raise notice 'save_order: depth allaqachon bor';
    return;
  end if;
  v_new := replace(v_def,
    'insert into public.openings (id, room_id, kind, height, width, rail_type, color, auto_off, sort_order)',
    'insert into public.openings (id, room_id, kind, height, width, rail_type, color, auto_off, sort_order, depth)');
  v_new := replace(v_new,
    'coalesce((v_open->>''sort_order'')::int, 0))',
    'coalesce((v_open->>''sort_order'')::int, 0), nullif(trim(v_open->>''depth''), ''''))');
  v_new := replace(v_new,
    'auto_off = excluded.auto_off, sort_order = excluded.sort_order, deleted_at = null',
    'auto_off = excluded.auto_off, sort_order = excluded.sort_order, depth = excluded.depth, deleted_at = null');
  -- Uchala joy ham topilganini tekshirish (aks holda hech narsa o'zgarmaydi)
  if (length(v_new) - length(replace(v_new, 'depth', ''))) / length('depth') < 4 then
    raise exception 'save_order matni kutilganidek emas — 0026 qo''llanmadi. Claude''ga xabar bering.';
  end if;
  execute v_new;
end $$;
