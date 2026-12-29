import React, { useState } from 'react';
import { User, StoreSettings } from '../types';
import { APP_LOGO_URL } from '../constants';
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { auth, googleProvider, syncAccountProfile } from '../lib/firebase';
import { setCachedToken } from '../lib/googleDriveBackup';
import { AlertCircle, Cloud, ShieldCheck, Smartphone, Loader2, Copy, Check, ExternalLink } from 'lucide-react';
import firebaseConfig from '../firebase-applet-config.json';

interface LoginProps {
  onLogin: (user: User) => void;
  storeSettings: StoreSettings;
}

const Login: React.FC<LoginProps> = ({ onLogin, storeSettings }) => {
  const [error, setError] = useState('');
  const [unauthorizedDomain, setUnauthorizedDomain] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [loading, setLoading] = useState(false);

  const firebaseProjectId = (firebaseConfig as any)?.projectId || '';
  const authorizedDomainsUrl = firebaseProjectId
    ? `https://console.firebase.google.com/project/${firebaseProjectId}/authentication/settings`
    : 'https://console.firebase.google.com/';

  const handleCopyDomain = async () => {
    if (!unauthorizedDomain) return;
    try {
      await navigator.clipboard.writeText(unauthorizedDomain);
      setCopiedDomain(true);
      setTimeout(() => setCopiedDomain(false), 2500);
    } catch {}
  };

  const handleGoogleLogin = async () => {
    if (!auth || !googleProvider) {
      setError('خدمة المصادقة بحساب Google غير مهيأة حالياً. يرجى تحديث الصفحة والمحاولة مرة أخرى.');
      return;
    }

    try {
      setLoading(true);
      setError('');
      setUnauthorizedDomain(null);

      const result = await signInWithPopup(auth, googleProvider);
      const fbUser = result.user;

      if (!fbUser) {
        setError('لم يتم العثور على بيانات حساب Google. يرجى المحاولة مرة أخرى.');
        return;
      }

      // Cache Google OAuth access token for seamless Google Drive / Contacts / Tasks integration
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        setCachedToken(credential.accessToken);
        try {
          localStorage.setItem('gdrive_connected', 'true');
        } catch {}
      }

      if (fbUser.email) {
        try {
          localStorage.setItem('google_user_email', fbUser.email);
        } catch {}
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('google_account_changed', {
            detail: {
              token: credential?.accessToken || null,
              email: fbUser.email || null,
            },
          })
        );
      }

      // Sync account profile in Firestore under accounts/{uid}
      await syncAccountProfile(fbUser);

      const mappedUser: User = {
        id: fbUser.uid,
        name: fbUser.displayName || fbUser.email?.split('@')[0] || 'مستخدم Google',
        username: fbUser.email || fbUser.uid,
        email: fbUser.email || '',
        photoURL: fbUser.photoURL || undefined,
        role: 'ADMIN',
        isActive: true,
      };

      onLogin(mappedUser);
    } catch (err: any) {
      const code = String(err?.code || '');
      const msg = String(err?.message || '');
      if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setUnauthorizedDomain(host || 'domain');
        setError('هذا النطاق غير مضاف بعد في النطاقات المصرح بها (Authorized Domains) داخل Firebase Authentication.');
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('تم إلغاء نافذة تسجيل الدخول بحساب Google. يمكنك المحاولة مرة أخرى.');
      } else if (code === 'auth/popup-blocked') {
        setError('قام المتصفح بحظر النافذة المنبثقة. يرجى السماح بالنوافذ المنبثقة لهذا الموقع ثم المحاولة مجدداً.');
      } else if (code === 'auth/network-request-failed') {
        setError('تعذر الاتصال بالإنترنت. يرجى التحقق من الشبكة والمحاولة مرة أخرى.');
      } else {
        setError(msg || 'حدث خطأ أثناء تسجيل الدخول بحساب Google.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="app-min-h-screen relative flex items-center justify-center p-4 overflow-hidden bg-slate-50 dark:bg-slate-950 font-sans"
      dir="rtl"
    >
      {/* Background Decor */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-[10%] -left-[10%] w-[40rem] h-[40rem] bg-primary-500/20 dark:bg-primary-500/10 rounded-full blur-[100px] mix-blend-multiply dark:mix-blend-screen animate-pulse-slow"></div>
        <div className="absolute top-[20%] -right-[10%] w-[35rem] h-[35rem] bg-purple-500/20 dark:bg-purple-500/10 rounded-full blur-[100px] mix-blend-multiply dark:mix-blend-screen animate-pulse-slow delay-1000"></div>
        <div className="absolute -bottom-[10%] left-[20%] w-[45rem] h-[45rem] bg-blue-400/20 dark:bg-blue-600/10 rounded-full blur-[100px] mix-blend-multiply dark:mix-blend-screen animate-pulse-slow delay-700"></div>
      </div>

      <div className="w-full max-w-md relative z-10">
        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-2xl rounded-[2.5rem] shadow-2xl border border-white/60 dark:border-slate-700/50 overflow-hidden animate-scale-up">
          {/* Header */}
          <div className="pt-12 pb-6 px-8 text-center">
            <div className="inline-flex items-center justify-center w-28 h-28 rounded-3xl bg-white shadow-xl shadow-primary-500/20 mb-6 transform hover:scale-105 transition-transform duration-300 ring-4 ring-white dark:ring-slate-800 overflow-hidden p-2">
              <img
                src={storeSettings.logo || APP_LOGO_URL}
                alt={storeSettings.name || 'مدير الصيانة الذكي'}
                className="w-full h-full object-contain rounded-2xl"
              />
            </div>
            <h1 className="text-3xl font-black text-slate-800 dark:text-white tracking-tight mb-2">
              {storeSettings.name || 'مركز الصيانة الذكي'}
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm font-semibold">
              نظام إدارة الصيانة المرتبط بحساب Google
            </p>
          </div>

          {/* Google Sign-In Section */}
          <div className="px-8 pb-10 text-center space-y-5">
            {error && (
              <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 text-sm font-bold border border-red-200 dark:border-red-900/40 text-right space-y-3">
                <div className="flex items-start gap-3">
                  <AlertCircle size={20} className="shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
                  <span className="leading-relaxed">{error}</span>
                </div>
                {unauthorizedDomain && (
                  <div className="pt-2 border-t border-red-200/70 dark:border-red-800/50 space-y-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <p className="leading-relaxed">
                      لحل المشكلة أضف النطاق التالي في إعدادات Firebase (Authentication → Settings → Authorized domains):
                    </p>
                    <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-red-200 dark:border-slate-700 rounded-xl px-3 py-2">
                      <code className="text-xs font-mono text-slate-900 dark:text-white truncate" dir="ltr">
                        {unauthorizedDomain}
                      </code>
                      <button
                        type="button"
                        onClick={handleCopyDomain}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold shrink-0 cursor-pointer transition-colors"
                      >
                        {copiedDomain ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                        <span>{copiedDomain ? 'تم النسخ' : 'نسخ النطاق'}</span>
                      </button>
                    </div>
                    <a
                      href={authorizedDomainsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold transition-colors"
                    >
                      <ExternalLink size={15} />
                      <span>فتح صفحة النطاقات المصرح بها في Firebase</span>
                    </a>
                  </div>
                )}
              </div>
            )}

            <div className="bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 rounded-2xl p-4 text-right space-y-2.5">
              <div className="flex items-center gap-2.5 text-slate-700 dark:text-slate-200 text-xs font-bold">
                <Cloud size={16} className="text-primary-600 dark:text-primary-400 shrink-0" />
                <span>حفظ ومزامنة جميع التذاكر والعملاء والإعدادات داخل حسابك</span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-700 dark:text-slate-200 text-xs font-bold">
                <Smartphone size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>افتح بياناتك من الكمبيوتر أو iPad أو الجوال بنفس الحساب</span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-700 dark:text-slate-200 text-xs font-bold">
                <ShieldCheck size={16} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>بياناتك معزولة ومحمية بالكامل ولا يمكن الوصول لها إلا بحسابك</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading}
              className="w-full flex items-center justify-center gap-3 py-4 px-5 bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white rounded-2xl font-extrabold text-base shadow-lg border border-slate-200 dark:border-slate-600 transform transition-all hover:scale-[1.01] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 size={22} className="animate-spin text-primary-600" />
                  <span>جاري تسجيل الدخول بحساب Google...</span>
                </>
              ) : (
                <>
                  <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden="true" className="shrink-0">
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                  <span>تسجيل الدخول بحساب Google</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="mt-6 text-center">
          <div className="inline-flex items-center justify-center gap-2 text-slate-500 dark:text-slate-400 text-xs font-semibold bg-white/60 dark:bg-slate-900/60 px-4 py-2 rounded-full backdrop-blur-md border border-slate-200/70 dark:border-slate-800 shadow-sm">
            <ShieldCheck size={14} className="text-emerald-500" />
            <span>دخول حصري بحساب Google — جميع البيانات محفوظة في حسابك</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
