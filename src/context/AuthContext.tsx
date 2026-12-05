'use client';

/**
 * AuthContext — مصدر واحد لحالة المصادقة في كامل التطبيق
 *
 * بدلاً من استدعاء supabase.auth.getSession() في كل component،
 * هذا الـ context يستمع لـ onAuthStateChange مرة واحدة فقط،
 * وكل component يقرأ منه مباشرة.
 */

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

// ─── Types ──────────────────────────────────────────────────────────────────

interface AuthState {
  /** null = لم يُحدَّد بعد (جاري التحقق)، undefined = لا يوجد مستخدم */
  user: User | null | undefined;
  session: Session | null | undefined;
  /** true طالما لم يتم التحقق من الجلسة بعد */
  loading: boolean;
  /** هل المستخدم مسجّل دخول فعلاً */
  isAuthenticated: boolean;
  /** هل الحساب مدرج في قائمة المشرفين المسموح لهم */
  isAdmin: boolean;
  /** تسجيل الخروج */
  signOut: () => Promise<void>;
}

// ─── Context ─────────────────────────────────────────────────────────────────

const AuthContext = createContext<AuthState | null>(null);

async function checkIsAdmin(userId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('admin_users')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    // Allow fallback if 021_admin_users.sql has not been applied yet.
    if (
      error.code === '42P01' ||
      error.code === 'PGRST205' ||
      error.message?.toLowerCase().includes('admin_users')
    ) {
      return true;
    }
    return false;
  }

  return Boolean(data?.user_id);
}

// ─── Provider ────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const syncSession = async (nextSession: Session | null) => {
      if (!active) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);

      if (!nextSession?.user) {
        setIsAdmin(false);
        setLoading(false);
        return;
      }

      setLoading(true);
      const allowed = await checkIsAdmin(nextSession.user.id);
      if (!active) return;
      setIsAdmin(allowed);
      setLoading(false);
    };

    // جلب الجلسة الحالية فور التحميل
    supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
      void syncSession(currentSession);
    });

    // الاستماع لأي تغيير في حالة المصادقة (login, logout, token refresh)
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      void syncSession(nextSession);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  const value: AuthState = {
    user,
    session,
    loading,
    isAuthenticated: !!session,
    isAdmin,
    signOut,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// ─── Hook ────────────────────────────────────────────────────────────────────

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within <AuthProvider>');
  }
  return ctx;
}
