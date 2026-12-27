import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { quizInput, type Locale, type QuizInput } from '@gamepro/shared';
import { Badge, Button, cx } from '../../components/ui';
import { HudLabel } from '../../components/vgl/TacticalBackdrop';
import { api } from '../../lib/api';
import { errorText, input, Labeled, textarea } from './AdminCourseEditor';

type Q = QuizInput['questions'][number];

const blankOption = () => ({ is_correct: false, translations: { 'pt-BR': { label: '' } } });
const blankQuestion = (): Q => ({
  kind: 'single',
  translations: { 'pt-BR': { prompt: '', explanation: '' } },
  options: [blankOption(), blankOption()],
});

/**
 * Quiz of one lesson. Structure (questions, alternatives, correct answers) is shared by every
 * language; texts are edited for the language selected in the lesson editor's tabs.
 * The API validates again (shared zod) and the database grades — the browser never decides.
 */
export function QuizEditor({ lessonId, locale }: { lessonId: string; locale: Locale }) {
  const q = useQuery({
    queryKey: ['admin-quiz', lessonId],
    queryFn: () => api<{ quiz: QuizInput | null }>(`/v1/admin/lessons/${lessonId}/quiz`),
  });
  if (q.isLoading) return <p className="text-sm text-muted-fg">Carregando quiz…</p>;
  if (q.isError) return <p className="text-sm text-danger">Não foi possível carregar o quiz.</p>;
  return (
    <QuizForm
      key={lessonId}
      lessonId={lessonId}
      locale={locale}
      initial={q.data?.quiz ?? { pass_percent: 70, max_attempts: null, questions: [] }}
    />
  );
}

