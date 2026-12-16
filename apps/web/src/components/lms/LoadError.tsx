import { useTranslation } from 'react-i18next';
import { Button } from '../ui';

export function LoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm"
    >
      <span className="flex-1">{t('lms.error_load')}</span>
      <Button variant="outline" onClick={onRetry}>
        {t('lms.retry')}
      </Button>
    </div>
  );
}
