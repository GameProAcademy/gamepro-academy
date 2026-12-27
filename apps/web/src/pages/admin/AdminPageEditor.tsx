import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Copy, ExternalLink, Plus, Trash2 } from 'lucide-react';
import {
  HOME_PAGE_SLUG,
  pageDocument,
  VIDEO_PROVIDERS,
  type Locale,
  type PageBlock,
  type PageDocument,
} from '@gamepro/shared';
import { Badge, Button, Card, Spinner, cx } from '../../components/ui';
import { HudLabel } from '../../components/vgl/TacticalBackdrop';
import { PageBlocks } from '../../components/blocks/PageBlocks';
import { MAPS } from '../../lib/cs2/assets';
import { api } from '../../lib/api';
import { useAdminTracks } from './AdminTracks';
import { errorText, input, Labeled, textarea } from './AdminCourseEditor';
import { LocaleTabs } from './LocaleTabs';

interface PageDetail {
  id: string;
  slug: string;
  status: string;
  page_translations: {
    locale: Locale;
    status: string;
    title: string;
    published_version_id: string | null;
  }[];
  latest: Partial<Record<Locale, { id: string; document: PageDocument; created_at: string }>>;
}

const BLOCK_LABEL: Record<PageBlock['type'], string> = {
  hero: 'Destaque (hero)',
  text: 'Texto',
  courses: 'Lista de cursos',
  track: 'Trilha de Aprendizado',
  all_tracks: 'Todas as trilhas',
  callout: 'Aviso',
  video: 'Vídeo',
  stats: 'Números',
};

let seq = 0;
const newId = () => `b${Date.now().toString(36)}${(seq++).toString(36)}`;

function blank(type: PageBlock['type']): PageBlock {
  const id = newId();
  switch (type) {
    case 'hero':
      return { id, type, title: 'Novo destaque', eyebrow: 'GamePro Academy', map: 'de_mirage' };
    case 'text':
      return { id, type, body: 'Escreva aqui.' };
    case 'courses':
      return { id, type, mode: 'featured', slugs: [], limit: 4 };
    case 'track':
      return { id, type, track: '' };
    case 'all_tracks':
      return { id, type };
    case 'callout':
      return { id, type, tone: 'lime', title: 'Aviso importante' };
    case 'video':
      return { id, type, provider: 'dailymotion', url: '' };
    case 'stats':
      return { id, type, items: [{ value: '100+', label: 'Aulas' }] };
  }
}

export function AdminPageEditor() {
  const { id = '' } = useParams();
  const q = useQuery({
    queryKey: ['admin-page', id],
    queryFn: () => api<PageDetail>(`/v1/admin/pages/${id}`),
  });
  if (q.isLoading) return <Spinner label="Carregando…" />;
  if (q.isError || !q.data) return <p className="text-danger">Página não encontrada.</p>;
  return <Editor key={q.data.id} page={q.data} />;
}

