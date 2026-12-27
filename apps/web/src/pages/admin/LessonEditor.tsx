import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { X } from 'lucide-react';
import {
  embedUrl,
  lessonContent,
  LOCALES,
  VIDEO_PROVIDERS,
  type Locale,
  type VideoProvider,
} from '@gamepro/shared';
import { Button } from '../../components/ui';
import { api } from '../../lib/api';
import { uploadFile, UPLOAD_ERRORS } from '../../lib/uploads';
import { errorText, input, Labeled, textarea } from './AdminCourseEditor';
import { LocaleTabs, TR_STATUS_OPTIONS } from './LocaleTabs';
import { QuizEditor } from './QuizEditor';
import { AttachmentsEditor } from './AttachmentsEditor';

export interface LessonTr {
  locale: Locale;
  status: string;
  title: string;
  description: string | null;
  body_md: string | null;
  transcript: string | null;
  video_provider: VideoProvider | null;
  video_id: string | null;
  pdf_path: string | null;
  content?: unknown;
}

export interface AdminLesson {
  id: string;
  position: number;
  status: string;
  required: boolean;
  duration_seconds: number | null;
  allow_pdf_download: boolean;
  lesson_translations: LessonTr[];
}

interface Draft {
  status: string;
  title: string;
  description: string;
  body_md: string;
  transcript: string;
  video_provider: VideoProvider;
  video_url: string;
  pdf_path: string | null;
  content_json: string;
}

const PROVIDER_LABEL: Record<VideoProvider, string> = {
  dailymotion: 'Dailymotion (padrão)',
  youtube: 'YouTube',
  vimeo: 'Vimeo',
  bunny: 'Bunny Stream',
};

function toDraft(t: LessonTr | undefined): Draft {
  return {
    status: t?.status ?? 'draft',
    title: t?.title ?? '',
    description: t?.description ?? '',
    body_md: t?.body_md ?? '',
    transcript: t?.transcript ?? '',
    video_provider: t?.video_provider ?? 'dailymotion',
    video_url:
      t?.video_provider && t.video_id
        ? embedUrl({ provider: t.video_provider, videoId: t.video_id })
        : '',
    pdf_path: t?.pdf_path ?? null,
    content_json: t?.content ? JSON.stringify(t.content, null, 2) : '',
  };
}

/** Parses and validates the rich content JSON of one language; throws a readable message. */
function parseContent(raw: string, locale: string): unknown {
  if (!raw.trim()) return null;
  let doc: unknown;
  try {
    doc = JSON.parse(raw);
  } catch {
    throw new Error(`Conteúdo rico (${locale}): JSON inválido.`);
  }
  const r = lessonContent.safeParse(doc);
  if (!r.success) {
    const first = r.error.issues[0];
    throw new Error(
      `Conteúdo rico (${locale}): ${first?.path.join('.') ?? ''} ${first?.message ?? 'inválido'}`,
    );
  }
  return r.data;
}

function MediaUploader() {
  const [busy, setBusy] = useState(false);
  const [keys, setKeys] = useState<string[]>([]);
  const [err, setErr] = useState('');
  return (
    <div className="rounded-lg border border-line/70 p-3">
      <p className="text-xs text-muted-fg">
        Mídia do conteúdo rico (imagem, áudio MP3, vídeo MP4): envie e copie a chave para o bloco.
      </p>
      <input
        type="file"
        accept="image/webp,image/png,image/jpeg,audio/mpeg,video/mp4,text/vtt"
        className="mt-2 block text-xs"
        disabled={busy}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setBusy(true);
          setErr('');
          try {
            const key = await uploadFile('media', f);
            setKeys((k) => [key, ...k]);
          } catch (x) {
            setErr(UPLOAD_ERRORS[(x as Error).message] ?? 'Falha no envio.');
          } finally {
            setBusy(false);
            e.target.value = '';
          }
        }}
      />
      {err && <p className="mt-1 text-xs text-danger">{err}</p>}
      {keys.map((k) => (
        <code key={k} className="mt-1 block select-all break-all text-[11px] text-lime-brand">
          {k}
        </code>
      ))}
    </div>
  );
}

