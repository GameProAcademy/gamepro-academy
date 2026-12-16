import { randomBytes } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Locale, StudentListQuery, StudentPatch } from '@gamepro/shared';

export interface StudentRow {
  id: string;
  email: string;
  display_name: string | null;
  preferred_locale: string | null;
  created_at: string;
  email_confirmed_at: string | null;
  last_login_at: string | null;
  last_login_ip: string | null;
  signup_ip: string | null;
  login_count: number;
  status: 'active' | 'inactive';
  roles: string[];
  courses: number;
  completed_courses: number;
  avg_percent: number;
  last_activity_at: string | null;
}

export interface StudentsRepo {
  list(q: StudentListQuery): Promise<{ students: StudentRow[]; total: number }>;
  stats(): Promise<Record<string, number>>;
  detail(id: string): Promise<Record<string, unknown> | null>;
  emailOf(id: string): Promise<string | null>;
  /**
   * Creates a confirmed account with a random password that is never returned or stored by us
   * (the student sets their own through "forgot password"). No e-mail is sent here.
   * 'exists' when the e-mail is taken.
   */
  create(input: {
    email: string;
    display_name: string;
    locale: Locale;
    created_by: string;
    note?: string;
  }): Promise<{ id: string } | 'exists'>;
  update(id: string, patch: StudentPatch): Promise<boolean>;
  /** Bans/unbans in Supabase Auth and records the status (inactive also drops sessions). */
  setStatus(
    id: string,
    status: 'active' | 'inactive',
    reason: string | null,
    actor: string,
  ): Promise<void>;
  /** Sends the existing password e-mail (same template as "forgot password"). */
  sendAccessEmail(email: string, redirectTo: string): Promise<void>;
  enroll(id: string, courseId: string): Promise<void>;
  revokeEnrollment(id: string, courseId: string): Promise<boolean>;
  /** Clears lesson progress of one course (quiz attempts and certificates are kept). */
  resetProgress(id: string, courseId: string): Promise<number>;
  recordSignup(email: string, ip: string | null, userAgent: string | null): Promise<void>;
}

export function supabaseStudentsRepo(db: SupabaseClient): StudentsRepo {
  return {
    async list(q) {
      const { data, error } = await db.rpc('admin_list_students', {
        p_q: q.q ?? null,
        p_status: q.status ?? null,
        p_sort: q.sort,
        p_limit: q.per_page,
        p_offset: (q.page - 1) * q.per_page,
      });
      if (error) throw error;
      const rows = (data ?? []) as (StudentRow & { total_count: number })[];
      return {
        total: Number(rows[0]?.total_count ?? 0),
        students: rows.map(({ total_count: _t, ...r }) => r),
      };
    },
    async stats() {
      const { data, error } = await db.rpc('admin_student_stats');
      if (error) throw error;
      return data as Record<string, number>;
    },
    async detail(id) {
      const { data, error } = await db.rpc('admin_student_detail', { p_user_id: id });
      if (error) throw error;
      return (data as Record<string, unknown> | null) ?? null;
    },
    async emailOf(id) {
      const { data, error } = await db.auth.admin.getUserById(id);
      if (error || !data.user) return null;
      return data.user.email ?? null;
    },
    async create({ email, display_name, locale, created_by, note }) {
      const { data, error } = await db.auth.admin.createUser({
        email,
        password: randomBytes(24).toString('base64url'),
        email_confirm: true,
        user_metadata: { display_name, locale },
      });
      if (error) {
        const code = (error as { code?: string }).code;
        if (code === 'email_exists' || /already/i.test(error.message)) return 'exists';
        throw error;
      }
      const id = data.user.id;
      const { error: e2 } = await db
        .from('student_admin')
        .upsert(
          { user_id: id, created_by, signup_ip_source: 'admin', note: note || null },
          { onConflict: 'user_id' },
        );
      if (e2) throw e2;
      return { id };
    },
    async update(id, patch) {
      const profile: Record<string, unknown> = {};
      if (patch.display_name !== undefined) profile.display_name = patch.display_name;
      if (patch.locale !== undefined) profile.preferred_locale = patch.locale;
      if (Object.keys(profile).length) {
        const { data, error } = await db.from('profiles').update(profile).eq('id', id).select('id');
        if (error) throw error;
        if ((data ?? []).length === 0) return false;
      }
      if (patch.note !== undefined) {
        const { error } = await db
          .from('student_admin')
          .upsert(
            { user_id: id, note: patch.note || null, updated_at: new Date().toISOString() },
            { onConflict: 'user_id' },
          );
        if (error) throw error;
      }
      return true;
    },
    async setStatus(id, status, reason, actor) {
      const { error } = await db.auth.admin.updateUserById(id, {
        ban_duration: status === 'inactive' ? '876000h' : 'none',
      });
      if (error) throw error;
      const { error: e2 } = await db.rpc('admin_set_student_status', {
        p_user_id: id,
        p_status: status,
        p_reason: reason,
        p_actor: actor,
      });
      if (e2) throw e2;
    },
    async sendAccessEmail(email, redirectTo) {
      const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) throw error;
    },
    async enroll(id, courseId) {
      const { data, error } = await db
        .from('enrollments')
        .select('status')
        .eq('user_id', id)
        .eq('course_id', courseId)
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        const { error: e } = await db
          .from('enrollments')
          .insert({ user_id: id, course_id: courseId, status: 'active' });
        if (e) throw e;
      } else if ((data as { status: string }).status === 'revoked') {
        const { error: e } = await db
          .from('enrollments')
          .update({ status: 'active' })
          .eq('user_id', id)
          .eq('course_id', courseId);
        if (e) throw e;
      }
    },
    async revokeEnrollment(id, courseId) {
      const { data, error } = await db
        .from('enrollments')
        .update({ status: 'revoked' })
        .eq('user_id', id)
        .eq('course_id', courseId)
        .select('user_id');
      if (error) throw error;
      return (data ?? []).length > 0;
    },
    async resetProgress(id, courseId) {
      const { data: lessons, error } = await db
        .from('lessons')
        .select('id, modules!inner(course_id)')
        .eq('modules.course_id', courseId);
      if (error) throw error;
      const ids = (lessons ?? []).map((l) => (l as { id: string }).id);
      if (ids.length === 0) return 0;
      const { data, error: e2 } = await db
        .from('lesson_progress')
        .delete()
        .eq('user_id', id)
        .in('lesson_id', ids)
        .select('lesson_id');
      if (e2) throw e2;
      const { error: e3 } = await db
        .from('enrollments')
        .update({ completed_at: null, last_lesson_id: null })
        .eq('user_id', id)
        .eq('course_id', courseId)
        .neq('status', 'revoked');
      if (e3) throw e3;
      const { error: e4 } = await db
        .from('enrollments')
        .update({ status: 'active' })
        .eq('user_id', id)
        .eq('course_id', courseId)
        .eq('status', 'completed');
      if (e4) throw e4;
      return (data ?? []).length;
    },
    async recordSignup(email, ip, userAgent) {
      const { error } = await db.rpc('admin_record_signup', {
        p_email: email,
        p_ip: ip,
        p_user_agent: userAgent,
      });
      if (error) throw error;
    },
  };
}
