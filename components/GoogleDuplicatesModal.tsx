import React, { useState } from 'react';
import {
  Users,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Sparkles,
  Phone,
  Mail,
  MapPin,
  X,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import {
  scanGoogleContactsForDuplicates,
  cleanGoogleContactsDuplicates,
  GoogleDuplicateGroup,
} from '../lib/googlePeopleSync';

interface GoogleDuplicatesModalProps {
  isOpen: boolean;
  onClose: () => void;
  token: string | null;
  googleEmail: string | null;
  onEnsureToken: () => Promise<string | null>;
  onDuplicatesCleaned?: (deletedCount: number) => void;
}

export const GoogleDuplicatesModal: React.FC<GoogleDuplicatesModalProps> = ({
  isOpen,
  onClose,
  token,
  googleEmail,
  onEnsureToken,
  onDuplicatesCleaned,
}) => {
  const [isScanning, setIsScanning] = useState(false);
  const [hasScanned, setHasScanned] = useState(false);
  const [scanResult, setScanResult] = useState<{
    totalContacts: number;
    duplicateGroups: GoogleDuplicateGroup[];
    totalDuplicatesCount: number;
  } | null>(null);

  const [isCleaning, setIsCleaning] = useState(false);
  const [cleaningProgress, setCleaningProgress] = useState({ current: 0, total: 0 });
  const [cleaningCompleteResult, setCleaningCompleteResult] = useState<{
    deletedCount: number;
    failedCount: number;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleStartScan = async () => {
    setErrorMessage(null);
    setCleaningCompleteResult(null);
    setIsScanning(true);

    try {
      let activeToken = token;
      if (!activeToken) {
        activeToken = await onEnsureToken();
      }

      if (!activeToken) {
        setErrorMessage('يرجى تسجيل الدخول بحساب Google أولاً لمتابعة الفحص.');
        setIsScanning(false);
        return;
      }

      const result = await scanGoogleContactsForDuplicates(activeToken);
      setScanResult(result);
      setHasScanned(true);
    } catch (err: any) {
      console.error('Scan error:', err);
      setErrorMessage(err.message || 'حدث خطأ أثناء فحص جهات الاتصال في Google');
    } finally {
      setIsScanning(false);
    }
  };

  const handleCleanAllDuplicates = async () => {
    if (!scanResult || scanResult.duplicateGroups.length === 0) return;

    const confirmed = window.confirm(
      `هل أنت متأكد من رغبتك في حذف ${scanResult.totalDuplicatesCount} جهة اتصال مكررة من حساب Google الخاص بك؟\nسيتم الإبقاء على جهة اتصال واحدة رئيسية لكل رقم هاتف.`
    );
    if (!confirmed) return;

    setErrorMessage(null);
    setIsCleaning(true);
    setCleaningProgress({ current: 0, total: scanResult.totalDuplicatesCount });

    try {
      let activeToken = token;
      if (!activeToken) {
        activeToken = await onEnsureToken();
      }
      if (!activeToken) {
        setErrorMessage('لم يتم العثور على رمز اتصال صالح لـ Google');
        setIsCleaning(false);
        return;
      }

      const res = await cleanGoogleContactsDuplicates(
        activeToken,
        scanResult.duplicateGroups,
        (current, total) => {
          setCleaningProgress({ current, total });
        }
      );

      setCleaningCompleteResult(res);
      if (onDuplicatesCleaned) {
        onDuplicatesCleaned(res.deletedCount);
      }

      // Re-scan to show fresh zero state
      const freshResult = await scanGoogleContactsForDuplicates(activeToken);
      setScanResult(freshResult);
    } catch (err: any) {
      console.error('Clean error:', err);
      setErrorMessage(err.message || 'حدث خطأ أثناء تنظيف المكررات');
    } finally {
      setIsCleaning(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in" dir="rtl">
      <div className="bg-white dark:bg-slate-900 w-full max-w-3xl rounded-3xl shadow-2xl border border-gray-100 dark:border-slate-800 flex flex-col max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="p-6 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-red-500/10 via-amber-500/10 to-transparent">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-red-500 to-rose-600 text-white flex items-center justify-center shadow-lg shadow-red-500/20">
              <Trash2 size={24} />
            </div>
            <div>
              <h3 className="text-xl font-black text-gray-900 dark:text-white flex items-center gap-2">
                فحص ومسح المكرر في جهات اتصال Google
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 font-bold">
                  Google Sync
                </span>
              </h3>
              <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">
                  {googleEmail ? `حساب الدخول الرئيسي: ${googleEmail}` : 'كشف وإزالة النسخ المتكررة لنفس رقم الهاتف في Google'}
                </p>
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isScanning || isCleaning}
            className="w-10 h-10 rounded-full bg-gray-100 dark:bg-slate-800 text-gray-500 hover:text-gray-800 dark:hover:text-white hover:bg-gray-200 transition-colors flex items-center justify-center"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {errorMessage && (
            <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 p-4 rounded-2xl flex items-start gap-3 text-red-700 dark:text-red-300 text-xs leading-relaxed">
              <AlertTriangle size={18} className="shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {cleaningCompleteResult && (
            <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 p-5 rounded-2xl flex items-center gap-4 text-emerald-800 dark:text-emerald-300">
              <div className="w-12 h-12 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0">
                <CheckCircle2 size={24} />
              </div>
              <div className="flex-1 text-sm">
                <div className="font-bold text-base">اكتملت عملية تنظيف حساب Google بنجاح!</div>
                <div className="text-xs text-emerald-700 dark:text-emerald-400 mt-1">
                  تم حذف <strong className="font-black text-emerald-800 dark:text-white">{cleaningCompleteResult.deletedCount}</strong> جهة اتصال مكررة، وتم الحفاظ على جهة الاتصال الرئيسية المحدثة لكل رقم.
                </div>
              </div>
            </div>
          )}

          {/* Intro state before scan */}
          {!hasScanned && !isScanning && (
            <div className="text-center py-8 px-4 space-y-5">
              <div className="w-20 h-20 mx-auto rounded-3xl bg-amber-50 dark:bg-amber-950/30 text-amber-600 flex items-center justify-center shadow-inner">
                <Sparkles size={36} />
              </div>
              <div className="max-w-md mx-auto space-y-2">
                <h4 className="text-lg font-bold text-gray-900 dark:text-white">
                  فحص ذكي لجهات اتصال Google المكررة
                </h4>
                <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                  يقوم هذا الفحص بالاتصال بحساب Google ومراجعة جهات اتصالك، ومطابقة أرقام الهواتف (بما يشمل صيغ أرقام الجوال السعودية والصيغ الدولية)، والتعرف على أي رقم هاتف مسجل في أكثر من جهة اتصال لإتاحة حذف المكررات بنقرة واحدة.
                </p>
              </div>

              <div className="pt-2">
                <button
                  onClick={handleStartScan}
                  className="inline-flex items-center gap-2 bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 text-white font-bold px-8 py-3.5 rounded-2xl text-sm shadow-xl shadow-red-500/25 transition-all hover:scale-105 active:scale-95"
                >
                  <Zap size={18} />
                  بدء فحص المكررات الآن
                </button>
              </div>
            </div>
          )}

          {/* Scanning Progress State */}
          {isScanning && (
            <div className="text-center py-12 px-4 space-y-4">
              <RefreshCw size={40} className="mx-auto text-primary-500 animate-spin" />
              <h4 className="text-base font-bold text-gray-800 dark:text-white">
                جاري فحص وتدقيق جهات اتصال Google...
              </h4>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                يتم استرداد جهات الاتصال ومقارنة الأرقام لمنع أي تكرار
              </p>
            </div>
          )}

          {/* Scanned Results */}
          {hasScanned && !isScanning && scanResult && (
            <div className="space-y-6">
              {/* Metrics Header */}
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-gray-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-gray-100 dark:border-slate-800 text-center">
                  <span className="text-[11px] font-bold text-gray-400 block">إجمالي جهات الاتصال</span>
                  <span className="text-xl font-black text-gray-800 dark:text-white font-mono mt-0.5 block">
                    {scanResult.totalContacts}
                  </span>
                </div>
                <div className="bg-gray-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-gray-100 dark:border-slate-800 text-center">
                  <span className="text-[11px] font-bold text-gray-400 block">أرقام هواتف مكررة</span>
                  <span className="text-xl font-black text-amber-600 dark:text-amber-400 font-mono mt-0.5 block">
                    {scanResult.duplicateGroups.length}
                  </span>
                </div>
                <div className="bg-red-50 dark:bg-red-950/30 p-4 rounded-2xl border border-red-100 dark:border-red-900/40 text-center">
                  <span className="text-[11px] font-bold text-red-500 block">نسخ مكررة للحذف</span>
                  <span className="text-xl font-black text-red-600 dark:text-red-400 font-mono mt-0.5 block">
                    {scanResult.totalDuplicatesCount}
                  </span>
                </div>
              </div>

              {/* Zero Duplicates State */}
              {scanResult.duplicateGroups.length === 0 ? (
                <div className="text-center py-8 px-4 space-y-3 bg-emerald-50/50 dark:bg-emerald-950/20 rounded-3xl border border-emerald-100 dark:border-emerald-900/30">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500 text-white flex items-center justify-center">
                    <ShieldCheck size={28} />
                  </div>
                  <h4 className="text-base font-bold text-emerald-800 dark:text-emerald-300">
                    رائع! لا توجد جهات اتصال مكررة في حساب Google
                  </h4>
                  <p className="text-xs text-emerald-700/80 dark:text-emerald-400/80 max-w-md mx-auto">
                    جميع جهات الاتصال المفحوصة ({scanResult.totalContacts}) مرتبطة بأرقام هواتف فريدة وغير مكررة.
                  </p>
                  <div className="pt-2">
                    <button
                      onClick={handleStartScan}
                      className="text-xs text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 inline-flex items-center gap-1 font-bold underline"
                    >
                      <RefreshCw size={12} />
                      إعادة الفحص الآن
                    </button>
                  </div>
                </div>
              ) : (
                /* Has Duplicates State */
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h5 className="text-sm font-bold text-gray-800 dark:text-white flex items-center gap-2">
                      <span>الأرقام وجهات الاتصال المتكررة</span>
                      <span className="text-xs font-normal text-gray-500">
                        (سيتم الإبقاء على البطاقة الخضراء وحذف البطاقات الحمراء)
                      </span>
                    </h5>
                    <button
                      onClick={handleStartScan}
                      disabled={isCleaning}
                      className="text-xs text-primary-600 dark:text-primary-400 hover:underline flex items-center gap-1 font-bold"
                    >
                      <RefreshCw size={12} />
                      تحديث الفحص
                    </button>
                  </div>

                  <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                    {scanResult.duplicateGroups.map((group, idx) => {
                      const keepName =
                        group.keepContact.names?.[0]?.displayName ||
                        group.keepContact.names?.[0]?.givenName ||
                        'جهة اتصال بدون اسم';
                      const keepEmail = group.keepContact.emailAddresses?.[0]?.value;
                      const keepAddr = group.keepContact.addresses?.[0]?.streetAddress;

                      return (
                        <div
                          key={group.phoneKey || idx}
                          className="bg-gray-50 dark:bg-slate-800/80 p-4 rounded-2xl border border-gray-200/70 dark:border-slate-700/70 space-y-3"
                        >
                          {/* Group Phone Header */}
                          <div className="flex items-center justify-between border-b border-gray-200/50 dark:border-slate-700/50 pb-2">
                            <div className="flex items-center gap-2">
                              <Phone size={14} className="text-primary-500" />
                              <span className="font-mono font-bold text-sm text-gray-900 dark:text-white" dir="ltr">
                                {group.displayPhone}
                              </span>
                            </div>
                            <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-lg">
                              {group.contacts.length} جهات اتصال بنفس الرقم
                            </span>
                          </div>

                          {/* Contact to Keep */}
                          <div className="bg-emerald-50 dark:bg-emerald-950/30 p-3 rounded-xl border border-emerald-200 dark:border-emerald-800/40 flex items-start justify-between">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="text-[10px] font-black bg-emerald-600 text-white px-2 py-0.5 rounded-md">
                                  سيتم الإبقاء عليها
                                </span>
                                <span className="text-xs font-bold text-emerald-950 dark:text-emerald-200">
                                  {keepName}
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-emerald-800/70 dark:text-emerald-400/80">
                                {keepEmail && (
                                  <span className="flex items-center gap-1">
                                    <Mail size={11} /> {keepEmail}
                                  </span>
                                )}
                                {keepAddr && (
                                  <span className="flex items-center gap-1">
                                    <MapPin size={11} /> {keepAddr}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Redundant Contacts to Delete */}
                          <div className="space-y-1.5 pt-1">
                            <span className="text-[10px] font-bold text-red-500 block">
                              النسخ المكررة المراد حذفها من Google ({group.redundantDuplicates.length}):
                            </span>
                            {group.redundantDuplicates.map((dup, dIdx) => {
                              const dupName =
                                dup.names?.[0]?.displayName ||
                                dup.names?.[0]?.givenName ||
                                'نسخة مكررة بدون اسم';
                              return (
                                <div
                                  key={dup.resourceName || dIdx}
                                  className="flex items-center justify-between text-xs bg-red-50/50 dark:bg-red-950/20 px-3 py-2 rounded-xl border border-red-100 dark:border-red-900/30 text-red-700 dark:text-red-300"
                                >
                                  <span className="font-medium">{dupName}</span>
                                  <span className="text-[10px] font-bold text-red-500 flex items-center gap-1">
                                    <Trash2 size={12} /> سيتم مسحه
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Cleaning in progress indicator */}
          {isCleaning && (
            <div className="p-4 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/40 rounded-2xl space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-red-800 dark:text-red-300">
                <span className="flex items-center gap-2">
                  <RefreshCw size={14} className="animate-spin text-red-600" />
                  جاري مسح جهات الاتصال المكررة من Google...
                </span>
                <span>
                  {cleaningProgress.current} من {cleaningProgress.total}
                </span>
              </div>
              <div className="w-full bg-red-200 dark:bg-red-900/50 h-2.5 rounded-full overflow-hidden">
                <div
                  className="bg-red-600 h-full transition-all duration-200"
                  style={{
                    width: `${
                      cleaningProgress.total > 0
                        ? (cleaningProgress.current / cleaningProgress.total) * 100
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-gray-100 dark:border-slate-800 flex items-center justify-between bg-gray-50/50 dark:bg-slate-900/50">
          <button
            onClick={onClose}
            disabled={isCleaning}
            className="px-5 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 text-gray-700 dark:text-gray-300 text-xs font-bold hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
          >
            إغلاق
          </button>

          {hasScanned && scanResult && scanResult.totalDuplicatesCount > 0 && (
            <button
              onClick={handleCleanAllDuplicates}
              disabled={isCleaning || isScanning}
              className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white px-6 py-3 rounded-xl font-bold text-xs shadow-lg shadow-red-600/20 transition-all disabled:opacity-50"
            >
              {isCleaning ? (
                <>
                  <RefreshCw size={16} className="animate-spin" />
                  جاري حذف المكررات ({cleaningProgress.current}/{cleaningProgress.total})...
                </>
              ) : (
                <>
                  <Trash2 size={16} />
                  مسح جميع المكررات الآن ({scanResult.totalDuplicatesCount} جهة اتصال)
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
