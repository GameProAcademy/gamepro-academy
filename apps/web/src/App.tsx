import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Layout } from './components/Layout';
import { Spinner } from './components/ui';
import { AuthProvider } from './lib/auth';
import { supabase } from './lib/supabase';
import { HomePage } from './pages/HomePage';
import { CatalogPage } from './pages/CatalogPage';
import { CoursePage } from './pages/CoursePage';
import { ForgotPasswordPage, LoginPage, ResetPasswordPage, SignupPage } from './pages/AuthPages';

// Code splitting: player and admin are loaded on demand.
const LearnPage = lazy(() => import('./pages/LearnPage').then((m) => ({ default: m.LearnPage })));
const VerifyPage = lazy(() =>
  import('./pages/VerifyPage').then((m) => ({ default: m.VerifyPage })),
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })),
);
const AdminLayout = lazy(() =>
  import('./pages/admin/AdminLayout').then((m) => ({ default: m.AdminLayout })),
);
const AdminDashboard = lazy(() =>
  import('./pages/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard })),
);
const AdminCourses = lazy(() =>
  import('./pages/admin/AdminCourses').then((m) => ({ default: m.AdminCourses })),
);
const AdminCourseEditor = lazy(() =>
  import('./pages/admin/AdminCourseEditor').then((m) => ({ default: m.AdminCourseEditor })),
);

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } },
});

function NotFound() {
  const { t } = useTranslation();
  return <p className="text-white/60">{t('not_found')}</p>;
}

export function App() {
  const { t } = useTranslation();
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
          <Layout>
            <Suspense fallback={<Spinner label={t('loading')} />}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/courses" element={<CatalogPage />} />
                <Route path="/courses/:slug" element={<CoursePage />} />
                <Route path="/learn/:slug" element={<LearnPage />} />
                <Route path="/learn/:slug/:lessonId" element={<LearnPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/signup" element={<SignupPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/verify/:code" element={<VerifyPage />} />
                <Route path="/admin" element={<AdminLayout />}>
                  <Route index element={<AdminDashboard />} />
                  <Route path="courses" element={<AdminCourses />} />
                  <Route path="courses/:id" element={<AdminCourseEditor />} />
                </Route>
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </Layout>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