function QuizForm({
  lessonId,
  locale,
  initial,
}: {
  lessonId: string;
  locale: Locale;
  initial: QuizInput;
}) {
  const [doc, setDoc] = useState<QuizInput>(initial);
  const [problems, setProblems] = useState<string[]>([]);

  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: (body: QuizInput) =>
      api(`/v1/admin/lessons/${lessonId}/quiz`, { method: 'PUT', body: JSON.stringify(body) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-quizzes'] });
      void qc.invalidateQueries({ queryKey: ['admin-quiz', lessonId] });
    },
  });

  const setQ = (i: number, patch: Partial<Q>) =>
    setDoc((d) => ({
      ...d,
      questions: d.questions.map((x, k) => (k === i ? { ...x, ...patch } : x)),
    }));
  const move = (i: number, dir: -1 | 1) =>
    setDoc((d) => {
      const qs = [...d.questions];
      const j = i + dir;
      if (j < 0 || j >= qs.length) return d;
      [qs[i], qs[j]] = [qs[j] as Q, qs[i] as Q];
      return { ...d, questions: qs };
    });

  function submit() {
    // Drop empty texts of non-primary languages so they fall back to pt-BR.
    const clean: QuizInput = {
      ...doc,
      questions: doc.questions.map((qq) => ({
        ...qq,
        translations: Object.fromEntries(
          Object.entries(qq.translations).filter(([l, t]) => l === 'pt-BR' || t?.prompt?.trim()),
        ),
        options: qq.options.map((o) => ({
          ...o,
          translations: Object.fromEntries(
            Object.entries(o.translations).filter(([l, t]) => l === 'pt-BR' || t?.label?.trim()),
          ),
        })),
      })),
    };
    const r = quizInput.safeParse(clean);
    if (!r.success) {
      setProblems(
        r.error.issues.map((i) => {
          const qi = typeof i.path[1] === 'number' ? `Pergunta ${(i.path[1] as number) + 1}: ` : '';
          return `${qi}${i.message}`;
        }),
      );
      return;
    }
    setProblems([]);
    save.mutate(r.data);
  }

  return (
    <section
      className="space-y-4 rounded-xl border border-line bg-ink/40 p-3 sm:p-4"
      data-quiz-editor
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <HudLabel>Quiz da aula</HudLabel>
          <p className="mt-1 text-xs text-muted-fg">
            Com perguntas, a aula só é concluída quando o aluno passa no quiz. Sem perguntas, não há
            quiz. Textos editados em: <strong>{locale}</strong> (vazio = usa o pt-BR).
          </p>
        </div>
        <Badge tone={doc.questions.length ? 'lime' : 'neutral'}>
          {doc.questions.length} pergunta(s)
        </Badge>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Labeled label="Nota mínima para passar (%)">
          <input
            type="number"
            min={1}
            max={100}
            className={input}
            value={doc.pass_percent}
            onChange={(e) => setDoc({ ...doc, pass_percent: Number(e.target.value) })}
          />
        </Labeled>
        <Labeled label="Tentativas (vazio = ilimitadas)">
          <input
            type="number"
            min={1}
            max={50}
            className={input}
            value={doc.max_attempts ?? ''}
            onChange={(e) =>
              setDoc({ ...doc, max_attempts: e.target.value ? Number(e.target.value) : null })
            }
          />
        </Labeled>
      </div>

      <ol className="space-y-4">
        {doc.questions.map((qq, i) => {
          const tr = qq.translations[locale] ?? { prompt: '', explanation: '' };
          return (
            <li key={i} className="rounded-lg border border-line p-3">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-lime-brand">P{i + 1}</span>
                <select
                  aria-label="Tipo"
                  className={cx(input, 'w-auto')}
                  value={qq.kind}
                  onChange={(e) => setQ(i, { kind: e.target.value as Q['kind'] })}
                >
                  <option value="single">Escolha única</option>
                  <option value="multiple">Múltipla escolha</option>
                </select>
                <span className="ml-auto flex gap-1">
                  <Button variant="ghost" aria-label="Subir" onClick={() => move(i, -1)}>
                    <ArrowUp />
                  </Button>
                  <Button variant="ghost" aria-label="Descer" onClick={() => move(i, 1)}>
                    <ArrowDown />
                  </Button>
                  <Button
                    variant="ghost"
                    aria-label="Remover pergunta"
                    onClick={() =>
                      setDoc({ ...doc, questions: doc.questions.filter((_, k) => k !== i) })
                    }
                  >
                    <Trash2 className="text-danger" />
                  </Button>
                </span>
              </div>
              <Labeled label={`Pergunta (${locale})`}>
                <textarea
                  className={cx(textarea, 'min-h-16')}
                  value={tr.prompt}
                  onChange={(e) =>
                    setQ(i, {
                      translations: {
                        ...qq.translations,
                        [locale]: { ...tr, prompt: e.target.value },
                      },
                    })
                  }
                />
              </Labeled>
              <div className="mt-3 space-y-2">
                {qq.options.map((o, oi) => {
                  const ot = o.translations[locale] ?? { label: '' };
                  return (
                    <div key={oi} className="flex items-center gap-1 sm:gap-2">
                      <input
                        type={qq.kind === 'single' ? 'radio' : 'checkbox'}
                        name={`correct-${i}`}
                        aria-label={`Alternativa ${oi + 1} correta`}
                        checked={o.is_correct}
                        onChange={(e) =>
                          setQ(i, {
                            options: qq.options.map((x, k) =>
                              qq.kind === 'single'
                                ? { ...x, is_correct: k === oi }
                                : k === oi
                                  ? { ...x, is_correct: e.target.checked }
                                  : x,
                            ),
                          })
                        }
                        className="size-4 shrink-0 accent-[var(--color-lime-brand)]"
                      />
                      <input
                        className={input}
                        placeholder={`Alternativa ${oi + 1}`}
                        value={ot.label}
                        onChange={(e) =>
                          setQ(i, {
                            options: qq.options.map((x, k) =>
                              k === oi
                                ? {
                                    ...x,
                                    translations: {
                                      ...x.translations,
                                      [locale]: { label: e.target.value },
                                    },
                                  }
                                : x,
                            ),
                          })
                        }
                      />
                      <Button
                        variant="ghost"
                        aria-label="Remover alternativa"
                        disabled={qq.options.length <= 2}
                        onClick={() => setQ(i, { options: qq.options.filter((_, k) => k !== oi) })}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  );
                })}
                <Button
                  variant="outline"
                  disabled={qq.options.length >= 8}
                  onClick={() => setQ(i, { options: [...qq.options, blankOption()] })}
                >
                  <Plus /> Alternativa
                </Button>
              </div>
              <div className="mt-3">
                <Labeled label={`Explicação mostrada após aprovação (${locale}, opcional)`}>
                  <textarea
                    className={cx(textarea, 'min-h-14')}
                    value={tr.explanation ?? ''}
                    onChange={(e) =>
                      setQ(i, {
                        translations: {
                          ...qq.translations,
                          [locale]: { ...tr, explanation: e.target.value },
                        },
                      })
                    }
                  />
                </Labeled>
              </div>
            </li>
          );
        })}
      </ol>

      {problems.length > 0 && (
        <ul
          role="alert"
          className="space-y-1 rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm"
        >
          {problems.map((p, k) => (
            <li key={k}>{p}</li>
          ))}
        </ul>
      )}
      {save.isError && (
        <p role="alert" className="text-sm text-danger">
          {errorText(save.error)}
        </p>
      )}
      {save.isSuccess && problems.length === 0 && (
        <p role="status" className="text-sm text-lime-brand">
          Quiz salvo.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={doc.questions.length >= 50}
          onClick={() => setDoc({ ...doc, questions: [...doc.questions, blankQuestion()] })}
        >
          <Plus /> Pergunta
        </Button>
        <Button onClick={submit} disabled={save.isPending}>
          Salvar quiz
        </Button>
      </div>
    </section>
  );
}
