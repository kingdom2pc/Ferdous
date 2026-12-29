import React, { useState } from 'react';
import { User } from '../types';
import { signInWithPopup, signOut, GoogleAuthProvider } from 'firebase/auth';
import { auth, googleProvider, syncAccountProfile } from '../lib/firebase';
import { setCachedToken } from '../lib/googleDriveBackup';
import {
  ShieldCheck,
  Cloud,
  RefreshCw,
  LogOut,
  Mail,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Smartphone,
} from 'lucide-react';

interface UserManagementProps {
  users: User[];
  setUsers: (users: User[]) => void;
  currentUser: User | null;
}

const UserManagement: React.FC<UserManagementProps> = ({ currentUser }) => {
  const [loadingSwitch, setLoadingSwitch] = useState(false);
  const [loadingLogout, setLoadingLogout] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleSwitchGoogleAccount = async () => {
    if (!auth || !googleProvider) return;
    setLoadingSwitch(true);
    setStatusMessage(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        setCachedToken(credential.accessToken);
        try {
          localStorage.setItem('gdrive_connected', 'true');
        } catch {}
      }
      if (result.user?.email) {
        try {
          localStorage.setItem('google_user_email', result.user.email);
        } catch {}
      }
      if (result.user) {
        await syncAccountProfile(result.user);
      }
      setStatusMessage({
        type: 'success',
        text: `تم التبديل إلى حساب Google (${result.user?.email || ''}) بنجاح وجاري تحميل بياناته.`,
      });
    } catch (err: any) {
      const code = String(err?.code || '');
      const msg = String(err?.message || '');
      if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setStatusMessage({
          type: 'error',
          text: `النطاق (${host}) غير مضاف في النطاقات المصرح بها (Authorized Domains) داخل Firebase Authentication.`,
        });
      } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setStatusMessage({
          type: 'error',
          text: msg || 'تعذر تبديل حساب Google. يرجى المحاولة مرة أخرى.',
        });
      }
    } finally {
      setLoadingSwitch(false);
    }
  };

  const handleSignOut = async () => {
    setLoadingLogout(true);
    try {
      setCachedToken(null);
      try {
        localStorage.removeItem('google_user_email');
        localStorage.removeItem('gdrive_connected');
        localStorage.removeItem('repair_shop_user');
      } catch {}
      if (auth) {
        await signOut(auth);
      }
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'حدث خطأ أثناء تسجيل الخروج.',
      });
      setLoadingLogout(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl border border-gray-100 dark:border-slate-700 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-extrabold text-gray-900 dark:text-white flex items-center gap-2">
            <ShieldCheck size={22} className="text-emerald-500" />
            حساب Google المتصل بالنظام
          </h3>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            تم إلغاء الدخول المحلي بالكامل — جميع بيانات المشروع مرتبطة ومحفوظة داخل حساب Google الحالي فقط.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold border border-emerald-200 dark:border-emerald-800/50 self-start sm:self-center">
          <CheckCircle2 size={14} />
          متصل ومؤمّن بـ Google
        </span>
      </div>

      {statusMessage && (
        <div
          className={`p-4 rounded-2xl text-sm font-bold flex items-center gap-3 border ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/40'
              : 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/40'
          }`}
        >
          {statusMessage.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Active Google Account Profile Card */}
      {currentUser && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl p-6 border border-gray-200 dark:border-slate-700 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
            {currentUser.photoURL ? (
              <img
                src={currentUser.photoURL}
                alt={currentUser.name}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-2xl object-cover shadow-md ring-2 ring-primary-500/20 shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary-500 to-indigo-600 text-white font-black text-2xl flex items-center justify-center shadow-md shrink-0">
                {currentUser.name.charAt(0)}
              </div>
            )}

            <div className="flex-1 min-w-0">
              <h4 className="text-xl font-black text-gray-900 dark:text-white truncate">{currentUser.name}</h4>
              <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400 mt-1">
                <Mail size={14} className="shrink-0" />
                <span className="font-mono truncate" dir="ltr">
                  {currentUser.email || currentUser.username}
                </span>
              </div>
              <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-primary-600 dark:text-primary-400 bg-primary-50 dark:bg-primary-950/40 px-2.5 py-1 rounded-lg">
                مالك الحساب — صلاحيات كاملة
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-4 border-t border-gray-100 dark:border-slate-700">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-700/70">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-800 dark:text-white mb-1">
                <Cloud size={16} className="text-primary-500" />
                تخزين خاص بالحساب
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                التذاكر، العملاء، وإعدادات المركز محفوظة سحابياً تحت معرّف حسابك الخاص في Google فقط.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-700/70">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-800 dark:text-white mb-1">
                <Smartphone size={16} className="text-emerald-500" />
                مزامنة فورية عبر الأجهزة
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                عند تسجيل الدخول بنفس حساب Google من أي جهاز آخر تظهر جميع بياناتك تلقائياً.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-700/70">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-800 dark:text-white mb-1">
                <ShieldCheck size={16} className="text-indigo-500" />
                عزل كامل للبيانات
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                كل حساب Google له مساحة بيانات مستقلة تماماً ولا يمكن لأي مستخدم آخر الاطلاع عليها.
              </p>
            </div>
          </div>

          {/* Account Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-gray-100 dark:border-slate-700">
            <button
              type="button"
              onClick={handleSwitchGoogleAccount}
              disabled={loadingSwitch || loadingLogout}
              className="flex items-center gap-2 px-5 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-bold text-sm shadow-sm transition-all disabled:opacity-60 cursor-pointer"
            >
              {loadingSwitch ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
              <span>تبديل حساب Google</span>
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              disabled={loadingSwitch || loadingLogout}
              className="flex items-center gap-2 px-5 py-2.5 bg-red-50 hover:bg-red-100 dark:bg-red-950/30 dark:hover:bg-red-900/40 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800/50 rounded-xl font-bold text-sm transition-all disabled:opacity-60 cursor-pointer"
            >
              {loadingLogout ? <Loader2 size={16} className="animate-spin" /> : <LogOut size={16} />}
              <span>تسجيل الخروج</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserManagement;
