-- Free tools: also count clicks toward us from a tool page (action 'cta', detail
-- contact / systems / service / whatsapp), for the tools -> leads funnel in the dashboard.
-- Same function as 20261207170000_tool_usage_barcode_generator.sql, one more allowed action.
create or replace function public.log_tool_event(p_tool text, p_action text, p_detail text default null, p_device text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_tool not in ('quote-generator','merge-pdf','pdf-editor','split-pdf','image-to-pdf','pdf-to-image','digital-business-card','barcode-generator','work-hours-calculator','vat-calculator','whatsapp-link-generator')
     or p_action not in ('use','download','copy','promo_view','promo_click','cta') then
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
