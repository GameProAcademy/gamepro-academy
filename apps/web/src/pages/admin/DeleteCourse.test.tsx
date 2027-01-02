import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const { api } = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock('../../lib/api', () => ({ api, ApiError: class ApiError extends Error {} }));

import { DeleteCourse } from './DeleteCourse';

const usage = { slug: 'curso-x', modules: 1, lessons: 2, students: 3, certificates: 0 };
const done = vi.fn();

async function open(data = usage) {
  api.mockImplementation(async (_url: string, init?: { method?: string }) =>
    init?.method === 'DELETE' ? { ok: true } : { usage: data },
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DeleteCourse course={{ id: 'c1', slug: 'curso-x', title: 'Curso X' }} onDone={done} />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Excluir o curso Curso X' }));
}
const deletes = () => api.mock.calls.filter((c) => c[1]?.method === 'DELETE');

describe('DeleteCourse', () => {
  afterEach(cleanup);
  beforeEach(() => {
    api.mockReset();
    done.mockReset();
  });

  it('shows what goes away and only deletes after the slug is typed', async () => {
    await open();
    await screen.findByText(/3 alunos matriculados/);
    const confirm = screen.getByRole('button', { name: 'Excluir de vez' });
    const field = screen.getByLabelText('Digite curso-x para confirmar');
    fireEvent.change(field, { target: { value: 'curso' } });
    expect(confirm.hasAttribute('disabled')).toBe(true);
    fireEvent.change(field, { target: { value: 'curso-x' } });
    fireEvent.click(confirm);
    await waitFor(() => expect(done).toHaveBeenCalled());
    expect(deletes().map((c) => c[0])).toEqual(['/v1/admin/courses/c1/permanent?slug=curso-x']);
  });

  it('offers no delete when there are certificates', async () => {
    await open({ ...usage, certificates: 2 });
    await screen.findByText(/2 certificados emitidos/);
    expect(screen.queryByRole('button', { name: 'Excluir de vez' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(deletes()).toHaveLength(0);
  });
});
