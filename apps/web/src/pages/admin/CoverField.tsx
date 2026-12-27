import { useId, useState } from 'react';
import { Button } from '../../components/ui';
import { coverUrl, uploadFile, UPLOAD_ERRORS } from '../../lib/uploads';

/**
 * Cover picker of the course editor: preview in the catalogue's portrait shape, upload and,
 * for a per-language cover, going back to the course's general cover (`onClear`).
 * The new key is only kept in the form; it is stored when the course is saved.
 */
export function CoverField({
  label,
  hint,
  value,
  fallback,
  disabledReason,
  onChange,
  onClear,
}: {
  label: string;
  hint: string;
  value: string | null | undefined;
  /** Cover shown (dimmed) while this field has none of its own. */
  fallback?: string | null;
  disabledReason?: string;
  onChange: (key: string) => void;
  onClear?: () => void;
}) {
  const inputId = useId();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const own = coverUrl(value);
  const src = own ?? coverUrl(fallback);

  async function send(file: File) {
    setBusy(true);
    setMessage('Enviando…');
    try {
      onChange(await uploadFile('cover', file));
      setMessage('Capa enviada. Clique em “Salvar curso”.');
    } catch (err) {
      const code = (err as { code?: string }).code ?? '';
      setMessage(UPLOAD_ERRORS[code] ?? 'Falha no envio da capa.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="relative flex aspect-[10/13] w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-ink">
        {src ? (
          <img
            src={src}
            alt={label}
            className={own ? 'h-full w-full object-cover' : 'h-full w-full object-cover opacity-40'}
          />
        ) : (
          <span className="text-xs text-muted-fg">Sem capa</span>
        )}
        {!own && src && (
          <span className="absolute inset-x-0 bottom-0 bg-ink/80 px-1 py-1 text-center text-[11px] text-white">
            Capa geral
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-2 text-sm">
        <label htmlFor={inputId} className="block font-medium leading-none">
          {label}
        </label>
        <p className="text-xs text-muted-fg">{hint}</p>
        <input
          id={inputId}
          type="file"
          className="block max-w-full"
          accept="image/webp,image/avif,image/png,image/jpeg"
          disabled={busy || Boolean(disabledReason)}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void send(file);
          }}
        />
        {disabledReason && <p className="text-xs text-amber-400">{disabledReason}</p>}
        {onClear && value && (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              onClear();
              setMessage('Este idioma vai usar a capa geral. Clique em “Salvar curso”.');
            }}
          >
            Usar a capa geral
          </Button>
        )}
        {message && (
          <p role="status" className="text-xs text-muted-fg">
            {message}
          </p>
        )}
      </div>
    </div>
  );
}
