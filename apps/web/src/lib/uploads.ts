import { api } from './api';
import { env } from './env';

export type UploadKind = 'cover' | 'pdf' | 'attachment' | 'editor-image' | 'media';

/** 3-step upload: API issues a signed PUT for a server-generated key → browser PUTs → API verifies bytes. */
export async function uploadFile(kind: UploadKind, file: File): Promise<string> {
  const { key, url } = await api<{ key: string; url: string }>('/v1/admin/uploads', {
    method: 'POST',
    body: JSON.stringify({ kind, contentType: file.type, size: file.size }),
  });
  const put = await fetch(url, {
    method: 'PUT',
    body: file,
    headers: { 'content-type': file.type },
  });
  if (!put.ok) throw new Error(`upload_failed_${put.status}`);
  await api('/v1/admin/uploads/confirm', { method: 'POST', body: JSON.stringify({ key, kind }) });
  return key;
}

export function coverUrl(key: string | null | undefined): string | null {
  if (!key || !env.apiUrl || !key.startsWith('cover/')) return null;
  return `${env.apiUrl}/v1/public/covers/${key.slice('cover/'.length)}`;
}

export const UPLOAD_ERRORS: Record<string, string> = {
  unsupported_type: 'Tipo de arquivo não permitido.',
  too_large: 'Arquivo acima do limite.',
  content_mismatch:
    'O conteúdo do arquivo não corresponde ao tipo declarado; o envio foi descartado.',
  storage_not_configured: 'Armazenamento indisponível no momento.',
};
