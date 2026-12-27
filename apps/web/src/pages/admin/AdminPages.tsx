import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { House, Plus } from 'lucide-react';
import { HOME_PAGE_SLUG } from '@gamepro/shared';
import { useAdminTracks } from './AdminTracks';
import { Badge, Button, Card, Field, PageHeader, Spinner } from '../../components/ui';
import { api, ApiError } from '../../lib/api';
import { ROW_MAIN } from './responsive';

interface PageRow {
  id: string;
  slug: string;
  status: string;
  updated_at: string;
  page_translations: { locale: string; status: string; title: string }[];
}

export function AdminPages() {
  const navigate = useNavigate();
  const [slug, setSlug] = useState('');
  const list = useQuery({
    queryKey: ['admin-pages'],
    queryFn: () => api<{ pages: PageRow[] }>('/v1/admin/pages'),
  });
  const create = useMutation({
    mutationFn: () =>
      api<{ id: string }>('/v1/admin/pages', { method: 'POST', body: JSON.stringify({ slug }) }),
    onSuccess: (p) => navigate(`/admin/pages/${p.id}`),
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    create.mutate();
  }
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administração"
        title="Páginas"
        subtitle="Editor visual de páginas por blocos, com prévia ao vivo, rascunho e publicação por idioma."
        map="de_vertigo"
      />
      <HomePageCard pages={list.data?.pages} />
      <Card>
        <h2 className="mb-4 font-display font-bold uppercase tracking-tight">Nova página</h2>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field
            label="Endereço (fica em /p/…)"
            required
            pattern="[a-z0-9-]{1,80}"
            value={slug}
            onChange={(e) => setSlug(e.target.value.toLowerCase())}
            hint="Letras minúsculas, números e hífens."
          />
          <Button type="submit" disabled={create.isPending}>
            <Plus /> Criar
          </Button>
        </form>
        {create.error && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {create.error instanceof ApiError && create.error.code === 'conflict'
              ? 'Já existe uma página com esse endereço.'
              : 'Não foi possível criar a página.'}
          </p>
        )}
      </Card>
      {list.isLoading && <Spinner label="Carregando…" />}
      {list.isError && <p className="text-danger">Não foi possível carregar as páginas.</p>}
      {list.data && (
        <Card className="p-0">
          {list.data.pages.length === 0 ? (
            <p className="p-5 text-sm text-muted-fg">Nenhuma página ainda.</p>
          ) : (
            <ul className="divide-y divide-line/70">
              {list.data.pages.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <div className={ROW_MAIN}>
                    <Link to={`/admin/pages/${p.id}`} className="font-medium hover:text-lime-brand">
                      {p.page_translations.find((t) => t.locale === 'pt-BR')?.title ?? p.slug}
                    </Link>
                    <p className="font-mono text-xs break-words text-muted-fg">
                      {p.slug === HOME_PAGE_SLUG ? '/ (página inicial)' : `/p/${p.slug}`}
                    </p>
                  </div>
                  <Badge tone={p.status === 'published' ? 'lime' : 'neutral'}>
                    {p.status === 'published'
                      ? 'Publicada'
                      : p.status === 'archived'
                        ? 'Arquivada'
                        : 'Rascunho'}
                  </Badge>
                  <span className="flex flex-wrap gap-1">
                    {p.page_translations.map((t) => (
                      <Badge key={t.locale} tone={t.status === 'published' ? 'lime' : 'neutral'}>
                        {t.locale}
                      </Badge>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}

/**
 * The home page below "Continue learning" is the page with the reserved slug "inicio". Creating it
 * pre-fills one block per learning track (current order) as a draft, so the owner only reorders,
 * removes or adds blocks and publishes. Without a published version the home shows every track.
 */
function HomePageCard({ pages }: { pages: PageRow[] | undefined }) {
  const navigate = useNavigate();
  const tracks = useAdminTracks();
  const home = pages?.find((p) => p.slug === HOME_PAGE_SLUG);
  const create = useMutation({
    mutationFn: async () => {
      const { id } = await api<{ id: string }>('/v1/admin/pages', {
        method: 'POST',
        body: JSON.stringify({ slug: HOME_PAGE_SLUG }),
      });
      const blocks = (tracks.data ?? []).map((t, i) => ({
        id: `trilha${i + 1}`,
        type: 'track',
        track: t.slug,
      }));
      await api(`/v1/admin/pages/${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          locale: 'pt-BR',
          title: 'Página inicial',
          document: { version: 1, blocks },
          publish: false,
        }),
      });
      return id;
    },
    onSuccess: (id) => navigate(`/admin/pages/${id}`),
  });
  if (!pages) return null;
  return (
    <Card className="border-lime-brand/30" data-home-page-card>
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-ink">
          <House className="h-5 w-5 text-lime-brand" aria-hidden="true" />
        </span>
        <div className={ROW_MAIN}>
          <p className="font-display font-bold uppercase tracking-tight">Página inicial</p>
          <p className="text-sm text-muted-fg">
            “Continue aprendendo” fica sempre no topo. Daqui para baixo você monta a página com
            blocos (trilhas, listas de cursos, textos, avisos…).
            {home ? '' : ' Enquanto não for publicada, a página inicial mostra todas as trilhas.'}
          </p>
        </div>
        {home ? (
          <Link
            to={`/admin/pages/${home.id}`}
            className="inline-flex min-h-10 items-center rounded-md bg-lime-brand px-4 text-sm font-medium text-ink"
          >
            Editar página inicial
          </Link>
        ) : (
          <Button onClick={() => create.mutate()} disabled={create.isPending || tracks.isLoading}>
            <Plus /> Personalizar página inicial
          </Button>
        )}
      </div>
      {create.isError ? (
        <p role="alert" className="mt-2 text-sm text-danger">
          Não foi possível criar a página inicial.
        </p>
      ) : null}
    </Card>
  );
}
