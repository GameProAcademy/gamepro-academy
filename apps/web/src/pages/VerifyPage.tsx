import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { BadgeCheck, ShieldX } from 'lucide-react';
import { Card, Spinner } from '../components/ui';
import { verifyCertificate } from '../lib/catalog';

export function VerifyPage() {
  const { code = '' } = useParams();
  const { t, i18n } = useTranslation();
  const valid = /^[0-9a-f]{18}$/.test(code);
  const q = useQuery({
    queryKey: ['verify', code],
    queryFn: () => verifyCertificate(code),
    enabled: valid,
  });
  return (
    <div className="mx-auto max-w-lg">
      <Card className="text-center">
        <h1 className="text-xl font-semibold">{t('verify_title')}</h1>
        {q.isLoading && <Spinner label={t('loading')} />}
        {(!valid || (q.isSuccess && !q.data)) && (
          <p className="mt-6 flex items-center justify-center gap-2 text-red-300">
            <ShieldX className="h-5 w-5" /> {t('verify_invalid')}
          </p>
        )}
        {q.data && (
          <div className="mt-6 space-y-3">
            <p
              className={`flex items-center justify-center gap-2 font-semibold ${q.data.valid ? 'text-lime-brand' : 'text-red-300'}`}
            >
              <BadgeCheck className="h-5 w-5" />{' '}
              {q.data.valid ? t('verify_valid') : t('verify_revoked')}
            </p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-left text-sm">
              <dt className="text-white/50">{t('verify_issued_to')}</dt>
              <dd>{q.data.student_name}</dd>
              <dt className="text-white/50">{t('verify_course')}</dt>
              <dd>{q.data.course_title}</dd>
              <dt className="text-white/50">{t('verify_date')}</dt>
              <dd>{new Date(q.data.issued_at).toLocaleDateString(i18n.language)}</dd>
              <dt className="text-white/50">{t('cert_code')}</dt>
              <dd className="font-mono">{code}</dd>
            </dl>
          </div>
        )}
      </Card>
    </div>
  );
}
