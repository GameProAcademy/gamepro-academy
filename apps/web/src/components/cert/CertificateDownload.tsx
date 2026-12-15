import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import { Button } from '../ui';
import { verifyCertificate } from '../../lib/catalog';

/**
 * Builds the PDF on demand from the public verification record (lazy chunk: pdf-lib + fonts load
 * only when someone downloads). Revoked or unknown codes never produce a PDF.
 */
export function CertificateDownload({
  code,
  variant = 'primary',
}: {
  code: string;
  variant?: 'primary' | 'outline';
}) {
  const { t, i18n } = useTranslation();
  const [state, setState] = useState<'idle' | 'busy' | 'error'>('idle');

  async function run() {
    setState('busy');
    try {
      const rec = await verifyCertificate(code);
      if (!rec || !rec.valid) throw new Error('not valid');
      const { buildCertificatePdf, downloadPdf } = await import('../../lib/certificatePdf');
      const pdf = await buildCertificatePdf({
        code,
        studentName: rec.student_name,
        courseTitle: rec.course_title,
        issuedAt: rec.issued_at,
        origin: window.location.origin,
        locale: i18n.language,
        labels: {
          title: t('cert_pdf_title'),
          awardedTo: t('cert_pdf_awarded'),
          completed: t('cert_pdf_completed'),
          issued: t('cert_pdf_issued'),
          verify: t('cert_pdf_verify'),
        },
      });
      downloadPdf(pdf, `certificado-gamepro-academy-${code}.pdf`);
      setState('idle');
    } catch {
      setState('error');
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        variant={variant}
        disabled={state === 'busy'}
        onClick={() => void run()}
        data-cert-download
      >
        <Download /> {state === 'busy' ? t('cert_generating') : t('cert_download')}
      </Button>
      {state === 'error' && (
        <span role="alert" className="text-xs text-danger">
          {t('error_generic')}
        </span>
      )}
    </span>
  );
}
