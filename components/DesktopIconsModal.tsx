import React, { useState } from 'react';
import { 
  X, 
  Download, 
  Monitor, 
  FileCode, 
  Layers, 
  Check, 
  ExternalLink, 
  Sparkles, 
  Laptop, 
  Smartphone, 
  ShieldCheck,
  FolderDown,
  Info
} from 'lucide-react';
import { APP_LOGO_URL } from '../constants';

interface DesktopIconsModalProps {
  isOpen: boolean;
  onClose: () => void;
  appName?: string;
}

export const DesktopIconsModal: React.FC<DesktopIconsModalProps> = ({ 
  isOpen, 
  onClose,
  appName = "مدير الصيانة الذكي Pro" 
}) => {
  const [activeTab, setActiveTab] = useState<'project' | 'installer' | 'desktop'>('project');
  const [downloadSuccess, setDownloadSuccess] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleDownload = (path: string, fileName: string) => {
    const link = document.createElement('a');
    link.href = path;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    setDownloadSuccess(fileName);
    setTimeout(() => setDownloadSuccess(null), 3000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md animate-fade-in font-sans">
      <div 
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh] animate-scale-up"
        dir="rtl"
      >
        {/* Header */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white p-1 flex items-center justify-center ring-2 ring-sky-400/40 shadow-inner">
              <img 
                src={APP_LOGO_URL} 
                alt="App Icon" 
                className="w-full h-full object-contain rounded-xl"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black tracking-tight">أيقونات المشروع وحزم التثبيت</h2>
                <span className="bg-sky-500/20 text-sky-300 text-[11px] font-bold px-2 py-0.5 rounded-full border border-sky-400/30">
                  الأيقونة المعتمدة
                </span>
              </div>
              <p className="text-xs text-slate-300">
                أيقونة المشروع الأصلية جاهزة للتثبيت، ملفات الإعداد (Installer)، وسطح المكتب
              </p>
            </div>
          </div>
          <button 
            onClick={onClose} 
            className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-2 gap-2">
          <button
            onClick={() => setActiveTab('project')}
            className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 ${
              activeTab === 'project'
                ? 'bg-white dark:bg-slate-800 text-sky-600 dark:text-sky-400 shadow-sm border border-slate-200 dark:border-slate-700'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Layers size={16} />
            أيقونة المشروع (Project Icon)
          </button>
          <button
            onClick={() => setActiveTab('installer')}
            className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 ${
              activeTab === 'installer'
                ? 'bg-white dark:bg-slate-800 text-sky-600 dark:text-sky-400 shadow-sm border border-slate-200 dark:border-slate-700'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FolderDown size={16} />
            أيقونة ملف التثبيت (Installer Icon)
          </button>
          <button
            onClick={() => setActiveTab('desktop')}
            className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 ${
              activeTab === 'desktop'
                ? 'bg-white dark:bg-slate-800 text-sky-600 dark:text-sky-400 shadow-sm border border-slate-200 dark:border-slate-700'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Monitor size={16} />
            أيقونة سطح المكتب (Desktop Shortcut)
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {/* Notification on download */}
          {downloadSuccess && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-bold flex items-center gap-2 animate-slide-down">
              <Check size={16} className="text-emerald-500" />
              تم تحميل الملف بنجاح: <span className="underline font-mono">{downloadSuccess}</span>
            </div>
          )}

          {/* TAB 1: Project Icon */}
          {activeTab === 'project' && (
            <div className="space-y-6">
              <div className="flex flex-col md:flex-row items-center gap-6 p-5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700">
                <div className="relative group shrink-0">
                  <div className="w-32 h-32 rounded-3xl bg-white p-2 shadow-xl ring-4 ring-sky-500/20 overflow-hidden flex items-center justify-center">
                    <img 
                      src={APP_LOGO_URL} 
                      alt="Project Icon" 
                      className="w-full h-full object-contain rounded-2xl" 
                    />
                  </div>
                  <span className="absolute -bottom-2 -left-2 bg-sky-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full shadow">
                    512 × 512
                  </span>
                </div>
                <div className="space-y-2 text-right">
                  <h3 className="font-extrabold text-slate-800 dark:text-white text-base">
                    أيقونة النظام والتطبيق الرسمية
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    تم تطبيق الصورة المرفقة كأيقونة رئيسية لكافة أجزاء النظام: المتصفح (Favicon)، شعار الشريط العلوي، شاشة تسجيل الدخول، وتطبيق الويب التقدمي (PWA).
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <span className="text-[11px] bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 px-2.5 py-1 rounded-lg font-bold">
                      PNG (عالي الدقة)
                    </span>
                    <span className="text-[11px] bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 px-2.5 py-1 rounded-lg font-bold">
                      SVG (فيكتور غير محدود)
                    </span>
                    <span className="text-[11px] bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 px-2.5 py-1 rounded-lg font-bold">
                      ICO (Favicon)
                    </span>
                  </div>
                </div>
              </div>

              {/* Download Buttons for Project */}
              <div>
                <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-3">
                  تحميل ملفات الأيقونة بصيغ متعددة:
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    onClick={() => handleDownload('/icon.png', 'app-icon-512x512.png')}
                    className="flex items-center justify-between p-3.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:border-sky-500 dark:hover:border-sky-500 transition-all text-right group shadow-sm"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-sky-50 dark:bg-sky-950 text-sky-600 dark:text-sky-400">
                        <Download size={18} />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-800 dark:text-white group-hover:text-sky-600">
                          صورة PNG (512×512)
                        </div>
                        <div className="text-[10px] text-slate-400">للاستخدام العام والتصميم</div>
                      </div>
                    </div>
                    <span className="text-xs text-sky-600 font-bold">تحميل</span>
                  </button>

                  <button
                    onClick={() => handleDownload('/icon-192.png', 'app-icon-192x192.png')}
                    className="flex items-center justify-between p-3.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:border-sky-500 dark:hover:border-sky-500 transition-all text-right group shadow-sm"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-sky-50 dark:bg-sky-950 text-sky-600 dark:text-sky-400">
                        <Download size={18} />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-800 dark:text-white group-hover:text-sky-600">
                          صورة PNG (192×192)
                        </div>
                        <div className="text-[10px] text-slate-400">للهواتف وتطبيقات الويب</div>
                      </div>
                    </div>
                    <span className="text-xs text-sky-600 font-bold">تحميل</span>
                  </button>

                  <button
                    onClick={() => handleDownload('/icon.svg', 'app-icon.svg')}
                    className="flex items-center justify-between p-3.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:border-sky-500 dark:hover:border-sky-500 transition-all text-right group shadow-sm"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                        <FileCode size={18} />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-800 dark:text-white group-hover:text-indigo-600">
                          ملف فيكتور SVG
                        </div>
                        <div className="text-[10px] text-slate-400">دقة غير محدودة للطباعة والتطوير</div>
                      </div>
                    </div>
                    <span className="text-xs text-indigo-600 font-bold">تحميل</span>
                  </button>

                  <button
                    onClick={() => handleDownload('/favicon.ico', 'favicon.ico')}
                    className="flex items-center justify-between p-3.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:border-sky-500 dark:hover:border-sky-500 transition-all text-right group shadow-sm"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950 text-amber-600 dark:text-amber-400">
                        <Download size={18} />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-800 dark:text-white group-hover:text-amber-600">
                          أيقونة Favicon (.ico)
                        </div>
                        <div className="text-[10px] text-slate-400">متعددة الأحجام 16 إلى 256 بكسل</div>
                      </div>
                    </div>
                    <span className="text-xs text-amber-600 font-bold">تحميل</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Installer Icon */}
          {activeTab === 'installer' && (
            <div className="space-y-6">
              <div className="flex flex-col md:flex-row items-center gap-6 p-5 bg-gradient-to-br from-slate-900 to-indigo-950 text-white rounded-2xl border border-indigo-900/50 shadow-lg">
                <div className="relative shrink-0">
                  {/* Simulated Installer Exe Icon */}
                  <div className="w-28 h-28 rounded-2xl bg-white p-2 ring-2 ring-sky-400/40 shadow-xl flex items-center justify-center">
                    <img
                      src={APP_LOGO_URL}
                      alt="Installer Icon"
                      className="w-full h-full object-contain rounded-xl"
                    />
                  </div>
                  <span className="absolute -bottom-2 -left-2 bg-emerald-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full shadow">
                    Installer .ICO
                  </span>
                </div>
                <div className="space-y-2 text-right">
                  <div className="flex items-center gap-2">
                    <h3 className="font-extrabold text-white text-base">
                      أيقونة ملف التثبيت المخصصة (Setup / Installer)
                    </h3>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    ملف الأيقونة بصيغة <span className="font-mono text-sky-300">.ico</span> مهيأ خصيصاً ليتم تضمينه في حزم التثبيت لنظام ويندوز (Inno Setup, NSIS, Electron Builder, Advanced Installer)، بالإضافة إلى صيغة PNG لملفات تثبيت Mac (DMG/PKG) ولينكس.
                  </p>
                  <div className="text-[11px] text-sky-300 bg-sky-950/60 border border-sky-800/40 p-2.5 rounded-xl font-mono">
                    SetupIconFile=installer-icon.ico
                  </div>
                </div>
              </div>

              {/* Download Installer Icons */}
              <div>
                <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-3">
                  تحميل ملفات أيقونة برنامج التثبيت:
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    onClick={() => handleDownload('/installer-icon.ico', 'installer-icon.ico')}
                    className="flex items-center justify-between p-4 bg-white dark:bg-slate-800 border-2 border-sky-500/40 hover:border-sky-500 rounded-xl transition-all text-right group shadow-sm"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950 text-sky-600 dark:text-sky-400">
                        <FolderDown size={20} />
                      </div>
                      <div>
                        <div className="text-xs font-extrabold text-slate-800 dark:text-white group-hover:text-sky-600">
                          أيقونة ويندوز installer-icon.ico
                        </div>
                        <div className="text-[10px] text-slate-400">ملف ICO متعدد الطبقات (256, 128, 64, 48, 32, 16)</div>
                      </div>
                    </div>
                    <span className="text-xs text-sky-600 font-bold">تحميل</span>
                  </button>

                  <button
                    onClick={() => handleDownload('/installer-icon.png', 'installer-icon.png')}
                    className="flex items-center justify-between p-4 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-sky-500 rounded-xl transition-all text-right group shadow-sm"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                        <Download size={20} />
                      </div>
                      <div>
                        <div className="text-xs font-extrabold text-slate-800 dark:text-white group-hover:text-sky-600">
                          صورة installer-icon.png
                        </div>
                        <div className="text-[10px] text-slate-400">دقة 512×512 لحزم ماك ولينكس</div>
                      </div>
                    </div>
                    <span className="text-xs text-sky-600 font-bold">تحميل</span>
                  </button>
                </div>
              </div>

              {/* Instructions */}
              <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-2 text-slate-600 dark:text-slate-300">
                <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-white">
                  <Info size={16} className="text-sky-500" />
                  طريقة تعيين الأيقونة في أدوات إنشاء ملفات التثبيت:
                </div>
                <ul className="list-disc list-inside space-y-1 pr-2 text-[11px] leading-relaxed">
                  <li><strong>Inno Setup:</strong> أضف السطر <code className="bg-slate-200 dark:bg-slate-700 px-1 py-0.5 rounded font-mono">SetupIconFile=installer-icon.ico</code> في قسم [Setup].</li>
                  <li><strong>NSIS:</strong> أضف السطر <code className="bg-slate-200 dark:bg-slate-700 px-1 py-0.5 rounded font-mono">!define MUI_ICON "installer-icon.ico"</code>.</li>
                  <li><strong>Electron Builder:</strong> حدد المسار في إعدادات <code className="bg-slate-200 dark:bg-slate-700 px-1 py-0.5 rounded font-mono">win.icon = "installer-icon.ico"</code>.</li>
                </ul>
              </div>
            </div>
          )}

          {/* TAB 3: Desktop Icon */}
          {activeTab === 'desktop' && (
            <div className="space-y-6">
              <div className="flex flex-col md:flex-row items-center gap-6 p-5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700">
                {/* Simulated Desktop Shortcut */}
                <div className="p-3 bg-slate-900 rounded-2xl border border-slate-700 text-center flex flex-col items-center justify-center shrink-0 w-28 shadow-lg">
                  <div className="relative bg-white rounded-xl p-1 shadow-md">
                    <img 
                      src={APP_LOGO_URL} 
                      alt="Desktop Shortcut" 
                      className="w-16 h-16 object-contain rounded-lg"
                    />
                    <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-white text-slate-900 rounded-full flex items-center justify-center text-[10px] font-black shadow border border-slate-300">
                      ↗
                    </div>
                  </div>
                  <span className="text-[11px] text-white font-bold mt-2 truncate w-24 block">
                    {appName}
                  </span>
                </div>

                <div className="space-y-2 text-right">
                  <h3 className="font-extrabold text-slate-800 dark:text-white text-base">
                    أيقونة اختصار سطح المكتب (Desktop Shortcut)
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    ملف أيقونة سطح المكتب مهيأ بالصيغ المعتمدة لنظام ويندوز (.ico) وماك/لينكس (.png)، يمنح اختصار البرنامج مظهراً احترافياً معتمداً على شاشة سطح المكتب.
                  </p>
                </div>
              </div>

              {/* Downloads for Desktop */}
              <div>
                <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-3">
                  تحميل أيقونة سطح المكتب:
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    onClick={() => handleDownload('/desktop-icon.ico', 'desktop-icon.ico')}
                    className="flex items-center justify-between p-4 bg-white dark:bg-slate-800 border-2 border-indigo-500/40 hover:border-indigo-500 rounded-xl transition-all text-right group shadow-sm"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                        <Monitor size={20} />
                      </div>
                      <div>
                        <div className="text-xs font-extrabold text-slate-800 dark:text-white group-hover:text-indigo-600">
                          أيقونة ويندوز desktop-icon.ico
                        </div>
                        <div className="text-[10px] text-slate-400">لاختصارات سطح المكتب وشريط المهام</div>
                      </div>
                    </div>
                    <span className="text-xs text-indigo-600 font-bold">تحميل</span>
                  </button>

                  <button
                    onClick={() => handleDownload('/desktop-icon.png', 'desktop-icon.png')}
                    className="flex items-center justify-between p-4 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-indigo-500 rounded-xl transition-all text-right group shadow-sm"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                        <Download size={20} />
                      </div>
                      <div>
                        <div className="text-xs font-extrabold text-slate-800 dark:text-white group-hover:text-indigo-600">
                          صورة desktop-icon.png
                        </div>
                        <div className="text-[10px] text-slate-400">دقة فائقة 512×512 لماك ولينكس</div>
                      </div>
                    </div>
                    <span className="text-xs text-indigo-600 font-bold">تحميل</span>
                  </button>
                </div>
              </div>

              {/* Step by step change desktop icon */}
              <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-2 text-slate-600 dark:text-slate-300">
                <div className="font-bold text-slate-800 dark:text-white">
                  خطوات تعيين الأيقونة لاختصار سطح المكتب في ويندوز:
                </div>
                <ol className="list-decimal list-inside space-y-1 pr-2 text-[11px] leading-relaxed">
                  <li>انقر بزر الفأرة الأيمن على اختصار البرنامج على سطح المكتب واختر <strong>خصائص (Properties)</strong>.</li>
                  <li>من تبويب <strong>اختصار (Shortcut)</strong>، انقر على زر <strong>تغيير الأيقونة (Change Icon)</strong>.</li>
                  <li>انقر على <strong>استعراض (Browse)</strong> واختر ملف <code className="bg-slate-200 dark:bg-slate-700 px-1 py-0.5 rounded font-mono">desktop-icon.ico</code> المحمل.</li>
                  <li>انقر <strong>موافق (OK)</strong> ثم <strong>تطبيق (Apply)</strong>. ستظهر الأيقونة الجديدة فوراً على سطح المكتب!</li>
                </ol>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <ShieldCheck size={16} className="text-sky-500" />
            جميع الأيقونات متوافقة ومطابقة للتصميم المعتمد
          </div>
          <button
            onClick={onClose}
            className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl transition-colors shadow-sm"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
