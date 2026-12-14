-- ParkingCar as a publishing brand: its Facebook page and TikTok account.
update public.site_settings
set value = value || '{"parkingcar": ["facebook", "tiktok"]}'::jsonb
where key = 'social_routes' and not (value ? 'parkingcar');
