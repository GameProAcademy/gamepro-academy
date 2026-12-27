import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  CheckCircle2,
  ChevronDown,
  FileText,
  ListChecks,
  PlayCircle,
  BookOpen,
  Lock,
} from 'lucide-react';
import { pick, type CourseTree, type LessonNode, type ModuleRelease } from '../../lib/catalog';
import type { Locale } from '@gamepro/shared';
import { cx } from '../ui';
import { Meter } from './LibraryParts';

function lessonKind(l: LessonNode, lang: string): 'video' | 'pdf' | 'text' {
  const tr = pick(l.lesson_translations, lang);
  if (tr?.video_id) return 'video';
  if (tr?.pdf_path) return 'pdf';
  return 'text';
}

const KIND_ICON = { video: PlayCircle, pdf: FileText, text: BookOpen } as const;

function fmtDuration(sec: number | null): string | null {
  if (!sec) return null;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Course curriculum as an accordion of modules (Premier syllabus / Momentum sidebar).
 * States: completed (check), current (lime), next up, quiz marker, locked (signed-out visitors).
 */
export function Curriculum({
  course,
  completed,
  currentId,
  nextId,
  quizLessons,
  linkable,
  variant = 'page',
  onNavigate,
  release,
  titles,
}: {
  release?: Map<string, ModuleRelease>;
  titles?: Map<string, { locale: Locale; title: string }[]>;
  course: CourseTree;
  completed: Set<string>;
  currentId?: string | null;
  nextId?: string | null;
  quizLessons?: Set<string>;
  linkable: boolean;
  variant?: 'page' | 'sidebar';
  onNavigate?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const focusId = currentId ?? nextId ?? null;
  const [now] = useState(() => Date.now());
  const focusModule = useMemo(
    () => course.modules.find((m) => m.lessons.some((l) => l.id === focusId))?.id,
    [course.modules, focusId],
  );
  const [open, setOpen] = useState<Set<string>>(
    () => new Set([focusModule ?? course.modules[0]?.id ?? ''].filter(Boolean)),
  );
  // Follow the current lesson when it moves to another module (state adjusted during render).
  const [prevFocus, setPrevFocus] = useState(focusModule);
  if (focusModule !== prevFocus) {
    setPrevFocus(focusModule);
    if (focusModule && !open.has(focusModule)) setOpen(new Set(open).add(focusModule));
  }
  const starts = useMemo(
    () =>
      course.modules.map((_, i) =>
        course.modules.slice(0, i).reduce((acc, m) => acc + m.lessons.length, 0),
      ),
    [course.modules],
  );

  // Sidebar/drawer: bring the current lesson into view when it changes (DOM only, no state).
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (variant !== 'sidebar' || !currentId) return;
    const el = root.current?.querySelector<HTMLElement>(`[data-lesson="${currentId}"]`);
    const box = el?.closest<HTMLElement>('[data-scroll-box]');
    if (!el || !box) return;
    // Scroll only the sidebar box (scrollIntoView would also move the page).
    const a = el.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    box.scrollTop += a.top - b.top - box.clientHeight / 2 + a.height / 2;
  }, [variant, currentId]);

  const allOpen = open.size === course.modules.length;

  return (
    <div data-curriculum={variant} ref={root}>
      {variant === 'page' && course.modules.length > 1 ? (
        <div className="mb-3 flex justify-end">
          <button
            type="button"
            className="text-xs text-lime-brand hover:underline"
            onClick={() => setOpen(allOpen ? new Set() : new Set(course.modules.map((m) => m.id)))}
          >
            {allOpen ? t('lms.collapse_all') : t('lms.expand_all')}
          </button>
        </div>
      ) : null}
      <ol className={'space-y-3'}>
        {course.modules.map((m, mi) => {
          const isOpen = open.has(m.id);
          const done = m.lessons.filter((l) => completed.has(l.id)).length;
          const pct = m.lessons.length ? Math.round((100 * done) / m.lessons.length) : 0;
          const title = pick(m.module_translations, i18n.language)?.title ?? '—';
          const rel = release?.get(m.id);
          const locked = Boolean(rel && !rel.released);
          const daysLeft = rel
            ? Math.max(0, Math.ceil((new Date(rel.unlock_at).getTime() - now) / 86_400_000))
            : 0;
          const panelId = `mod-${variant}-${m.id}`;
          const start = starts[mi] ?? 0;
          return (
            <li
              key={m.id}
              data-module={m.id}
              className={cx(
                variant === 'page'
                  ? 'overflow-hidden rounded-xl border border-line bg-graphite/70'
                  : 'rounded-lg',
              )}
            >
              <h3>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() =>
                    setOpen((o) => {
                      const n = new Set(o);
                      if (n.has(m.id)) n.delete(m.id);
                      else n.add(m.id);
                      return n;
                    })
                  }
                  className={cx(
                    'flex w-full items-center gap-3 text-left transition-colors',
                    variant === 'page'
                      ? 'min-h-16 px-4 py-3 hover:bg-white/[0.03] sm:px-5'
                      : 'min-h-14 rounded-lg px-2.5 py-3 hover:bg-white/[0.04]',
                  )}
                >
                  <span
                    className={cx(
                      'flex shrink-0 items-center justify-center rounded-md border font-mono tabular-nums',
                      variant === 'page' ? 'h-9 w-9 text-xs' : 'h-7 w-7 text-[11px]',
                      done === m.lessons.length && m.lessons.length > 0
                        ? 'border-lime-brand bg-lime-brand text-ink'
                        : 'border-line text-muted-fg',
                    )}
                    aria-hidden="true"
                  >
                    {done === m.lessons.length && m.lessons.length > 0 ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : (
                      String(mi + 1).padStart(2, '0')
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-mono text-[10px] uppercase tracking-[0.14em] text-muted-fg">
                      {t('lms.module_n', { n: mi + 1 })} ·{' '}
                      {linkable
                        ? t('lms.module_progress', { done, total: m.lessons.length })
                        : t('lessons_count', { count: m.lessons.length })}
                    </span>
                    {locked ? (
                      <span
                        className="mt-1 inline-flex items-center gap-1 rounded border border-side-t/40 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-side-t"
                        data-module-locked
                      >
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        {daysLeft > 0
                          ? t('lms.locked_in_days', { count: daysLeft })
                          : t('lms.locked_today')}
                      </span>
                    ) : null}
                    <span
                      className={cx(
                        'block font-semibold leading-snug',
                        variant === 'page' ? 'mt-0.5' : 'mt-1.5',
                        variant === 'page' ? 'text-base' : 'text-sm',
                      )}
                    >
                      {title}
                    </span>
                    {linkable && variant === 'page' ? (
                      <Meter
                        percent={pct}
                        label={t('progress_label', { percent: pct })}
                        className="mt-2 max-w-48"
                      />
                    ) : null}
                  </span>
                  <ChevronDown
                    className={cx(
                      'h-4 w-4 shrink-0 text-muted-fg transition-transform duration-200',
                      isOpen && 'rotate-180',
                    )}
                    aria-hidden="true"
                  />
                </button>
              </h3>
              <div id={panelId} className="lms-collapse" data-open={isOpen}>
                <div inert={!isOpen}>
                  <ul
                    className={cx(
                      variant === 'page'
                        ? 'border-t border-line/60 py-1'
                        : 'space-y-1 pt-1 pb-2 pl-2',
                    )}
                  >
                    {m.lessons.map((l, li) => {
                      const n = start + li + 1;
                      const lt =
                        pick(l.lesson_translations, i18n.language) ??
                        pick(titles?.get(l.id) ?? [], i18n.language);
                      const isDone = completed.has(l.id);
                      const isCurrent = l.id === currentId;
                      const isNext = !currentId && l.id === nextId;
                      const hasQuiz = quizLessons?.has(l.id);
                      const Icon = KIND_ICON[lessonKind(l, i18n.language)];
                      const dur = fmtDuration(l.duration_seconds);
                      const body = (
                        <>
                          <span
                            className={cx(
                              'w-6 shrink-0 font-mono text-[11px] tabular-nums',
                              isCurrent ? 'text-lime-brand' : 'text-muted-fg',
                            )}
                          >
                            {String(n).padStart(2, '0')}
                          </span>
                          <Icon
                            className={cx(
                              'h-4 w-4 shrink-0',
                              isCurrent ? 'text-lime-brand' : 'text-white/45',
                            )}
                            aria-hidden="true"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="line-clamp-2 leading-snug">{lt?.title ?? '—'}</span>
                            {isCurrent || isNext ? (
                              <span className="mt-1.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-lime-brand">
                                {isCurrent ? t('lms.lesson_current') : t('lms.next_lesson_label')}
                              </span>
                            ) : null}
                          </span>
                          {hasQuiz ? (
                            <span
                              className="inline-flex shrink-0 items-center gap-1 rounded border border-context/40 px-1.5 py-0.5 font-mono text-[10px] uppercase text-context"
                              title={t('lms.lesson_quiz')}
                            >
                              <ListChecks className="h-3 w-3" aria-hidden="true" />
                              <span className={variant === 'sidebar' ? 'sr-only' : ''}>
                                {t('lms.lesson_quiz')}
                              </span>
                            </span>
                          ) : null}
                          {dur ? (
                            <span className="shrink-0 font-mono text-[11px] text-muted-fg">
                              {dur}
                            </span>
                          ) : null}
                          {!linkable || locked ? (
                            <Lock
                              className="h-3.5 w-3.5 shrink-0 text-muted-fg"
                              aria-hidden="true"
                            />
                          ) : isDone ? (
                            <CheckCircle2
                              className="h-4 w-4 shrink-0 text-lime-brand"
                              aria-label={t('lms.lesson_done')}
                            />
                          ) : (
                            <span
                              className="h-4 w-4 shrink-0 rounded-full border border-white/20"
                              aria-hidden="true"
                            />
                          )}
                        </>
                      );
                      const cls = cx(
                        'relative flex items-center gap-2.5 text-sm transition-colors',
                        variant === 'page'
                          ? 'min-h-12 px-4 py-2 sm:px-5'
                          : 'min-h-12 rounded-md px-2.5 py-2.5',
                        isCurrent
                          ? 'bg-lime-brand/10 text-white before:absolute before:inset-y-1 before:left-0 before:w-0.5 before:rounded before:bg-lime-brand'
                          : isNext
                            ? 'text-white'
                            : 'text-white/80',
                      );
                      return (
                        <li key={l.id} data-lesson={l.id} data-done={isDone || undefined}>
                          {linkable ? (
                            <Link
                              to={`/learn/${course.slug}/${l.id}`}
                              onClick={onNavigate}
                              aria-current={isCurrent ? 'page' : undefined}
                              className={cx(cls, !isCurrent && 'hover:bg-white/[0.04]')}
                            >
                              {body}
                            </Link>
                          ) : (
                            <div className={cls}>{body}</div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
