import { Fragment, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { LOCALES, type Locale } from '@gamepro/shared';
import { Flag } from '../../components/LanguageSelector';
import { Button, Card, Field, PageHeader, Spinner } from '../../components/ui';
import { api, ApiError } from '../../lib/api';
import { DeleteCourse } from './DeleteCourse';
import { RTABLE, RTBODY, RTD, RTD_MAIN, RTHEAD, RTR } from './responsive';

interface Row {
  id: string;
  slug: string;
  status: string;
  course_translations: { locale: Locale; status: string; title: string }[];
  modules: { count: number }[];
}

export const STATUS_PT: Record<string, string> = {
  draft: 'Rascunho',
  published: 'Publicado',
  archived: 'Arquivado',
  untranslated: 'Não traduzido',
  in_review: 'Em revisão',
};

export function slugify(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 96);
}

export function AdminCourses() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const list = useQuery({
    queryKey: ['admin-courses'],
    queryFn: () => api<{ courses: Row[] }>('/v1/admin/courses'),
  });
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () =>
      api<{ id: string }>('/v1/admin/courses', {
        method: 'POST',
        body: JSON.stringify({ slug, translations: { 'pt-BR': { title, status: 'draft' } } }),
      }),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['admin-courses'] });
      navigate(`/admin/courses/${r.id}`);
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    create.mutate();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administração"
        title="Cursos"
        subtitle="Crie, traduza, publique e organize os cursos da Academy."
        map="de_inferno"
      />
      <Card>
        <h2 className="mb-4 font-display font-bold uppercase tracking-tight">Novo curso</h2>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field
            label="Título (pt-BR)"
            required
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setSlug(slugify(e.target.value));
            }}
          />
          <Field
            label="Slug"
            required
            pattern="[a-z0-9-]{2,96}"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
          />
          <Button type="submit" disabled={create.isPending}>
            <Plus className="h-4 w-4" /> Criar
          </Button>
        </form>
        {create.error && (
          <p className="mt-3 text-sm text-danger">
            {create.error instanceof ApiError && create.error.code === 'conflict'
              ? 'Já existe um curso com esse slug.'
              : 'Não foi possível criar o curso.'}
          </p>
        )}
      </Card>

      {list.isLoading && <Spinner label="Carregando…" />}
      {list.isError && <p className="text-danger">Não foi possível carregar os cursos.</p>}
      {list.data && (
        <div className="overflow-x-auto rounded-2xl border border-line/70">
          <table className={RTABLE}>
            <thead className={`bg-graphite text-muted-fg ${RTHEAD}`}>
              <tr>
                <th className="px-4 py-3">Curso</th>
                <th className="px-4 py-3">Situação</th>
                <th className="px-4 py-3">Idiomas</th>
                <th className="px-4 py-3">Módulos</th>
                <th className="px-4 py-3">
                  <span className="sr-only">Excluir</span>
                </th>
              </tr>
            </thead>
            <tbody className={`divide-y divide-white/5 ${RTBODY}`}>
              {list.data.courses.map((c) => {
                const pt = c.course_translations.find((x) => x.locale === 'pt-BR');
                return (
                  <Fragment key={c.id}>
                    <tr className={`hover:bg-white/[0.03] max-lg:px-4 ${RTR}`}>
                      <td className={`px-4 py-3 ${RTD_MAIN}`}>
                        <Link
                          to={`/admin/courses/${c.id}`}
                          className="font-medium hover:text-lime-brand"
                        >
                          {pt?.title ?? c.slug}
                        </Link>
                        <div className="text-xs text-muted-fg">/{c.slug}</div>
                      </td>
                      <td data-label="Situação" className={`px-4 py-3 ${RTD}`}>
                        {STATUS_PT[c.status] ?? c.status}
                      </td>
                      <td data-label="Idiomas" className={`px-4 py-3 ${RTD}`}>
                        <div className="flex gap-1.5">
                          {LOCALES.map((l) => {
                            const tr = c.course_translations.find((x) => x.locale === l);
                            return (
                              <span
                                key={l}
                                title={`${l}: ${STATUS_PT[tr?.status ?? 'untranslated']}`}
                                className={tr?.status === 'published' ? '' : 'opacity-25'}
                              >
                                <Flag locale={l} />
                              </span>
                            );
                          })}
                        </div>
                      </td>
                      <td data-label="Módulos" className={`px-4 py-3 ${RTD}`}>
                        {c.modules[0]?.count ?? 0}
                      </td>
                      <td className="px-4 py-3 text-right max-lg:self-end max-lg:p-0">
                        <Button
                          variant="danger"
                          aria-label={`Excluir o curso ${pt?.title ?? c.slug}`}
                          aria-expanded={deleting === c.id}
                          onClick={() => setDeleting(deleting === c.id ? null : c.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                    {deleting === c.id && (
                      <tr className="max-lg:block">
                        <td colSpan={5} className="p-4 max-lg:block">
                          <DeleteCourse
                            startOpen
                            course={{ id: c.id, slug: c.slug, title: pt?.title ?? c.slug }}
                            onCancel={() => setDeleting(null)}
                            onDone={() => setDeleting(null)}
                          />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
