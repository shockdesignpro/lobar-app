-- ============================================================
-- Darcha — 0027: eski nom qoldiqlarini bazadan tozalash
--  * Xodimlarning ichki texnik pochtasi: @staff.lobarparda.uz -> @staff.darcha.uz
--    (bu pochta hech kimga ko'rinmaydi, faqat kirish uchun ishlatiladi).
--    Kirish funksiyasi va mavjud hisoblar bir vaqtda o'zgaradi — xodimlar
--    avvalgi login va kodi bilan kiraveradi.
--  * Rejali vazifalar nomi: lobar-... -> darcha-...
-- Supabase SQL Editor'da bir marta Run qilinadi. Qayta Run qilinsa ham xato bermaydi.
-- Hammasi bitta blokda: xato bo'lsa hech narsa o'zgarmaydi.
-- ============================================================

do $$
declare
  v_def text := pg_get_functiondef('public.staff_check_code(text,text)'::regprocedure);
begin
  if position('@staff.lobarparda.uz' in v_def) > 0 then
    execute replace(v_def, '@staff.lobarparda.uz', '@staff.darcha.uz');
  end if;

  update auth.users
     set email = replace(email, '@staff.lobarparda.uz', '@staff.darcha.uz')
   where email like '%@staff.lobarparda.uz';

  update auth.identities
     set identity_data = jsonb_set(identity_data, '{email}',
           to_jsonb(replace(identity_data->>'email', '@staff.lobarparda.uz', '@staff.darcha.uz')))
   where identity_data->>'email' like '%@staff.lobarparda.uz';

  if to_regclass('cron.job') is not null then
    if exists (select 1 from cron.job where jobname = 'lobar-unassigned') then
      perform cron.unschedule('lobar-unassigned');
      perform cron.schedule('darcha-unassigned', '0 4 * * *', 'select public.push_unassigned_check()');
    end if;
    if exists (select 1 from cron.job where jobname = 'lobar-notifications-cleanup') then
      perform cron.unschedule('lobar-notifications-cleanup');
      perform cron.schedule('darcha-notifications-cleanup', '30 4 * * *', 'select public.push_unassigned_check_cleanup()');
    end if;
  end if;
end $$;

-- Tekshirish: ikkalasi ham 0 chiqishi kerak
select (select count(*) from auth.users where email like '%lobarparda%') as eski_pochta,
       (select count(*) from cron.job where jobname like 'lobar-%') as eski_vazifa;