export function LessonEditor({
  moduleId,
  lesson,
  onClose,
  onSaved,
}: {
  moduleId: string;
  lesson?: AdminLesson;
  onClose: () => void;
  onSaved: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [locale, setLocale] = useState<Locale>('pt-BR');
  const [meta, setMeta] = useState({
    status: lesson?.status ?? 'draft',
    required: lesson?.required ?? true,
    duration_min: lesson?.duration_seconds ? Math.round(lesson.duration_seconds / 60) : '',
    allow_pdf_download: lesson?.allow_pdf_download ?? false,
  });
  const [drafts, setDrafts] = useState<Record<Locale, Draft>>(
    () =>
      Object.fromEntries(
        LOCALES.map((l) => [l, toDraft(lesson?.lesson_translations.find((t) => t.locale === l))]),
      ) as Record<Locale, Draft>,
  );

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const save = useMutation({
    mutationFn: () => {
      const translations = Object.fromEntries(
        LOCALES.flatMap((l) => {
          const d = drafts[l];
          if (!d.title.trim()) return [];
          return [
            [
              l,
              {
                status: d.status,
                title: d.title,
                description: d.description || null,
                body_md: d.body_md || null,
                transcript: d.transcript || null,
                video_provider: d.video_url ? d.video_provider : null,
                video_url: d.video_url || null,
                pdf_path: d.pdf_path,
                content: parseContent(d.content_json, l),
              },
            ],
          ];
        }),
      );
      const body = JSON.stringify({
        status: meta.status,
        required: meta.required,
        allow_pdf_download: meta.allow_pdf_download,
        duration_seconds: meta.duration_min === '' ? null : Number(meta.duration_min) * 60,
        translations,
      });
      return lesson
        ? api(`/v1/admin/lessons/${lesson.id}`, { method: 'PATCH', body })
        : api(`/v1/admin/modules/${moduleId}/lessons`, { method: 'POST', body });
    },
    onSuccess: onSaved,
  });

  const [pdfMsg, setPdfMsg] = useState('');
  const d = drafts[locale];
  const set = (patch: Partial<Draft>) =>
    setDrafts((s) => ({ ...s, [locale]: { ...s[locale], ...patch } }));

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="lesson-editor-title"
      className="m-auto w-[min(100%-1rem,56rem)] rounded-2xl border border-line bg-graphite p-0 text-white backdrop:bg-black/70"
    >
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <h2
          id="lesson-editor-title"
          className="font-display text-lg font-bold uppercase tracking-tight"
        >
          {lesson ? 'Editar aula' : 'Nova aula'}
        </h2>
        <Button variant="ghost" aria-label="Fechar" onClick={() => dialog.current?.close()}>
          <X className="h-5 w-5" />
        </Button>
      </div>
      <div className="max-h-[75dvh] space-y-5 overflow-y-auto p-4 sm:p-5">
        <div className="grid gap-4 sm:grid-cols-4">
          <Labeled label="Situação da aula">
            <select
              className={input}
              value={meta.status}
              onChange={(e) => setMeta({ ...meta, status: e.target.value })}
            >
              <option value="draft">Rascunho</option>
              <option value="published">Publicada</option>
            </select>
          </Labeled>
          <Labeled label="Duração (min)">
            <input
              className={input}
              type="number"
              min={0}
              max={1440}
              value={meta.duration_min}
              onChange={(e) =>
                setMeta({
                  ...meta,
                  duration_min: e.target.value === '' ? '' : Number(e.target.value),
                })
              }
            />
          </Labeled>
          <label className="flex min-h-11 items-center gap-2 self-end text-sm">
            <input
              type="checkbox"
              checked={meta.required}
              onChange={(e) => setMeta({ ...meta, required: e.target.checked })}
            />{' '}
            Obrigatória
          </label>
          <label className="flex min-h-11 items-center gap-2 self-end text-sm">
            <input
              type="checkbox"
              checked={meta.allow_pdf_download}
              onChange={(e) => setMeta({ ...meta, allow_pdf_download: e.target.checked })}
            />{' '}
            Permitir baixar PDF
          </label>
        </div>

        <LocaleTabs
          value={locale}
          onChange={setLocale}
          statusOf={(l) => (drafts[l].title.trim() ? drafts[l].status : undefined)}
        />
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
            <Labeled label="Título">
              <input
                className={input}
                maxLength={200}
                value={d.title}
                onChange={(e) => set({ title: e.target.value })}
              />
            </Labeled>
            <Labeled label="Status da tradução">
              <select
                className={input}
                value={d.status}
                onChange={(e) => set({ status: e.target.value })}
              >
                {TR_STATUS_OPTIONS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </Labeled>
          </div>
          <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
            <Labeled label="Plataforma do vídeo">
              <select
                className={input}
                value={d.video_provider}
                onChange={(e) => set({ video_provider: e.target.value as VideoProvider })}
              >
                {VIDEO_PROVIDERS.map((p) => (
                  <option key={p} value={p}>
                    {PROVIDER_LABEL[p]}
                  </option>
                ))}
              </select>
            </Labeled>
            <Labeled label="Link do vídeo (não cole código de incorporação)">
              <input
                className={input}
                inputMode="url"
                placeholder="https://www.dailymotion.com/video/…"
                value={d.video_url}
                onChange={(e) => set({ video_url: e.target.value })}
              />
            </Labeled>
          </div>
          <div className="rounded-lg border border-line p-3 text-sm">
            <p className="mb-2 text-white/70">PDF desta aula neste idioma (até 50 MB)</p>
            {d.pdf_path ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-lime-brand">PDF anexado</span>
                <Button variant="ghost" onClick={() => set({ pdf_path: null })}>
                  Remover da aula
                </Button>
              </div>
            ) : (
              <input
                type="file"
                accept="application/pdf"
                className="block max-w-full"
                aria-label="Enviar PDF"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setPdfMsg('Enviando…');
                  try {
                    const key = await uploadFile('pdf', file);
                    set({ pdf_path: key });
                    setPdfMsg('PDF enviado. Salve a aula para vinculá-lo.');
                  } catch (err) {
                    const code = (err as { code?: string }).code ?? '';
                    setPdfMsg(UPLOAD_ERRORS[code] ?? 'Falha no envio do PDF.');
                  }
                }}
              />
            )}
            {pdfMsg && (
              <p role="status" className="mt-1 text-xs text-muted-fg">
                {pdfMsg}
              </p>
            )}
          </div>
          <Labeled label="Descrição">
            <textarea
              className={textarea}
              value={d.description}
              onChange={(e) => set({ description: e.target.value })}
            />
          </Labeled>
          <Labeled label="Texto complementar (texto simples; HTML não é interpretado)">
            <textarea
              className={`${textarea} min-h-36`}
              value={d.body_md}
              onChange={(e) => set({ body_md: e.target.value })}
            />
          </Labeled>
          <Labeled label="Conteúdo rico (blocos em JSON: textos, imagens, áudio, vídeo, exercícios interativos)">
            <textarea
              className={`${textarea} min-h-40 font-mono text-xs`}
              spellCheck={false}
              value={d.content_json}
              onChange={(e) => set({ content_json: e.target.value })}
            />
          </Labeled>
          <MediaUploader />
          <Labeled label="Transcrição">
            <textarea
              className={textarea}
              value={d.transcript}
              onChange={(e) => set({ transcript: e.target.value })}
            />
          </Labeled>
          <p className="text-xs text-muted-fg">
            Idiomas sem título não são salvos. Para publicar a aula, o português (Brasil) precisa
            estar com status “Publicado”.
          </p>
          {lesson ? (
            <>
              <AttachmentsEditor lessonId={lesson.id} />
              <QuizEditor lessonId={lesson.id} locale={locale} />
            </>
          ) : (
            <p className="text-xs text-muted-fg">
              Salve a aula para adicionar materiais para download e um quiz.
            </p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line px-5 py-4">
        {save.isError && (
          <p role="alert" className="mr-auto text-sm text-danger">
            {errorText(save.error)}
          </p>
        )}
        <Button variant="outline" onClick={() => dialog.current?.close()}>
          Cancelar
        </Button>
        <Button onClick={() => save.mutate()} disabled={save.isPending}>
          Salvar aula
        </Button>
      </div>
    </dialog>
  );
}
