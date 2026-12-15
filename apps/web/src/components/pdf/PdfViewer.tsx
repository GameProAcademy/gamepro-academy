import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, Download, Maximize, ZoomIn, ZoomOut } from 'lucide-react';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Button } from '../ui';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export function PdfViewer({
  url,
  allowDownload,
  initialPage = 1,
  onPageChange,
}: {
  url: string;
  allowDownload: boolean;
  initialPage?: number;
  onPageChange?: (page: number) => void;
}) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<pdfjs.PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(initialPage);
  const [zoom, setZoom] = useState(1);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const task = pdfjs.getDocument({ url });
    task.promise.then(
      (d) => !cancelled && setDoc(d),
      () => !cancelled && setFailed(true),
    );
    return () => {
      cancelled = true;
      void task.destroy();
    };
  }, [url]);

  const render = useCallback(async () => {
    if (!doc || !canvas.current || !box.current) return;
    const p = await doc.getPage(Math.min(Math.max(page, 1), doc.numPages));
    const base = p.getViewport({ scale: 1 });
    const scale = (box.current.clientWidth / base.width) * zoom;
    const ratio = window.devicePixelRatio || 1;
    const vp = p.getViewport({ scale: scale * ratio });
    const c = canvas.current;
    c.width = vp.width;
    c.height = vp.height;
    c.style.width = `${vp.width / ratio}px`;
    await p.render({ canvas: c, viewport: vp }).promise;
  }, [doc, page, zoom]);

  useEffect(() => {
    void render();
  }, [render]);

  const go = (n: number) => {
    if (!doc) return;
    const next = Math.min(Math.max(n, 1), doc.numPages);
    setPage(next);
    onPageChange?.(next);
  };

  if (failed) return <p className="text-red-300">{t('error_generic')}</p>;

  return (
    <div className="rounded-xl border border-white/10 bg-graphite">
      <div className="flex flex-wrap items-center gap-1 border-b border-white/10 p-2 text-sm">
        <Button
          variant="ghost"
          aria-label={t('prev_page')}
          disabled={page <= 1}
          onClick={() => go(page - 1)}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span aria-live="polite">{t('page_of', { page, total: doc?.numPages ?? '…' })}</span>
        <Button
          variant="ghost"
          aria-label={t('next_page')}
          disabled={!doc || page >= doc.numPages}
          onClick={() => go(page + 1)}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
        <span className="mx-1 h-5 w-px bg-white/10" />
        <Button
          variant="ghost"
          aria-label={t('zoom_out')}
          onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
        >
          <ZoomOut className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          aria-label={t('zoom_in')}
          onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
        >
          <ZoomIn className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          aria-label={t('fullscreen')}
          onClick={() => void box.current?.requestFullscreen?.()}
        >
          <Maximize className="h-4 w-4" />
        </Button>
        {allowDownload && (
          <a
            href={url}
            download
            className="ml-auto flex min-h-11 items-center gap-1 rounded-lg px-3 hover:bg-white/5"
          >
            <Download className="h-4 w-4" /> {t('download')}
          </a>
        )}
      </div>
      <div ref={box} className="max-h-[80dvh] overflow-auto bg-black/40 p-2">
        <canvas ref={canvas} className="mx-auto block" aria-label="PDF" />
      </div>
    </div>
  );
}
