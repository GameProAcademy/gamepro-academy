import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Award, Lock, ShieldCheck } from 'lucide-react';
import { CertificateDownload } from '../cert/CertificateDownload';
import { Button } from '../ui';
import { HudLabel } from '../vgl/TacticalBackdrop';
import { issueCertificate, verifyCertificate } from '../../lib/catalog';
import { Meter } from './LibraryParts';

/** QR pointing to the public verification page; generated locally (no external service). */
function VerifyQr({ code }: { code: string }) {
  const { t } = useTranslation();
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void import('qrcode').then(({ default: QRCode }) =>
      QRCode.toDataURL(`${window.location.origin}/verify/${code}`, {
        margin: 1,
        width: 220,
        color: { dark: '#0b0f14', light: '#ffffff' },
      }).then((url) => alive && setSrc(url)),
    );
    return () => {
      alive = false;
    };
  }, [code]);
  return (
    <figure className="flex flex-col items-center gap-1.5">
      {src ? (
        <img
          src={src}
          width={110}
          height={110}
          alt={t('lms.cert_scan')}
          className="h-[110px] w-[110px] rounded-md"
          data-cert-qr
        />
      ) : (
        <div className="lms-skeleton h-[110px] w-[110px]" />
      )}
      <figcaption className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-fg">
        {t('lms.cert_scan')}
      </figcaption>
    </figure>
  );
}

/**
 * Certificate card. Issuing stays server-side (issue_certificate refuses unless every required
 * lesson is complete); the card only shows what the public verification record returns.
 */
export function CertificateCard({
  courseId,
  enabled,
  code,
  percent,
}: {
  courseId: string;
  enabled: boolean;
  code: string | null;
  percent: number;
}) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const issue = useMutation({
    mutationFn: () => issueCertificate(courseId, i18n.language),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['my-library'] });
      void qc.invalidateQueries({ queryKey: ['my-certificates'] });
      void qc.invalidateQueries({ queryKey: ['gamification'] });
    },
  });
  const current = code ?? issue.data ?? null;
  const rec = useQuery({
    queryKey: ['cert-record', current],
    queryFn: () => verifyCertificate(current ?? ''),
    enabled: Boolean(current),
  });

  if (!enabled) {
    return <p className="text-sm text-muted-fg">{t('lms.cert_disabled')}</p>;
  }

  if (!current) {
    const eligible = percent >= 100;
    return (
      <div
        data-cert-card="locked"
        className="relative overflow-hidden rounded-2xl border border-line bg-graphite/70 p-6"
      >
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-line bg-ink">
            {eligible ? (
              <Award className="h-6 w-6 text-lime-brand" aria-hidden="true" />
            ) : (
              <Lock className="h-5 w-5 text-muted-fg" aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <HudLabel>{t('lms.cert_card_title')}</HudLabel>
            <p className="mt-2 text-sm text-muted-fg">
              {eligible ? t('course_complete_body') : t('lms.cert_requirements')}
            </p>
            <Meter
              percent={percent}
              label={t('lms.cert_progress', { percent })}
              className="mt-4 max-w-sm"
            />
            <p className="mt-1 font-mono text-[11px] text-muted-fg">
              {t('lms.cert_progress', { percent })}
            </p>
            {eligible ? (
              <Button
                className="mt-4"
                disabled={issue.isPending}
                onClick={() => issue.mutate()}
                data-cert-issue
              >
                <Award /> {t('cert_issue')}
              </Button>
            ) : null}
            {issue.isError ? (
              <p role="alert" className="mt-2 text-sm text-danger">
                {t('error_generic')}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  const r = rec.data;
  return (
    <div
      data-cert-card="issued"
      className="relative overflow-hidden rounded-2xl border border-lime-brand/40 bg-gradient-to-br from-graphite via-graphite to-lime-brand/10 p-5 sm:p-6"
    >
      <div className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-lime-brand/10 blur-3xl" />
      <div className="relative grid gap-5 sm:grid-cols-[1fr_auto]">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-lime-brand" aria-hidden="true" />
            <HudLabel>{t('lms.cert_card_title')}</HudLabel>
          </div>
          {rec.isLoading ? (
            <div className="mt-4 space-y-2">
              <div className="lms-skeleton h-5 w-2/3" />
              <div className="lms-skeleton h-4 w-1/2" />
            </div>
          ) : r ? (
            <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-fg">
                  {t('lms.cert_course')}
                </dt>
                <dd className="mt-0.5 font-display text-lg font-bold leading-tight">
                  {r.course_title}
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-fg">
                  {t('lms.cert_student')}
                </dt>
                <dd className="mt-0.5 font-semibold">{r.student_name}</dd>
              </div>
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-fg">
                  {t('lms.cert_date')}
                </dt>
                <dd className="mt-0.5">
                  {new Date(r.issued_at).toLocaleDateString(i18n.language)}
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-fg">
                  {t('lms.cert_id')}
                </dt>
                <dd className="mt-0.5 break-all font-mono text-lime-brand">{current}</dd>
              </div>
            </dl>
          ) : (
            <p className="mt-4 text-sm text-danger">{t('verify_invalid')}</p>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <CertificateDownload code={current} />
            <Link
              to={`/verify/${current}`}
              className="inline-flex min-h-10 items-center gap-1 rounded-md border border-line px-4 text-sm hover:border-lime-brand hover:text-lime-brand"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" /> {t('lms.cert_verify')}
            </Link>
          </div>
        </div>
        <VerifyQr code={current} />
      </div>
    </div>
  );
}
