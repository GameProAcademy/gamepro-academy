import { useEffect, useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button, Card, Field, PageHeader } from '../components/ui';
import { useAuth } from '../lib/auth';
import { db } from '../lib/supabase';

export function ProfilePage() {
  const { t } = useTranslation();
  const { session, loading } = useAuth();
  const [name, setName] = useState('');
  const [saved, setSaved] = useState(false);
  const userId = session?.user.id;

  useEffect(() => {
    if (!userId) return;
    void db()
      .from('profiles')
      .select('display_name')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data }) =>
        setName((data as { display_name: string | null } | null)?.display_name ?? ''),
      );
  }, [userId]);

  if (loading) return null;
  if (!session) return <Navigate to="/login?next=/profile" replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const { error } = await db()
      .from('profiles')
      .update({ display_name: name.trim().slice(0, 80) || null })
      .eq('id', userId);
    setSaved(!error);
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow={t('vgl.profile_eyebrow')}
        title={name.trim() || t('profile_title')}
        subtitle={session.user.email ?? undefined}
        map="de_ancient"
      />
      <Card className="max-w-md">
        <h2 className="mb-5 font-display text-lg font-bold uppercase tracking-tight">
          {t('profile_title')}
        </h2>
        <form onSubmit={(e) => void submit(e)} className="space-y-4">
          <Field
            label={t('display_name')}
            maxLength={80}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setSaved(false);
            }}
          />
          <Button type="submit">{saved ? t('saved') : t('save')}</Button>
        </form>
      </Card>
    </div>
  );
}
