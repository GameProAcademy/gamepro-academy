/**
 * Renderer of page-builder documents (shared by the public page and the editor's live preview).
 * Security: blocks are plain data validated by the shared zod schema on save AND on render;
 * text is rendered as text (React escapes it), links only pass `safeHref`, videos only pass the
 * provider parsers. There is no raw HTML block.
 */
import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { parseVideoUrl, type PageBlock } from '@gamepro/shared';
import { LibraryCourseCard } from '../lms/LibraryParts';
import { VideoPlayer } from '../player/VideoPlayer';
import { MapScene } from '../vgl/MapScene';
import { HudLabel, TacticalBackdrop } from '../vgl/TacticalBackdrop';
import { cx } from '../ui';
import { fetchCatalog } from '../../lib/catalog';

function Paragraphs({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p, i) => (
          <p key={i} className="whitespace-pre-line leading-relaxed text-white/85">
            {p}
          </p>
        ))}
    </>
  );
}

function CtaLink({ href, children }: { href: string; children: string }) {
  const cls =
    'inline-flex min-h-10 items-center justify-center rounded-md bg-lime-brand px-5 text-sm font-medium text-ink shadow hover:bg-lime-brand/90';
  return href.startsWith('/') ? (
    <Link to={href} className={cls}>
      {children}
    </Link>
  ) : (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
      {children}
    </a>
  );
}

function CoursesBlock({
  block,
  lang,
}: {
  block: Extract<PageBlock, { type: 'courses' }>;
  lang: string;
}) {
  const catalog = useQuery({ queryKey: ['catalog'], queryFn: fetchCatalog });
  const all = catalog.data ?? [];
  const list =
    block.mode === 'selected'
      ? block.slugs.map((s) => all.find((c) => c.slug === s)).filter((c) => c !== undefined)
      : block.mode === 'featured'
        ? all.filter((c) => c.featured)
        : [...all].reverse();
  return (
    <section>
      {block.heading ? (
        <h2 className="mb-4 font-display text-xl font-bold uppercase tracking-tight">
          {block.heading}
        </h2>
      ) : null}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4" lang={lang}>
        {list.slice(0, block.mode === 'selected' ? 12 : block.limit).map((c) => (
          <LibraryCourseCard key={c.id} course={c} />
        ))}
      </div>
    </section>
  );
}

export function PageBlocks({ blocks, lang }: { blocks: PageBlock[]; lang: string }) {
  return (
    <div className="space-y-10" data-page-blocks>
      {blocks.map((b) => (
        <Fragment key={b.id}>
          {b.type === 'hero' && (
            <section className="relative overflow-hidden rounded-2xl border border-line/70 px-6 py-14 sm:px-10">
              {b.map ? <MapScene map={b.map} strength={0.55} /> : <TacticalBackdrop />}
              <div className="relative max-w-2xl">
                {b.eyebrow ? <HudLabel>{b.eyebrow}</HudLabel> : null}
                <h1 className="mt-3 font-display text-3xl font-bold uppercase leading-tight tracking-tight sm:text-5xl">
                  {b.title}
                </h1>
                {b.subtitle ? <p className="mt-4 text-lg text-muted-fg">{b.subtitle}</p> : null}
                {b.cta_label && b.cta_href ? (
                  <div className="mt-6">
                    <CtaLink href={b.cta_href}>{b.cta_label}</CtaLink>
                  </div>
                ) : null}
              </div>
            </section>
          )}
          {b.type === 'text' && (
            <section className="mx-auto max-w-3xl space-y-4">
              {b.heading ? (
                <h2 className="font-display text-xl font-bold uppercase tracking-tight">
                  {b.heading}
                </h2>
              ) : null}
              <Paragraphs text={b.body} />
            </section>
          )}
          {b.type === 'courses' && <CoursesBlock block={b} lang={lang} />}
          {b.type === 'callout' && (
            <section
              className={cx(
                'rounded-xl border p-5',
                b.tone === 'lime' && 'border-lime-brand/40 bg-lime-brand/10',
                b.tone === 'context' && 'border-context/40 bg-context/10',
                b.tone === 'warning' && 'border-warning/40 bg-warning/10',
              )}
            >
              <p className="font-display text-lg font-bold uppercase tracking-tight">{b.title}</p>
              {b.body ? <p className="mt-1 text-sm text-white/85">{b.body}</p> : null}
            </section>
          )}
          {b.type === 'video' &&
            (() => {
              const v = parseVideoUrl(b.provider, b.url);
              return v ? (
                <section className="mx-auto max-w-4xl">
                  <VideoPlayer
                    provider={v.provider}
                    videoId={v.videoId}
                    title={b.caption ?? ''}
                    lang={lang}
                  />
                  {b.caption ? <p className="mt-2 text-sm text-muted-fg">{b.caption}</p> : null}
                </section>
              ) : null;
            })()}
          {b.type === 'stats' && (
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {b.items.map((it, i) => (
                <div key={i} className="surface-panel rounded-xl border border-line p-5">
                  <p className="font-display text-3xl font-bold text-lime-brand">{it.value}</p>
                  <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-fg">
                    {it.label}
                  </p>
                </div>
              ))}
            </section>
          )}
        </Fragment>
      ))}
    </div>
  );
}