function Editor({ page }: { page: PageDetail }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [locale, setLocale] = useState<Locale>('pt-BR');
  const [docs, setDocs] = useState<Partial<Record<Locale, PageDocument>>>(() =>
    Object.fromEntries(Object.entries(page.latest).map(([l, v]) => [l, v?.document])),
  );
  const [titles, setTitles] = useState<Partial<Record<Locale, string>>>(() =>
    Object.fromEntries(page.page_translations.map((t) => [t.locale, t.title])),
  );
  const [selected, setSelected] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const doc: PageDocument = docs[locale] ?? { version: 1, blocks: [] };
  const blocks = doc.blocks;
  const setBlocks = (next: PageBlock[]) =>
    setDocs((d) => ({ ...d, [locale]: { version: 1, blocks: next } }));
  const patch = (bid: string, p: Partial<PageBlock>) =>
    setBlocks(blocks.map((b) => (b.id === bid ? ({ ...b, ...p } as PageBlock) : b)));
  const trOf = (l: Locale) => page.page_translations.find((t) => t.locale === l);

  const save = useMutation({
    mutationFn: (publish: boolean) =>
      api(`/v1/admin/pages/${page.id}`, {
        method: 'PUT',
        body: JSON.stringify({ locale, title: titles[locale] ?? '', document: doc, publish }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-page', page.id] });
      void qc.invalidateQueries({ queryKey: ['admin-pages'] });
    },
  });
  const status = useMutation({
    mutationFn: (s: 'draft' | 'archived') =>
      api(`/v1/admin/pages/${page.id}`, { method: 'PATCH', body: JSON.stringify({ status: s }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-page', page.id] }),
  });
  const remove = useMutation({
    mutationFn: () => api(`/v1/admin/pages/${page.id}`, { method: 'DELETE' }),
    onSuccess: () => navigate('/admin/pages'),
  });

  function run(publish: boolean) {
    const r = pageDocument.safeParse(doc);
    const titleOk = Boolean(titles[locale]?.trim());
    const issues = [
      ...(titleOk ? [] : ['Informe o título da página neste idioma.']),
      ...(r.success
        ? []
        : r.error.issues.map((i) => {
            const n = typeof i.path[1] === 'number' ? `Bloco ${(i.path[1] as number) + 1}: ` : '';
            return `${n}${i.message}`;
          })),
    ];
    setProblems(issues);
    if (issues.length === 0) save.mutate(publish);
  }

  function copyFrom(src: Locale) {
    const d = docs[src];
    if (!d) return;
    setBlocks(d.blocks.map((b) => ({ ...b, id: newId() })));
    if (!titles[locale]) setTitles((t) => ({ ...t, [locale]: titles[src] ?? '' }));
  }

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[j]] = [next[j] as PageBlock, next[i] as PageBlock];
    setBlocks(next);
  };

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <HudLabel>Editor visual</HudLabel>
            <h1 className="mt-1 font-display text-2xl font-bold uppercase tracking-tight">
              {titles['pt-BR'] || page.slug}
            </h1>
            <p className="font-mono text-xs text-muted-fg">
              {page.slug === HOME_PAGE_SLUG ? '/ (página inicial)' : `/p/${page.slug}`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={page.status === 'published' ? 'lime' : 'neutral'}>
              {page.status === 'published'
                ? 'Publicada'
                : page.status === 'archived'
                  ? 'Arquivada'
                  : 'Rascunho'}
            </Badge>
            {page.status === 'published' && (
              <Link
                to={page.slug === HOME_PAGE_SLUG ? '/' : `/p/${page.slug}`}
                target="_blank"
                className="inline-flex items-center gap-1 text-sm text-lime-brand hover:underline"
              >
                Ver página <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            )}
            {page.status === 'published' && (
              <Button variant="outline" onClick={() => status.mutate('draft')}>
                Despublicar
              </Button>
            )}
            <Button
              variant="danger"
              onClick={() => {
                if (window.confirm('Excluir esta página e todas as versões?')) remove.mutate();
              }}
            >
              <Trash2 /> Excluir
            </Button>
          </div>
        </div>
        <div className="mt-5">
          <LocaleTabs value={locale} onChange={setLocale} statusOf={(l) => trOf(l)?.status} />
        </div>
      </Card>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,440px)_minmax(0,1fr)]">
        <Card className="space-y-4">
          <Labeled label={`Título (${locale})`}>
            <input
              className={input}
              maxLength={200}
              value={titles[locale] ?? ''}
              onChange={(e) => setTitles((t) => ({ ...t, [locale]: e.target.value }))}
            />
          </Labeled>
          {locale !== 'pt-BR' && docs['pt-BR'] && blocks.length === 0 && (
            <Button variant="outline" onClick={() => copyFrom('pt-BR')}>
              <Copy /> Copiar blocos do pt-BR para traduzir
            </Button>
          )}
          <ol className="space-y-3" aria-label="Blocos">
            {blocks.map((b, i) => (
              <li
                key={b.id}
                className={cx(
                  'rounded-lg border p-3',
                  selected === b.id ? 'border-lime-brand/50 bg-lime-brand/5' : 'border-line',
                )}
              >
                <div className="flex items-center gap-2 max-sm:gap-0 max-sm:[&>button:not(:first-child)]:px-2.5">
                  <button
                    type="button"
                    className="min-h-10 min-w-0 flex-1 text-left text-sm font-medium break-words"
                    onClick={() => setSelected(selected === b.id ? null : b.id)}
                    aria-expanded={selected === b.id}
                  >
                    <span className="mr-2 font-mono text-xs text-lime-brand">{i + 1}</span>
                    {BLOCK_LABEL[b.type]}
                    {b.type === 'track' ? (
                      <span className="ml-2 font-mono text-xs text-muted-fg max-sm:ml-0 max-sm:block">
                        {b.track || 'escolha a trilha'}
                      </span>
                    ) : null}
                  </button>
                  <Button variant="ghost" aria-label="Subir" onClick={() => move(i, -1)}>
                    <ArrowUp />
                  </Button>
                  <Button variant="ghost" aria-label="Descer" onClick={() => move(i, 1)}>
                    <ArrowDown />
                  </Button>
                  <Button
                    variant="ghost"
                    aria-label="Remover bloco"
                    onClick={() => setBlocks(blocks.filter((x) => x.id !== b.id))}
                  >
                    <Trash2 className="text-danger" />
                  </Button>
                </div>
                {selected === b.id && (
                  <div className="mt-3 space-y-3">
                    <BlockForm block={b} onChange={(p) => patch(b.id, p)} />
                  </div>
                )}
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(BLOCK_LABEL) as PageBlock['type'][]).map((type) => (
              <Button
                key={type}
                variant="outline"
                disabled={blocks.length >= 40}
                onClick={() => {
                  const b = blank(type);
                  setBlocks([...blocks, b]);
                  setSelected(b.id);
                }}
              >
                <Plus /> {BLOCK_LABEL[type]}
              </Button>
            ))}
          </div>
          {problems.length > 0 && (
            <ul
              role="alert"
              className="space-y-1 rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm"
            >
              {problems.map((p, k) => (
                <li key={k}>{p}</li>
              ))}
            </ul>
          )}
          {save.isError && (
            <p role="alert" className="text-sm text-danger">
              {errorText(save.error)}
            </p>
          )}
          {save.isSuccess && problems.length === 0 && (
            <p role="status" className="text-sm text-lime-brand">
              {save.variables ? 'Publicado.' : 'Rascunho salvo.'}
            </p>
          )}
          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            <Button variant="outline" disabled={save.isPending} onClick={() => run(false)}>
              Salvar rascunho
            </Button>
            <Button disabled={save.isPending} onClick={() => run(true)}>
              Publicar {locale}
            </Button>
          </div>
        </Card>

        <div className="min-w-0">
          <p className="hud-label mb-3 text-muted-fg">Prévia ao vivo · {locale}</p>
          <div className="rounded-2xl border border-dashed border-line p-4" data-page-preview>
            {blocks.length ? (
              <PageBlocks blocks={blocks} lang={locale} />
            ) : (
              <p className="py-16 text-center text-sm text-muted-fg">
                Adicione blocos para ver a prévia.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function BlockForm({
  block: b,
  onChange,
}: {
  block: PageBlock;
  onChange: (p: Partial<PageBlock>) => void;
}) {
  const txt = (label: string, key: string, value: string | undefined, area = false, max = 400) => (
    <Labeled label={label}>
      {area ? (
        <textarea
          className={textarea}
          maxLength={max}
          value={value ?? ''}
          onChange={(e) => onChange({ [key]: e.target.value } as Partial<PageBlock>)}
        />
      ) : (
        <input
          className={input}
          maxLength={max}
          value={value ?? ''}
          onChange={(e) => onChange({ [key]: e.target.value || undefined } as Partial<PageBlock>)}
        />
      )}
    </Labeled>
  );
  switch (b.type) {
    case 'hero':
      return (
        <>
          {txt('Rótulo', 'eyebrow', b.eyebrow, false, 80)}
          {txt('Título', 'title', b.title, false, 160)}
          {txt('Subtítulo', 'subtitle', b.subtitle, true, 400)}
          <Labeled label="Arte de fundo (mapa)">
            <select
              className={input}
              value={b.map ?? ''}
              onChange={(e) => onChange({ map: (e.target.value || undefined) as typeof b.map })}
            >
              <option value="">Radar (arte original)</option>
              {MAPS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </Labeled>
          {txt('Texto do botão', 'cta_label', b.cta_label, false, 60)}
          {txt('Link do botão (/caminho ou https://)', 'cta_href', b.cta_href, false, 500)}
        </>
      );
    case 'text':
      return (
        <>
          {txt('Título (opcional)', 'heading', b.heading, false, 160)}
          {txt('Texto (linha em branco separa parágrafos)', 'body', b.body, true, 10000)}
        </>
      );
    case 'courses':
      return (
        <>
          {txt('Título (opcional)', 'heading', b.heading, false, 160)}
          <Labeled label="Quais cursos">
            <select
              className={input}
              value={b.mode}
              onChange={(e) => onChange({ mode: e.target.value as typeof b.mode })}
            >
              <option value="featured">Destaques</option>
              <option value="latest">Mais recentes</option>
              <option value="selected">Escolhidos (por slug)</option>
            </select>
          </Labeled>
          {b.mode === 'selected' ? (
            <Labeled label="Slugs dos cursos, separados por vírgula">
              <input
                className={input}
                value={b.slugs.join(', ')}
                onChange={(e) =>
                  onChange({
                    slugs: e.target.value
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
              />
            </Labeled>
          ) : (
            <Labeled label="Quantidade">
              <input
                type="number"
                min={1}
                max={12}
                className={input}
                value={b.limit}
                onChange={(e) => onChange({ limit: Number(e.target.value) })}
              />
            </Labeled>
          )}
        </>
      );
    case 'track':
      return <TrackBlockForm block={b} onChange={onChange} />;
    case 'all_tracks':
      return (
        <p className="text-sm text-muted-fg">
          Mostra todas as trilhas, uma fileira por trilha, na ordem definida em Cursos › Trilhas.
        </p>
      );
    case 'callout':
      return (
        <>
          <Labeled label="Cor">
            <select
              className={input}
              value={b.tone}
              onChange={(e) => onChange({ tone: e.target.value as typeof b.tone })}
            >
              <option value="lime">Verde (marca)</option>
              <option value="context">Ciano (informação)</option>
              <option value="warning">Laranja (atenção)</option>
            </select>
          </Labeled>
          {txt('Título', 'title', b.title, false, 160)}
          {txt('Texto', 'body', b.body, true, 1000)}
        </>
      );
    case 'video':
      return (
        <>
          <Labeled label="Plataforma">
            <select
              className={input}
              value={b.provider}
              onChange={(e) => onChange({ provider: e.target.value as typeof b.provider })}
            >
              {VIDEO_PROVIDERS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </Labeled>
          {txt('Link do vídeo', 'url', b.url, false, 2048)}
          {txt('Legenda (opcional)', 'caption', b.caption, false, 200)}
        </>
      );
    case 'stats':
      return (
        <>
          {b.items.map((it, i) => (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] gap-2">
              <input
                className={input}
                aria-label={`Número ${i + 1}`}
                maxLength={20}
                value={it.value}
                onChange={(e) =>
                  onChange({
                    items: b.items.map((x, k) => (k === i ? { ...x, value: e.target.value } : x)),
                  })
                }
              />
              <input
                className={input}
                aria-label={`Rótulo ${i + 1}`}
                maxLength={60}
                value={it.label}
                onChange={(e) =>
                  onChange({
                    items: b.items.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)),
                  })
                }
              />
              <Button
                variant="ghost"
                aria-label="Remover número"
                disabled={b.items.length <= 1}
                onClick={() => onChange({ items: b.items.filter((_, k) => k !== i) })}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
          <Button
            variant="outline"
            disabled={b.items.length >= 4}
            onClick={() => onChange({ items: [...b.items, { value: '', label: '' }] })}
          >
            <Plus /> Número
          </Button>
        </>
      );
  }
}

function TrackBlockForm({
  block: b,
  onChange,
}: {
  block: Extract<PageBlock, { type: 'track' }>;
  onChange: (p: Partial<PageBlock>) => void;
}) {
  const tracks = useAdminTracks();
  return (
    <>
      <Labeled label="Trilha">
        <select
          className={input}
          value={b.track}
          onChange={(e) => onChange({ track: e.target.value } as Partial<PageBlock>)}
        >
          <option value="">Escolha uma trilha…</option>
          {(tracks.data ?? []).map((t) => (
            <option key={t.id} value={t.slug}>
              {t.names['pt-BR'] ?? t.slug}
            </option>
          ))}
        </select>
      </Labeled>
      <Labeled label="Título (opcional; vazio = nome da trilha no idioma do aluno)">
        <input
          className={input}
          maxLength={160}
          value={b.heading ?? ''}
          onChange={(e) => onChange({ heading: e.target.value || undefined } as Partial<PageBlock>)}
        />
      </Labeled>
    </>
  );
}
