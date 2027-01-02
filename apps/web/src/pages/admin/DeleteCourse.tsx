import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { Button, Field } from '../../components/ui';
import { api, ApiError } from '../../lib/api';

interface Usage {
  slug: string;
  modules: number;
  lessons: number;
  students: number;
  certificates: number;
}

const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function errorText(e: unknown): string {
  const code = e instanceof ApiError ? e.code : '';
  if (code === 'forbidden') return 'Só o administrador pode excluir um curso.';
  if (code === 'has_certificates' || code === 'in_use')
    return 'Este curso tem certificados emitidos e não pode ser excluído. Use a situação Arquivado.';
  if (code === 'not_found') return 'Este curso já não existe. Recarregue a página.';
  return 'Não foi possível excluir. Tente de novo.';
}

/** Admin › Cursos: deletes a course for good, after showing what goes with it and asking for the slug. */
export function DeleteCourse({
  course,
  onDone,
  startOpen = false,
  onCancel,
}: {
  course: { id: string; slug: string; title: string };
  onDone?: () => void;
  /** The course list has its own button and shows this panel already open. */
  startOpen?: boolean;
  onCancel?: () => void;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(startOpen);
  const [typed, setTyped] = useState('');
  const usage = useQuery({
    queryKey: ['admin-course-usage', course.id],
    enabled: open,
    gcTime: 0,
    queryFn: () =>
      api<{ usage: Usage }>(`/v1/admin/courses/${course.id}/usage`).then((r) => r.usage),
  });
  const remove = useMutation({
    mutationFn: () =>
      api(`/v1/admin/courses/${course.id}/permanent?slug=${encodeURIComponent(typed.trim())}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      for (const key of ['admin-courses', 'admin-quizzes', 'admin-tracks'])
        void qc.invalidateQueries({ queryKey: [key] });
      onDone?.();
    },
  });
  const close = () => {
    setOpen(false);
    setTyped('');
    remove.reset();
    onCancel?.();
  };

  if (!open)
    return (
      <Button
        variant="danger"
        aria-label={`Excluir o curso ${course.title}`}
        onClick={() => setOpen(true)}
      >
        <Trash2 className="h-4 w-4" /> Excluir curso
      </Button>
    );

  const u = usage.data;
  return (
    <form
      role="alertdialog"
      aria-label={`Excluir o curso ${course.title}`}
      className="w-full space-y-3 rounded-lg border border-danger/40 bg-danger/5 p-4 text-left text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        remove.mutate();
      }}
    >
      <p>
        Excluir <strong>{course.title}</strong> de vez? Não dá para desfazer.
      </p>
      {usage.isLoading && <p className="text-muted-fg">Verificando o que será apagado…</p>}
      {usage.isError && (
        <p role="alert" className="text-danger">
          {errorText(usage.error)}
        </p>
      )}
      {u && u.certificates > 0 && (
        <p role="alert" className="text-danger">
          Este curso tem {n(u.certificates, 'certificado emitido', 'certificados emitidos')} e não
          pode ser excluído. Use a situação Arquivado para escondê-lo.
        </p>
      )}
      {u && u.certificates === 0 && (
        <>
          <p className="text-muted-fg">
            Serão apagados {n(u.modules, 'módulo', 'módulos')}, {n(u.lessons, 'aula', 'aulas')} com
            textos e quizzes, e o progresso e os pontos de{' '}
            {n(u.students, 'aluno matriculado', 'alunos matriculados')}. Para só esconder o curso,
            use a situação Arquivado.
          </p>
          <Field
            label={`Digite ${course.slug} para confirmar`}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {u && u.certificates === 0 && (
          <Button
            type="submit"
            variant="danger"
            disabled={typed.trim() !== course.slug || remove.isPending}
          >
            <Trash2 className="h-4 w-4" /> Excluir de vez
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={close}>
          Cancelar
        </Button>
      </div>
      {remove.isError && (
        <p role="alert" className="text-danger">
          {errorText(remove.error)}
        </p>
      )}
    </form>
  );
}
