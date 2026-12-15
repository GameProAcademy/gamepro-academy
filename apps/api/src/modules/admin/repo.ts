import type { SupabaseClient } from '@supabase/supabase-js';
import type { Locale } from '@gamepro/shared';

export interface TranslationRow {
  locale: Locale;
  status: string;
  title: string;
  [key: string]: unknown;
}

export interface AdminRepo {
  hasPermission(userId: string, permission: string): Promise<boolean>;
  permissionsOf(userId: string): Promise<string[]>;
  audit(
    actorId: string,
    action: string,
    entity: string,
    entityId: string,
    details?: object,
  ): Promise<void>;
  stats(): Promise<Record<string, number>>;
  listCourses(): Promise<unknown[]>;
  getCourseTree(id: string): Promise<unknown | null>;
  insert(table: string, row: Record<string, unknown>): Promise<{ id: string }>;
  update(table: string, id: string, patch: Record<string, unknown>): Promise<boolean>;
  remove(table: string, id: string): Promise<boolean>;
  upsertTranslations(table: string, fk: string, id: string, rows: TranslationRow[]): Promise<void>;
  translationsOf(table: string, fk: string, id: string): Promise<TranslationRow[]>;
  nextPosition(table: 'modules' | 'lessons', parentFk: string, parentId: string): Promise<number>;
  reorder(kind: 'modules' | 'lessons', parentId: string, ids: string[]): Promise<void>;
  parentOf(table: 'modules' | 'lessons', id: string): Promise<string | null>;
}

const ALLOWED_TABLES = new Set([
  'courses',
  'modules',
  'lessons',
  'course_translations',
  'module_translations',
  'lesson_translations',
]);

function assertTable(table: string): void {
  if (!ALLOWED_TABLES.has(table)) throw new Error(`table not allowed: ${table}`);
}

export function supabaseAdminRepo(db: SupabaseClient): AdminRepo {
  return {
    async hasPermission(userId, permission) {
      const { data, error } = await db.rpc('user_has_permission', {
        p_user_id: userId,
        p_permission: permission,
      });
      if (error) throw error;
      return data === true;
    },
    async permissionsOf(userId) {
      const { data, error } = await db
        .from('user_roles')
        .select('role_key, roles!inner(role_permissions(permission_key))')
        .eq('user_id', userId);
      if (error) throw error;
      const out = new Set<string>();
      for (const row of (data ?? []) as unknown as {
        roles: { role_permissions: { permission_key: string }[] };
      }[]) {
        for (const rp of row.roles.role_permissions) out.add(rp.permission_key);
      }
      return [...out].sort();
    },
    async audit(actorId, action, entity, entityId, details = {}) {
      await db
        .from('audit_logs')
        .insert({ actor_id: actorId, action, entity, entity_id: entityId, details });
    },
    async stats() {
      const count = async (table: string, filter?: [string, string]) => {
        let q = db.from(table).select('*', { count: 'exact', head: true });
        if (filter) q = q.eq(filter[0], filter[1]);
        const { count: c, error } = await q;
        if (error) throw error;
        return c ?? 0;
      };
      const [students, courses, published, drafts, lessons, enrollments, completedLessons] =
        await Promise.all([
          count('profiles'),
          count('courses'),
          count('courses', ['status', 'published']),
          count('courses', ['status', 'draft']),
          count('lessons'),
          count('enrollments'),
          db
            .from('lesson_progress')
            .select('*', { count: 'exact', head: true })
            .not('completed_at', 'is', null)
            .then((r) => r.count ?? 0),
        ]);
      return { students, courses, published, drafts, lessons, enrollments, completedLessons };
    },
    async listCourses() {
      const { data, error } = await db
        .from('courses')
        .select(
          'id, slug, status, level, featured, position, updated_at, course_translations(locale, status, title), modules(count)',
        )
        .order('position')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    async getCourseTree(id) {
      const { data, error } = await db
        .from('courses')
        .select(
          `id, slug, status, level, featured, certificate_enabled, position,
           course_translations(*),
           modules(id, position, status, module_translations(*),
             lessons(id, position, status, required, duration_seconds, allow_pdf_download, lesson_translations(*)))`,
        )
        .eq('id', id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    async insert(table, row) {
      assertTable(table);
      const { data, error } = await db.from(table).insert(row).select('id').single();
      if (error) throw error;
      return data as { id: string };
    },
    async update(table, id, patch) {
      assertTable(table);
      if (Object.keys(patch).length === 0) return true;
      const { data, error } = await db.from(table).update(patch).eq('id', id).select('id');
      if (error) throw error;
      return (data ?? []).length > 0;
    },
    async remove(table, id) {
      assertTable(table);
      const { data, error } = await db.from(table).delete().eq('id', id).select('id');
      if (error) throw error;
      return (data ?? []).length > 0;
    },
    async upsertTranslations(table, fk, id, rows) {
      assertTable(table);
      if (rows.length === 0) return;
      const { error } = await db.from(table).upsert(
        rows.map((r) => ({ ...r, [fk]: id, updated_at: new Date().toISOString() })),
        {
          onConflict: `${fk},locale`,
        },
      );
      if (error) throw error;
    },
    async translationsOf(table, fk, id) {
      assertTable(table);
      const { data, error } = await db.from(table).select('*').eq(fk, id);
      if (error) throw error;
      return (data ?? []) as TranslationRow[];
    },
    async nextPosition(table, parentFk, parentId) {
      const { data, error } = await db
        .from(table)
        .select('position')
        .eq(parentFk, parentId)
        .order('position', { ascending: false })
        .limit(1);
      if (error) throw error;
      return ((data?.[0] as { position: number } | undefined)?.position ?? 0) + 1;
    },
    async reorder(kind, parentId, ids) {
      const fn = kind === 'modules' ? 'reorder_modules' : 'reorder_lessons';
      const arg = kind === 'modules' ? { p_course_id: parentId } : { p_module_id: parentId };
      const { error } = await db.rpc(fn, { ...arg, p_ids: ids });
      if (error) throw error;
    },
    async parentOf(table, id) {
      const col = table === 'modules' ? 'course_id' : 'module_id';
      const { data, error } = await db.from(table).select(col).eq('id', id).maybeSingle();
      if (error) throw error;
      return ((data as Record<string, string> | null)?.[col] as string | undefined) ?? null;
    },
  };
}
