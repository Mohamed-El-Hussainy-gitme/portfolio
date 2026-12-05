'use client';

/**
 * AdminLayout — مُعاد كتابته بالكامل
 *
 * التغييرات عن النسخة القديمة:
 * 1. يستخدم useAuth() من AuthContext بدل useEffect متفرق لكل render
 * 2. QueryClient مشترك مع staleTime + gcTime محددان
 * 3. RequireAdmin component منفصل وواضح
 */

import React from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import AdminSidebar from './AdminSidebar';

// ─── Shared QueryClient ───────────────────────────────────────────────────────
// مثيل واحد مشترك بين كل صفحات الأدمن — لا يُعاد إنشاؤه عند كل render
const adminQueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,  // 5 دقائق قبل إعادة الجلب
      gcTime: 1000 * 60 * 10,    // 10 دقائق قبل حذف الـ cache
      retry: 1,
    },
  },
});

// ─── RequireAdmin ─────────────────────────────────────────────────────────────
function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { loading, isAuthenticated, isAdmin, signOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  React.useEffect(() => {
    if (!loading && !isAuthenticated && pathname !== '/admin/login') {
      router.replace('/admin/login');
    }
  }, [loading, isAuthenticated, pathname, router]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="max-w-md w-full bg-white border border-border rounded-2xl p-6 text-center space-y-4 shadow-sm">
          <h2 className="text-lg font-bold text-obsidian">غير مصرح بالوصول</h2>
          <p className="text-sm text-slate-600">
            هذا الحساب غير مدرج ضمن قائمة المشرفين المصرّح لهم بإدارة المحتوى.
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void signOut()}
              className="px-4 py-2 rounded-xl bg-cobalt text-white text-sm font-semibold hover:bg-blue-700"
            >
              تسجيل الخروج
            </button>
            <a
              href="/"
              className="px-4 py-2 rounded-xl border border-border text-sm font-semibold text-obsidian hover:bg-slate-50"
            >
              العودة للموقع
            </a>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

// ─── AdminLayout ──────────────────────────────────────────────────────────────

interface AdminLayoutProps {
  children: React.ReactNode;
}

export default function AdminLayout({ children }: AdminLayoutProps) {
  const pathname = usePathname();
  const isLoginPage = pathname === '/admin/login';

  if (isLoginPage) {
    return (
      <QueryClientProvider client={adminQueryClient}>
        {children}
      </QueryClientProvider>
    );
  }

  return (
    <QueryClientProvider client={adminQueryClient}>
      <RequireAdmin>
        <div className="flex h-screen bg-background">
          <AdminSidebar />
          <main className="flex-1 overflow-auto">
            {children}
          </main>
        </div>
      </RequireAdmin>
    </QueryClientProvider>
  );
}
