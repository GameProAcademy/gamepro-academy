import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, RotateCcw, XCircle } from 'lucide-react';
import { Badge, Button, Card, Spinner, cx } from '../ui';
import { HudLabel } from '../vgl/TacticalBackdrop';
import { HUD } from '../../lib/cs2/assets';
import { fetchQuiz, submitQuiz, type QuizResult } from '../../lib/quiz';

/**
 * Student quiz. Grading, attempts and completion happen in the database (submit_quiz):
 * this component only collects choices and shows what the server returns.
 */
export function QuizPanel({ lessonId, onPassed }: { lessonId: string; onPassed: () => void }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const quiz = useQuery({
    queryKey: ['quiz', lessonId, i18n.language],
    queryFn: () => fetchQuiz(lessonId, i18n.language),
  });
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [confirming, setConfirming] = useState(false);
  const submit = useMutation({
    mutationFn: () => submitQuiz(lessonId, answers, i18n.language),
    onSuccess: (r) => {
      setConfirming(false);
      setResult(r);
      void qc.invalidateQueries({ queryKey: ['quiz', lessonId] });
      void qc.invalidateQueries({ queryKey: ['gamification'] });
      if (r.passed) onPassed();
    },
  });

  if (quiz.isLoading) return <Spinner label={t('loading')} />;
  if (quiz.isError) return <p className="text-sm text-danger">{t('error_generic')}</p>;
  const q = quiz.data;
  if (!q) return null;

  const left = q.max_attempts === null ? null : Math.max(0, q.max_attempts - q.attempts_used);
  const answered = q.questions.filter((qq) => (answers[qq.id] ?? []).length > 0).length;
  const allAnswered = answered === q.questions.length;
  const byQuestion = new Map(result?.results.map((r) => [r.question_id, r]) ?? []);
  const locked = Boolean(result) || q.passed || left === 0;

  function toggle(questionId: string, optionId: string, multiple: boolean) {
    if (locked) return;
    setAnswers((a) => {
      const cur = a[questionId] ?? [];
      const next = multiple
        ? cur.includes(optionId)
          ? cur.filter((x) => x !== optionId)
          : [...cur, optionId]
        : [optionId];
      return { ...a, [questionId]: next };
    });
  }

  return (
    <Card className="mt-6" data-quiz>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <HudLabel>{t('quiz_title')}</HudLabel>
          <p className="mt-2 text-sm text-muted-fg">{t('quiz_intro', { pass: q.pass_percent })}</p>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] uppercase tracking-[0.1em] text-white/70">
            <li>{t('lms.quiz_questions', { count: q.questions.length })}</li>
            <li>{t('lms.quiz_min_score', { pass: q.pass_percent })}</li>
            <li>
              {left === null
                ? t('lms.quiz_unlimited')
                : t('lms.quiz_attempts_left', { count: left })}
            </li>
          </ul>
        </div>
        <div className="flex flex-wrap gap-2">
          {q.passed ? <Badge tone="lime">{t('quiz_passed')}</Badge> : null}
          {q.best_percent !== null ? (
            <Badge>{t('quiz_best', { percent: q.best_percent })}</Badge>
          ) : null}
          {q.max_attempts !== null ? (
            <Badge tone={left === 0 ? 'danger' : 'neutral'}>
              {t('quiz_attempts', { used: q.attempts_used, max: q.max_attempts })}
            </Badge>
          ) : null}
        </div>
      </div>

      <ol className="mt-5 space-y-5">
        {q.questions.map((qq, i) => {
          const r = byQuestion.get(qq.id);
          const multiple = qq.kind === 'multiple';
          return (
            <li key={qq.id} className="rounded-lg border border-line/70 bg-ink/40 p-4">
              <fieldset>
                <legend className="flex w-full items-start gap-2 font-medium">
                  <span className="font-mono text-xs text-lime-brand">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span className="flex-1">{qq.prompt}</span>
                  {r ? (
                    r.correct ? (
                      <CheckCircle2
                        className="h-5 w-5 text-lime-brand"
                        aria-label={t('quiz_correct')}
                      />
                    ) : (
                      <XCircle className="h-5 w-5 text-danger" aria-label={t('quiz_incorrect')} />
                    )
                  ) : null}
                </legend>
                <p className="mt-1 text-xs text-muted-fg">
                  {multiple ? t('quiz_choose_many') : t('quiz_choose_one')}
                </p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {qq.options.map((o) => {
                    const picked = (answers[qq.id] ?? []).includes(o.id);
                    const isRight = r?.correct_option_ids?.includes(o.id);
                    return (
                      <label
                        key={o.id}
                        className={cx(
                          'flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-sm transition-colors',
                          picked
                            ? 'border-lime-brand/60 bg-lime-brand/10'
                            : 'border-line hover:bg-slate-panel',
                          isRight && 'border-lime-brand bg-lime-brand/15',
                          locked && 'cursor-default',
                        )}
                      >
                        <input
                          type={multiple ? 'checkbox' : 'radio'}
                          name={`q-${qq.id}`}
                          checked={picked}
                          disabled={locked}
                          onChange={() => toggle(qq.id, o.id, multiple)}
                          className="size-4 shrink-0 accent-[var(--color-lime-brand)]"
                        />
                        <span>{o.label}</span>
                      </label>
                    );
                  })}
                </div>
                {r?.explanation ? (
                  <p className="mt-3 border-l-2 border-context pl-3 text-sm text-muted-fg">
                    {r.explanation}
                  </p>
                ) : null}
              </fieldset>
            </li>
          );
        })}
      </ol>

      {result ? (
        <div
          role="status"
          className={cx(
            'mt-5 flex flex-wrap items-center gap-4 rounded-lg border p-4',
            result.passed
              ? 'border-lime-brand/40 bg-lime-brand/10'
              : 'border-danger/40 bg-danger/10',
          )}
        >
          <img
            src={result.passed ? HUD.headshot : HUD.timer}
            alt=""
            aria-hidden
            className="h-8 w-8 invert"
          />
          <div className="flex-1">
            <p className="font-display text-lg font-bold uppercase tracking-tight">
              {result.passed ? t('quiz_passed') : t('quiz_failed')}
            </p>
            <p className="text-sm text-muted-fg">
              {t('quiz_score', {
                correct: result.correct,
                total: result.total,
                percent: result.percent,
              })}
            </p>
          </div>
          {!result.passed &&
          (result.max_attempts === null || result.attempts_used < result.max_attempts) ? (
            <Button
              variant="outline"
              onClick={() => {
                setResult(null);
                setAnswers({});
              }}
            >
              <RotateCcw /> {t('quiz_retry')}
            </Button>
          ) : null}
        </div>
      ) : left === 0 && !q.passed ? (
        <p role="alert" className="mt-5 text-sm text-danger">
          {t('quiz_no_attempts')}
        </p>
      ) : !q.passed ? (
        <div className="mt-5 space-y-3">
          <div>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={q.questions.length}
              aria-valuenow={answered}
              aria-label={t('lms.quiz_progress', { answered, total: q.questions.length })}
              className="h-1.5 overflow-hidden rounded-full bg-white/10"
            >
              <div
                className="h-full bg-lime-brand transition-[width] duration-300"
                style={{ width: `${(100 * answered) / Math.max(1, q.questions.length)}%` }}
              />
            </div>
            <p className="mt-1 font-mono text-[11px] text-muted-fg">
              {t('lms.quiz_progress', { answered, total: q.questions.length })}
            </p>
          </div>
          {confirming ? (
            <div
              role="alertdialog"
              aria-label={t('lms.quiz_confirm')}
              className="flex flex-wrap items-center gap-3 rounded-lg border border-lime-brand/40 bg-lime-brand/5 p-3"
            >
              <p className="flex-1 text-sm">{t('lms.quiz_confirm')}</p>
              <Button variant="outline" onClick={() => setConfirming(false)}>
                {t('lms.quiz_cancel')}
              </Button>
              <Button
                disabled={submit.isPending}
                onClick={() => submit.mutate()}
                data-quiz-confirm
                autoFocus
              >
                {t('lms.quiz_confirm_yes')}
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Button disabled={!allAnswered} onClick={() => setConfirming(true)} data-quiz-submit>
                {t('quiz_submit')}
              </Button>
              {!allAnswered ? (
                <span className="text-xs text-muted-fg">{t('quiz_answer_all')}</span>
              ) : null}
            </div>
          )}
          {submit.isError ? (
            <span className="text-sm text-danger">{t('error_generic')}</span>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
