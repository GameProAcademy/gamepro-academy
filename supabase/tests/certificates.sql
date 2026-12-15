-- Certificate issuance + public verification. Transaction + rollback.
begin;
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at) values
 ('88888888-8888-8888-8888-888888888888','00000000-0000-0000-0000-000000000000','authenticated','authenticated','cert@test.local', now());
update public.profiles set display_name = 'Aluno Teste' where id = '88888888-8888-8888-8888-888888888888';
insert into public.courses (id, slug, status, certificate_enabled) values ('c0000000-0000-0000-0000-0000000000c1','cert-curso','published', true);
insert into public.course_translations (course_id, locale, status, title) values ('c0000000-0000-0000-0000-0000000000c1','pt-BR','published','Curso Certificado');
insert into public.modules (id, course_id, position, status) values ('d0000000-0000-0000-0000-0000000000c1','c0000000-0000-0000-0000-0000000000c1',1,'published');
insert into public.lessons (id, module_id, position, status) values ('e0000000-0000-0000-0000-0000000000c1','d0000000-0000-0000-0000-0000000000c1',1,'published');
insert into public.enrollments (user_id, course_id) values ('88888888-8888-8888-8888-888888888888','c0000000-0000-0000-0000-0000000000c1');
create temp table results (test text, pass boolean) on commit drop;
create temp table code (v text) on commit drop;
grant all on results, code to anon, authenticated;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"88888888-8888-8888-8888-888888888888","role":"authenticated"}',true);
do $$ begin
  begin perform public.issue_certificate('c0000000-0000-0000-0000-0000000000c1'); insert into results values ('blocked_before_completion', false);
  exception when insufficient_privilege then insert into results values ('blocked_before_completion', true); end;
end $$;
select public.save_lesson_progress('e0000000-0000-0000-0000-0000000000c1', 0, 1, true);
insert into code select verification_code from public.issue_certificate('c0000000-0000-0000-0000-0000000000c1');
insert into results select 'issued_after_completion', (select count(*) from code) = 1 and (select length(v) from code) = 18;
insert into results select 'idempotent', (select verification_code from public.issue_certificate('c0000000-0000-0000-0000-0000000000c1')) = (select v from code);
insert into results select 'own_certificate_visible', (select count(*) from public.certificates) = 1;
reset role;
set local role anon;
insert into results select 'public_verify_valid', (select valid and student_name = 'Aluno Teste' and course_title = 'Curso Certificado' from public.verify_certificate((select v from code)));
insert into results select 'public_verify_unknown_empty', (select count(*) from public.verify_certificate('000000000000000000')) = 0;
insert into results select 'anon_cannot_list_certificates', (select count(*) from public.certificates) = 0;
reset role;
select * from results;
rollback;
