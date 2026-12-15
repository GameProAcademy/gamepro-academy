-- Pre-existing bug found while testing the page builder live: the core schema's check
-- `slug ~ '^[a-z0-9-/]{1,120}$'` is an invalid regex ("9-/" range), so every insert failed with 2201B.
do $$
declare c text;
begin
  select conname into c from pg_constraint
   where conrelid = 'public.pages'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%slug%';
  if c is not null then execute format('alter table public.pages drop constraint %I', c); end if;
end $$;
alter table public.pages add constraint pages_slug_check check (slug ~ '^[a-z0-9/-]{1,120}$');
