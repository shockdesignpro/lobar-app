-- ============================================================
-- Lobar Parda — 0020: buyurtma foydasi to'liq hisoblanadi
--  Foyda = buyurtma summasi − "Xarajatlar" bo'limidagi mahsulotlar − bog'langan xarajatlar
--          − ishchilar ish haqi (tikish va o'rnatish stavkalari bo'yicha; ish hali bajarilmagan bo'lsa ham)
-- ============================================================
create or replace function public.order_profit(p_order uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_total numeric; v_mat numeric; v_exp numeric;
  v_tik numeric; v_orn numeric; v_earned numeric;
begin
  if not public.has_perm('reports.view') then raise exception 'Ruxsat yo''q'; end if;
  select total into v_total from public.orders where id = p_order and deleted_at is null;
  if v_total is null then return null; end if;

  -- Buyurtmadagi "Xarajatlar" (mato, karniz va h.k.)
  select coalesce(sum(coalesce(quantity, 0) * unit_price), 0) into v_mat
  from public.order_items where order_id = p_order and deleted_at is null and section = 'mahsulot';

  -- Alohida kiritilgan, shu buyurtmaga bog'langan xarajatlar
  select coalesce(sum(amount), 0) into v_exp from public.expenses where order_id = p_order and deleted_at is null;

  -- Ishchilar ish haqi: miqdor × stavka (buyurtmada qotirilgan, bo'lmasa katalogdagi)
  select
    coalesce(sum(coalesce(i.quantity, 0) * coalesce(nullif(i.worker_rate, 0), p.worker_rate, 0)) filter (where i.section = 'tikish'), 0),
    coalesce(sum(coalesce(i.quantity, 0) * coalesce(nullif(i.worker_rate, 0), p.worker_rate, 0)) filter (where i.section = 'ustanovka'), 0)
  into v_tik, v_orn
  from public.order_items i left join public.products p on p.id = i.product_id
  where i.order_id = p_order and i.deleted_at is null;

  -- Bajarilgan ish bo'yicha hisoblangani kattaroq bo'lsa (stavka keyin o'zgargan) — o'shani olamiz
  select coalesce(sum(amount), 0) into v_earned from public.worker_earnings where order_id = p_order;

  return jsonb_build_object(
    'total', v_total,
    'materials', v_mat,
    'expenses', v_exp,
    'payroll_tikish', v_tik,
    'payroll_ornatish', v_orn,
    'payroll', greatest(v_tik + v_orn, v_earned),
    'profit', v_total - v_mat - v_exp - greatest(v_tik + v_orn, v_earned)
  );
end $$;
revoke execute on function public.order_profit(uuid) from public, anon;
grant execute on function public.order_profit(uuid) to authenticated;
