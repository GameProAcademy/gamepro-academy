import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Download, FileArchive, FileImage, FileText, File as FileIcon } from 'lucide-react';
import {
  downloadAttachment,
  fetchAttachments,
  fileExt,
  formatBytes,
  type LessonAttachment,
} from '../../lib/library';
import { cx } from '../ui';

function iconFor(mime: string) {
  if (mime === 'application/pdf') return FileText;
  if (mime === 'application/zip') return FileArchive;
  if (mime.startsWith('image/')) return FileImage;
  return FileIcon;
}

/**
 * Lesson downloads (Kajabi "Post Downloads"). The list and every link come from the API, which
 * checks enrolment; links are signed for 120 s and requested only when the student clicks.
 * Renders nothing when the lesson has no downloads.
 */
export function LessonDownloads({ lessonId, locale }: { lessonId: string; locale: string }) {
  const { t, i18n } = useTranslation();
  const list = useQuery({
    queryKey: ['attachments', lessonId, locale],
    queryFn: () => fetchAttachments(lessonId, locale),
    staleTime: 60_000,
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  if (!list.data || list.data.length === 0) return null;

  async function get(a: LessonAttachment) {
    setBusy(a.id);
    setFailed(null);
    try {
      await downloadAttachment(a.id);
    } catch {
      setFailed(a.id);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section
      aria-label={t('lms.downloads_title')}
      data-downloads
      className="rounded-xl border border-line bg-graphite/60 p-4 sm:p-5"
    >
      <h2 className="hud-label mb-3 text-lime-brand">{t('lms.downloads_title')}</h2>
      <ul className="divide-y divide-line/60">
        {list.data.map((a) => {
          const Icon = iconFor(a.mime_type);
          return (
            <li key={a.id} className="flex items-center gap-3 py-2.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-ink">
                <Icon className="h-5 w-5 text-lime-brand" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{a.file_name}</span>
                <span className="font-mono text-[11px] uppercase text-muted-fg">
                  {fileExt(a.file_name, a.mime_type)} · {formatBytes(a.size_bytes, i18n.language)}
                </span>
                {failed === a.id ? (
                  <span role="alert" className="block text-xs text-danger">
                    {t('lms.download_error')}
                  </span>
                ) : null}
              </span>
              <button
                type="button"
                onClick={() => void get(a)}
                disabled={busy === a.id}
                aria-label={`${t('lms.download_file')}: ${a.file_name}`}
                className={cx(
                  'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-md border border-line px-3 text-sm transition-colors hover:border-lime-brand hover:text-lime-brand disabled:opacity-60',
                )}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {busy === a.id ? t('lms.downloading') : t('lms.download_file')}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
