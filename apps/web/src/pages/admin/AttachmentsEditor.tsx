import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Paperclip, Trash2 } from 'lucide-react';
import { LOCALES, type Locale } from '@gamepro/shared';
import { api } from '../../lib/api';
import { uploadFile, UPLOAD_ERRORS } from '../../lib/uploads';
import { formatBytes } from '../../lib/library';
import { Button, INPUT, Select } from '../../components/ui';

interface AdminAttachment {
  id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  locale: Locale | null;
}

const ACCEPT = 'application/pdf,application/zip,image/png,image/jpeg';

/**
 * Lesson downloads (admin, pt-BR). Files go to the private bucket through the usual 3-step upload;
 * the API reads type and size from the stored bytes. Students only ever get 120 s signed links.
 */
export function AttachmentsEditor({ lessonId }: { lessonId: string }) {
  const qc = useQueryClient();
  const key = ['admin-attachments', lessonId];
  const list = useQuery({
    queryKey: key,
    queryFn: () =>
      api<{ attachments: AdminAttachment[] }>(`/v1/admin/lessons/${lessonId}/attachments`).then(
        (r) => r.attachments,
      ),
  });
  const [name, setName] = useState('');
  const [locale, setLocale] = useState<'' | Locale>('');
  const [msg, setMsg] = useState('');
  const remove = useMutation({
    mutationFn: (id: string) => api(`/v1/admin/attachments/${id}`, { method: 'DELETE' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: key }),
  });

  async function onFile(file: File) {
    const display = (name.trim() || file.name).slice(0, 120);
    setMsg('Enviando…');
    try {
      const k = await uploadFile('attachment', file);
      await api(`/v1/admin/lessons/${lessonId}/attachments`, {
        method: 'POST',
        body: JSON.stringify({ key: k, file_name: display, locale: locale || null }),
      });
      setMsg('Material adicionado.');
      setName('');
      void qc.invalidateQueries({ queryKey: key });
    } catch (err) {
      const code = (err as { code?: string }).code ?? '';
      setMsg(
        UPLOAD_ERRORS[code] ??
          (code === 'invalid_input'
            ? 'Nome inválido: use letras, números, espaços e . _ - ( ).'
            : 'Falha ao adicionar o material.'),
      );
    }
  }

  return (
    <section className="rounded-lg border border-line p-3 text-sm" data-admin-attachments>
      <p className="mb-2 flex items-center gap-2 text-white/80">
        <Paperclip className="h-4 w-4" aria-hidden="true" /> Materiais para download (PDF, ZIP, PNG
        ou JPG · até 100 MB)
      </p>
      {list.data && list.data.length > 0 ? (
        <ul className="mb-3 divide-y divide-line/60 rounded-md border border-line/60">
          {list.data.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
              <span className="min-w-0 flex-1 break-words max-sm:basis-full sm:truncate">
                {a.file_name}
              </span>
              <span className="font-mono text-[11px] text-muted-fg">
                {a.locale ?? 'todos'} · {formatBytes(a.size_bytes, 'pt-BR')}
              </span>
              <Button
                variant="ghost"
                aria-label={`Remover ${a.file_name}`}
                disabled={remove.isPending}
                onClick={() => {
                  if (window.confirm(`Remover “${a.file_name}”? O arquivo será apagado.`))
                    remove.mutate(a.id);
                }}
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-3 text-xs text-muted-fg">Nenhum material nesta aula.</p>
      )}
      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <input
          className={INPUT}
          placeholder="Nome exibido (opcional: usa o nome do arquivo)"
          aria-label="Nome exibido do material"
          maxLength={120}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Select
          aria-label="Idioma do material"
          value={locale}
          onChange={(e) => setLocale(e.target.value as '' | Locale)}
          className="sm:w-auto"
        >
          <option value="">Todos os idiomas</option>
          {LOCALES.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </Select>
      </div>
      <input
        type="file"
        accept={ACCEPT}
        aria-label="Enviar material"
        className="mt-2 block max-w-full"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void onFile(f);
        }}
      />
      {msg ? (
        <p role="status" className="mt-1 text-xs text-muted-fg">
          {msg}
        </p>
      ) : null}
    </section>
  );
}
