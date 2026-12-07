-- Free tool usage: accept the new tool 'barcode-generator' (tools/barcode-generator.html).
-- Same function as 20261204120000_tool_usage.sql, one more name in the allowed list.
create or replace function public.log_tool_event(p_tool text, p_action text, p_detail text default null, p_device text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_tool not in ('quote-generator','merge-pdf','pdf-editor','split-pdf','image-to-pdf','pdf-to-image','digital-business-card','barcode-generator','work-hours-calculator','vat-calculator','whatsapp-link-generator')
     or p_action not in ('use','download','copy','promo_view','promo_click') then
    return;
  end if;
  -- flood guard: a broken page or a bot cannot fill the table
  if (select count(*) from public.tool_events where created_at > now() - interval '1 minute') >= 300 then
    return;
  end if;
  insert into public.tool_events (tool, action, detail, device)
  values (p_tool, p_action,
          nullif(left(regexp_replace(lower(coalesce(p_detail, '')), '[^a-z0-9_-]', '', 'g'), 24), ''),
          case when p_device in ('android','ios','desktop') then p_device end);
end $$;
revoke all on function public.log_tool_event(text, text, text, text) from public;
grant execute on function public.log_tool_event(text, text, text, text) to anon, authenticated;
