import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const key = (n: number) => `cover/2026/12/00000000-0000-0000-0000-00000000000${n}.jpg`;
const GENERAL = key(1);
const EN = key(2);
const UPLOADED = key(3);

const { api, uploadFile } = vi.hoisted(() => ({ api: vi.fn(), uploadFile: vi.fn() }));
vi.mock('../../lib/api', () => ({ api, ApiError: class ApiError extends Error {} }));
vi.mock('../../lib/uploads', () => ({
  uploadFile,
  UPLOAD_ERRORS: { too_large: 'Arquivo acima do limite.' },
  coverUrl: (k?: string | null) => (k ? `https://api.test/${k}` : null),
}));
vi.mock('./AdminTracks', () => ({ CourseTracksPicker: () => null }));
vi.mock('./LessonEditor', () => ({ LessonEditor: () => null }));

import { AdminCourseEditor } from './AdminCourseEditor';

const course = {
  id: 'c1',
  slug: 'mentalidade',
  status: 'published',
  level: 'beginner',
  featured: false,
  certificate_enabled: true,
  cover_path: GENERAL,
  course_translations: [
    { locale: 'pt-BR', status: 'published', title: 'Mentalidade', cover_path: null },
    { locale: 'en', status: 'published', title: 'Mindset', cover_path: EN },
  ],
  modules: [],
};

function open() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/admin/courses/c1']}>
        <Routes>
          <Route path="/admin/courses/:id" element={<AdminCourseEditor />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const pick = (label: string) =>
  fireEvent.change(screen.getByLabelText(label), {
    target: { files: [new File(['x'], 'capa.jpg', { type: 'image/jpeg' })] },
  });

async function savedBody() {
  await act(async () => undefined); // let React Query pick up the latest form state
  fireEvent.click(screen.getByRole('button', { name: 'Salvar curso' }));
  await waitFor(() => expect(api.mock.calls.some((c) => c[1]?.method === 'PATCH')).toBe(true));
  const call = api.mock.calls.find((c) => c[1]?.method === 'PATCH');
  return JSON.parse(call?.[1].body as string);
}

describe('AdminCourseEditor covers', () => {
  afterEach(cleanup);
  beforeEach(() => {
    api.mockReset();
    uploadFile.mockReset();
    api.mockImplementation(async (_url: string, init?: { method?: string }) =>
      init?.method === 'PATCH' ? { ok: true } : { course },
    );
    uploadFile.mockResolvedValue(UPLOADED);
  });

  it('changes the cover of one language only and keeps the others', async () => {
    open();
    await screen.findByText('Capa em Português (Brasil)');
    pick('Capa em Português (Brasil)');
    await screen.findByText(/Capa enviada/);
    const body = await savedBody();
    expect(uploadFile).toHaveBeenCalledWith('cover', expect.any(File));
    expect(body.cover_path).toBe(GENERAL);
    expect(body.translations['pt-BR'].cover_path).toBe(UPLOADED);
    expect(body.translations.en.cover_path).toBe(EN);
  });

  it('goes back to the general cover', async () => {
    open();
    fireEvent.click(await screen.findByRole('tab', { name: 'English' }));
    expect(screen.getByAltText('Capa em English').getAttribute('src')).toContain(EN);
    fireEvent.click(screen.getByRole('button', { name: 'Usar a capa geral' }));
    expect(screen.getByAltText('Capa em English').getAttribute('src')).toContain(GENERAL);
    expect((await savedBody()).translations.en.cover_path).toBeNull();
  });

  it('assigns a slow upload to the language it was started in', async () => {
    let done: (k: string) => void = () => undefined;
    uploadFile.mockReturnValue(new Promise<string>((r) => (done = r)));
    open();
    await screen.findByText('Capa em Português (Brasil)');
    pick('Capa em Português (Brasil)');
    fireEvent.click(screen.getByRole('tab', { name: 'English' }));
    await act(async () => done(UPLOADED));
    const body = await savedBody();
    expect(body.translations['pt-BR'].cover_path).toBe(UPLOADED);
    expect(body.translations.en.cover_path).toBe(EN);
  });

  it('asks for the title first in a language without translation, and shows upload errors', async () => {
    open();
    fireEvent.click(await screen.findByRole('tab', { name: 'Français' }));
    expect((screen.getByLabelText('Capa em Français') as HTMLInputElement).disabled).toBe(true);
    uploadFile.mockRejectedValue(Object.assign(new Error('x'), { code: 'too_large' }));
    pick('Capa geral do curso');
    expect(await screen.findByText('Arquivo acima do limite.')).toBeTruthy();
  });
});
