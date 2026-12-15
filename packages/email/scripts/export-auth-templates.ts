/**
 * Regenerates the Supabase Auth templates (do not hand-edit the HTML):
 *  docs/email/supabase-auth/multilang/<id>.html + <id>.subject.txt  — paste/apply to Supabase Auth
 *  docs/email/preview/<id>.<locale>.html                            — per-language previews
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { EMAIL_LOCALES } from '../src/email.locale';
import {
  AUTH_TEMPLATE_IDS,
  renderAuthEmail,
  renderAuthEmailMultilang,
} from '../src/email.templates';

const root = resolve(import.meta.dirname, '../../../docs/email');
mkdirSync(`${root}/supabase-auth/multilang`, { recursive: true });
mkdirSync(`${root}/preview`, { recursive: true });
for (const id of AUTH_TEMPLATE_IDS) {
  const m = renderAuthEmailMultilang(id);
  writeFileSync(`${root}/supabase-auth/multilang/${id}.html`, m.html);
  writeFileSync(`${root}/supabase-auth/multilang/${id}.subject.txt`, m.subject);
  for (const l of EMAIL_LOCALES)
    writeFileSync(`${root}/preview/${id}.${l}.html`, renderAuthEmail(id, l).html);
}
console.log(`exported ${AUTH_TEMPLATE_IDS.length} templates × ${EMAIL_LOCALES.length} locales`);
