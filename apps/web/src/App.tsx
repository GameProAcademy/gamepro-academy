import { Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Layout } from './components/Layout';
import { RouteErrorBoundary } from './components/RouteErrorBoundary';
import { lazyPage, reloadOnceForNewBuild } from './lib/lazyPage';
import { Spinner } from './components/ui';
import { AuthProvider, useAuth } from './lib/auth';
import { supabase } from './lib/supabase';
import { HomePage } from './pages/HomePage';
import { CatalogPage } from './pages/CatalogPage';
import { CoursePage } from './pages/CoursePage';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
  SignupPage,
} from './pages/AuthPages';

// Code splitting: player and admin are loaded on demand.
const LearnPage = lazyPage(() =>
  import('./pages/LearnPage').then((m) => ({ default: m.LearnPage })),
);
const VerifyPage = lazyPage(() =>
  import('./pages/VerifyPage').then((m) => ({ default: m.VerifyPage })),
);
const ProfilePage = lazyPage(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })),
);
const AdminLayout = lazyPage(() =>
  import('./pages/admin/AdminLayout').then((m) => ({ default: m.AdminLayout })),
);
const AdminDashboard = lazyPage(() =>
  import('./pages/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard })),
);
const AdminCourses = lazyPage(() =>
  import('./pages/admin/AdminCourses').then((m) => ({ default: m.AdminCourses })),
);
const AdminTracks = lazyPage(() =>
  import('./pages/admin/AdminTracks').then((m) => ({ default: m.AdminTracks })),
);
const AdminStudents = lazyPage(() =>
  import('./pages/admin/AdminStudents').then((m) => ({ default: m.AdminStudents })),
);
const AdminStudentDetail = lazyPage(() =>
  import('./pages/admin/AdminStudents').then((m) => ({ default: m.AdminStudentDetail })),
);
const AdminQuizzes = lazyPage(() =>
  import('./pages/admin/AdminQuizzes').then((m) => ({ default: m.AdminQuizzes })),
);
const AdminQuizEdit = lazyPage(() =>
  import('./pages/admin/AdminQuizzes').then((m) => ({ default: m.AdminQuizEdit })),
);
const AdminPages = lazyPage(() =>
  import('./pages/admin/AdminPages').then((m) => ({ default: m.AdminPages })),
);
const AdminPageEditor = lazyPage(() =>
  import('./pages/admin/AdminPageEditor').then((m) => ({ default: m.AdminPageEditor })),
);
const PublicPage = lazyPage(() =>
  import('./pages/PublicPage').then((m) => ({ default: m.PublicPage })),
);
const AdminCourseEditor = lazyPage(() =>
  import('./pages/admin/AdminCourseEditor').then((m) => ({ default: m.AdminCourseEditor })),
);

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } },
});

function RequireSession({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAuth();
  const { pathname } = useLocation();
  const { t } = useTranslation();
  if (loading) return <Spinner label={t('loading')} />;
  if (!session) return <Navigate to={`/login?next=${encodeURIComponent(pathname)}`} replace />;
  return <>{children}</>;
}

function NotFound() {
  const { t } = useTranslation();
  return <p className="text-white/60">{t('not_found')}</p>;
}

export function App() {
  if (!supabase) {
    return (
      <p className="p-8 text-red-300">
        Configuração ausente: VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY.
      </p>
    );
  }
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Auth screens are full-page (CS2 PRO layout): no site header/footer. */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="*" element={<SiteRoutes />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

/** New page → start at the top (the router keeps the old scroll position otherwise). */
function useScrollToTopOnNavigate(pathname: string) {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
}

function SiteRoutes() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  useScrollToTopOnNavigate(pathname);
  useEffect(() => {
    // Vite fires this when a preloaded file of an older build is gone (new deploy).
    const onPreloadError = (e: Event) => {
      if (reloadOnceForNewBuild()) e.preventDefault();
    };
    window.addEventListener('vite:preloadError', onPreloadError);
    return () => window.removeEventListener('vite:preloadError', onPreloadError);
  }, []);
  return (
    <Layout>
      <RouteErrorBoundary resetKey={pathname}>
        <Suspense fallback={<Spinner label={t('loading')} />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/courses" element={<CatalogPage />} />
            <Route
              path="/my-courses"
              element={
                <RequireSession>
                  <CatalogPage mine />
                </RequireSession>
              }
            />
            <Route path="/courses/:slug" element={<CoursePage />} />
            <Route path="/learn/:slug" element={<LearnPage />} />
            <Route path="/learn/:slug/:lessonId" element={<LearnPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/verify/:code" element={<VerifyPage />} />
            <Route path="/p/:slug" element={<PublicPage />} />
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<AdminDashboard />} />
              <Route path="courses" element={<AdminCourses />} />
              <Route path="courses/:id" element={<AdminCourseEditor />} />
              <Route path="tracks" element={<AdminTracks />} />
              <Route path="quizzes" element={<AdminQuizzes />} />
              <Route path="quizzes/:lessonId" element={<AdminQuizEdit />} />
              <Route path="students" element={<AdminStudents />} />
              <Route path="students/:id" element={<AdminStudentDetail />} />
              <Route path="pages" element={<AdminPages />} />
              <Route path="pages/:id" element={<AdminPageEditor />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </RouteErrorBoundary>
    </Layout>
  );
}
