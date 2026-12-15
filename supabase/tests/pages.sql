-- Page builder storage + public visibility. Transaction + rollback.
begin;
create temp table results (test text, pass boolean) on commit drop;
grant all on results to anon, authenticated;
insert into public.pages (id, slug) values ('f0000000-0000-0000-0000-0000000000f1', 'teste-pagina');
insert into results select 'insert_ok', true;
do $$ begin
  begin insert into public.pages (slug) values ('Maiúscula'); insert into results values ('bad_slug_rejected', false);
  exception when check_violation then insert into results values ('bad_slug_rejected', true); end;
end $$;
insert into public.page_versions (id, page_id, locale, document) values
  ('f0000000-0000-0000-0000-0000000000a1','f0000000-0000-0000-0000-0000000000f1','pt-BR','{"version":1,"blocks":[]}'),
  ('f0000000-0000-0000-0000-0000000000a2','f0000000-0000-0000-0000-0000000000f1','pt-BR','{"version":1,"blocks":[{"id":"x"}]}');
insert into public.page_translations (page_id, locale, status, title, published_version_id) values
  ('f0000000-0000-0000-0000-0000000000f1','pt-BR','draft','Teste', null);
set local role anon;
insert into results select 'draft_page_hidden', (select count(*) from public.pages where slug = 'teste-pagina') = 0;
reset role;
update public.pages set status = 'published' where id = 'f0000000-0000-0000-0000-0000000000f1';
update public.page_translations set status = 'published', published_version_id = 'f0000000-0000-0000-0000-0000000000a1' where page_id = 'f0000000-0000-0000-0000-0000000000f1';
set local role anon;
insert into results select 'published_page_visible', (select count(*) from public.pages where slug = 'teste-pagina') = 1;
insert into results select 'only_published_version_visible', (select count(*) from public.page_versions where page_id = 'f0000000-0000-0000-0000-0000000000f1') = 1
  and exists (select 1 from public.page_versions where id = 'f0000000-0000-0000-0000-0000000000a1');
do $$ begin
  begin insert into public.pages (slug) values ('anon-page'); insert into results values ('anon_cannot_write', false);
  exception when insufficient_privilege then insert into results values ('anon_cannot_write', true); end;
end $$;
reset role;
select * from results;
rollback;
