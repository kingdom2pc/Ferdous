import React, { useState } from 'react';
import { 
  Palette, 
  Sun, 
  Moon, 
  Monitor, 
  Check, 
  Sparkles, 
  X, 
  Layout, 
  Eye, 
  Maximize2, 
  SlidersHorizontal,
  RotateCcw,
  CheckCircle2,
  Type
} from 'lucide-react';
import { StoreSettings } from '../types';
import { 
  APP_THEMES, 
  PALETTE_OPTIONS, 
  AMBIANCE_OPTIONS, 
  DENSITY_OPTIONS, 
  FONT_SCALE_OPTIONS,
  FontScaleKey,
  AppThemePreset, 
  applyThemeToDOM 
} from '../themeConstants';
import { COLOR_PALETTES } from '../constants';

interface ThemeModalProps {
  isOpen: boolean;
  onClose: () => void;
  storeSettings: StoreSettings;
  onUpdateSettings: (newSettings: StoreSettings) => void;
}

export const ThemeModal: React.FC<ThemeModalProps> = ({
  isOpen,
  onClose,
  storeSettings,
  onUpdateSettings,
}) => {
  const [activeTab, setActiveTab] = useState<'presets' | 'custom'>('presets');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(() => {
    return storeSettings.themePreset || 'classic-blue';
  });

  const [currentMode, setCurrentMode] = useState<'light' | 'dark' | 'system'>(() => {
    return (storeSettings.themeMode as any) || 'light';
  });

  const [currentColor, setCurrentColor] = useState<string>(() => {
    return storeSettings.primaryColor || 'blue';
  });

  const [currentAmbiance, setCurrentAmbiance] = useState<'clean' | 'grid' | 'glow' | 'glass'>(() => {
    return (storeSettings.themeAmbiance as any) || 'clean';
  });

  const [currentDensity, setCurrentDensity] = useState<'standard' | 'compact' | 'spacious'>(() => {
    return storeSettings.uiDensity || 'standard';
  });

  const [currentFontScale, setCurrentFontScale] = useState<FontScaleKey>(() => {
    return (storeSettings.fontScale as any) || 'normal';
  });

  const [presetFilter, setPresetFilter] = useState<'all' | 'glass' | 'light' | 'dark'>('all');
  const [savedToast, setSavedToast] = useState(false);

  if (!isOpen) return null;

  const handleSelectPreset = (preset: AppThemePreset) => {
    setSelectedPresetId(preset.id);
    setCurrentMode(preset.mode);
    setCurrentColor(preset.primaryColor);
    setCurrentAmbiance(preset.ambiance);

    // Apply live to DOM immediately for instant gratification
    applyThemeToDOM(
      preset.mode,
      preset.primaryColor,
      COLOR_PALETTES,
      preset.ambiance,
      currentDensity,
      preset.id,
      currentFontScale
    );

    // Persist to store settings
    const updated: StoreSettings = {
      ...storeSettings,
      themeMode: preset.mode,
      primaryColor: preset.primaryColor,
      themePreset: preset.id,
      themeAmbiance: preset.ambiance,
      uiDensity: currentDensity,
      fontScale: currentFontScale,
    };
    onUpdateSettings(updated);
    try {
      localStorage.setItem('store_settings', JSON.stringify(updated));
    } catch {}

    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2500);
  };

  const handleApplyCustom = (
    mode: 'light' | 'dark' | 'system',
    color: string,
    ambiance: 'clean' | 'grid' | 'glow' | 'glass',
    density: 'standard' | 'compact' | 'spacious',
    fontScale: FontScaleKey = currentFontScale
  ) => {
    setCurrentMode(mode);
    setCurrentColor(color);
    setCurrentAmbiance(ambiance);
    setCurrentDensity(density);
    setCurrentFontScale(fontScale);
    setSelectedPresetId('custom');

    applyThemeToDOM(mode, color, COLOR_PALETTES, ambiance, density, 'custom', fontScale);

    const updated: StoreSettings = {
      ...storeSettings,
      themeMode: mode,
      primaryColor: color,
      themePreset: 'custom',
      themeAmbiance: ambiance,
      uiDensity: density,
      fontScale: fontScale,
    };
    onUpdateSettings(updated);
    try {
      localStorage.setItem('store_settings', JSON.stringify(updated));
    } catch {}

    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2500);
  };

  const handleFontScaleChange = (fontScale: FontScaleKey) => {
    setCurrentFontScale(fontScale);
    applyThemeToDOM(
      currentMode,
      currentColor,
      COLOR_PALETTES,
      currentAmbiance,
      currentDensity,
      selectedPresetId,
      fontScale
    );

    const updated: StoreSettings = {
      ...storeSettings,
      themeMode: currentMode,
      primaryColor: currentColor,
      themePreset: selectedPresetId,
      themeAmbiance: currentAmbiance,
      uiDensity: currentDensity,
      fontScale: fontScale,
    };
    onUpdateSettings(updated);
    try {
      localStorage.setItem('store_settings', JSON.stringify(updated));
    } catch {}

    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2500);
  };

  const handleResetDefault = () => {
    const defaultPreset = APP_THEMES[0];
    setCurrentFontScale('normal');
    setSelectedPresetId(defaultPreset.id);
    setCurrentMode(defaultPreset.mode);
    setCurrentColor(defaultPreset.primaryColor);
    setCurrentAmbiance(defaultPreset.ambiance);
    setCurrentDensity('standard');

    applyThemeToDOM(
      defaultPreset.mode,
      defaultPreset.primaryColor,
      COLOR_PALETTES,
      defaultPreset.ambiance,
      'standard',
      defaultPreset.id,
      'normal'
    );

    const updated: StoreSettings = {
      ...storeSettings,
      themeMode: defaultPreset.mode,
      primaryColor: defaultPreset.primaryColor,
      themePreset: defaultPreset.id,
      themeAmbiance: defaultPreset.ambiance,
      uiDensity: 'standard',
      fontScale: 'normal',
    };
    onUpdateSettings(updated);
    try {
      localStorage.setItem('store_settings', JSON.stringify(updated));
    } catch {}

    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-[400] flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-sm animate-fade-in text-right" dir="rtl">
      <div 
        className="relative w-full max-w-4xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-gray-150 dark:border-slate-800 flex flex-col modal-max-h overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-4.5 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between bg-gray-50/70 dark:bg-slate-900/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-primary-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-primary-500/25">
              <Palette size={20} />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-gray-900 dark:text-white flex items-center gap-2">
                <span>مظهر التطبيق والسمات</span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-primary-100 dark:bg-primary-950/60 text-primary-700 dark:text-primary-300">
                  {APP_THEMES.length} مظاهر جاهزة
                </span>
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                اختر مظهراً متكاملاً جاهزاً أو خصص درجات الألوان والخلفية وكثافة الشاشة حسب ذوقك
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleResetDefault}
              className="p-2 text-xs font-bold text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
              title="استعادة المظهر الافتراضي"
            >
              <RotateCcw size={14} />
              <span className="hidden sm:inline">الافتراضي</span>
            </button>
            <button
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-gray-150 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-600 dark:text-gray-300 flex items-center justify-center transition-colors cursor-pointer"
              title="إغلاق (Esc)"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Tab Selection */}
        <div className="px-6 pt-3 pb-0 border-b border-gray-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('presets')}
              className={`px-4 py-2.5 text-xs sm:text-sm font-black rounded-t-xl transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
                activeTab === 'presets'
                  ? 'border-primary-600 text-primary-600 dark:text-primary-400 bg-primary-50/50 dark:bg-primary-950/20'
                  : 'border-transparent text-gray-500 hover:text-gray-800 dark:text-gray-400'
              }`}
            >
              <Sparkles size={16} />
              <span>المظاهر المتكاملة الجاهزة ({APP_THEMES.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('custom')}
              className={`px-4 py-2.5 text-xs sm:text-sm font-black rounded-t-xl transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
                activeTab === 'custom'
                  ? 'border-primary-600 text-primary-600 dark:text-primary-400 bg-primary-50/50 dark:bg-primary-950/20'
                  : 'border-transparent text-gray-500 hover:text-gray-800 dark:text-gray-400'
              }`}
            >
              <SlidersHorizontal size={16} />
              <span>تخصيص حر متقدم</span>
            </button>
          </div>

          {/* Quick indicator toast */}
          {savedToast && (
            <div className="animate-fade-in flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1 rounded-full border border-emerald-200 dark:border-emerald-800">
              <CheckCircle2 size={14} />
              <span>تم تفعيل وحفظ المظهر فورياً!</span>
            </div>
          )}
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-6">
          {/* Quick Global Font Scale Bar (Always Visible & Instant) */}
          <div className="bg-gradient-to-r from-primary-50/70 via-indigo-50/50 to-sky-50/70 dark:from-slate-850 dark:via-slate-800 dark:to-slate-850 p-3.5 sm:p-4 rounded-2xl border border-primary-200/60 dark:border-slate-700/80 shadow-2xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-primary-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Type size={16} />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-black text-gray-900 dark:text-white flex items-center gap-2">
                    <span>حجم وتكبير الخط في النظام</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary-100 dark:bg-primary-950 text-primary-700 dark:text-primary-300">
                      متناسق تلقائياً مع الشاشة
                    </span>
                  </h4>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    اختر مقاس الخط المناسب لقراءتك، ويتجاوب تلقائياً مع الجوال، التابلت، وشاشات العرض الكبيرة
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-bold text-primary-700 dark:text-primary-300 bg-white/80 dark:bg-slate-900/80 px-2.5 py-1 rounded-lg border border-primary-150 dark:border-slate-700 self-start sm:self-auto">
                المقاس الحالي: {FONT_SCALE_OPTIONS.find(o => o.key === currentFontScale)?.badge}
              </span>
            </div>

            {/* 6 Responsive Font Scale Buttons */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {FONT_SCALE_OPTIONS.map((opt) => {
                const isSelected = currentFontScale === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => handleFontScaleChange(opt.key)}
                    className={`group relative p-2 sm:p-2.5 rounded-xl border-2 transition-all flex flex-col items-center justify-center text-center cursor-pointer ${
                      isSelected
                        ? 'border-primary-600 bg-white dark:bg-slate-900 text-primary-600 dark:text-primary-400 shadow-md scale-102 font-black ring-2 ring-primary-400/30'
                        : 'border-gray-200 dark:border-slate-700 bg-white/70 dark:bg-slate-800 text-gray-700 dark:text-gray-300 hover:border-primary-300 hover:bg-white dark:hover:bg-slate-750'
                    }`}
                  >
                    <span className={`block font-black transition-transform group-hover:scale-110 ${
                      opt.key === 'sm' ? 'text-xs' :
                      opt.key === 'normal' ? 'text-sm' :
                      opt.key === 'medium' ? 'text-base' :
                      opt.key === 'large' ? 'text-lg' :
                      opt.key === 'xlarge' ? 'text-xl' : 'text-2xl'
                    }`}>
                      ع
                    </span>
                    <span className="text-[11px] font-bold mt-1 truncate max-w-full">
                      {opt.label}
                    </span>
                    <span className={`text-[9px] font-medium px-1.5 py-0.5 rounded-md mt-0.5 ${
                      isSelected
                        ? 'bg-primary-100 dark:bg-primary-950/80 text-primary-700 dark:text-primary-300 font-bold'
                        : 'text-gray-400'
                    }`}>
                      {opt.badge}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {activeTab === 'presets' ? (
            <div className="space-y-4">
              {/* Presets Quick Filters */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPresetFilter('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    presetFilter === 'all'
                      ? 'bg-primary-600 text-white shadow-sm'
                      : 'bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200'
                  }`}
                >
                  الكل ({APP_THEMES.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPresetFilter('glass')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                    presetFilter === 'glass'
                      ? 'bg-gradient-to-r from-sky-500 to-indigo-600 text-white shadow-md shadow-sky-500/25 ring-2 ring-sky-400/50 scale-105'
                      : 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 hover:bg-sky-100'
                  }`}
                >
                  <Sparkles size={13} className="text-amber-400 animate-spin-slow" />
                  <span>ثيم زجاجي كامل (Glassmorphism)</span>
                  <span className="text-[10px] bg-white/30 px-1.5 py-0.2 rounded-full">جديد</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPresetFilter('light')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    presetFilter === 'light'
                      ? 'bg-primary-600 text-white shadow-sm'
                      : 'bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200'
                  }`}
                >
                  فاتح
                </button>
                <button
                  type="button"
                  onClick={() => setPresetFilter('dark')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    presetFilter === 'dark'
                      ? 'bg-primary-600 text-white shadow-sm'
                      : 'bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200'
                  }`}
                >
                  داكن
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
                {APP_THEMES
                  .filter((theme) => {
                    if (presetFilter === 'glass') return theme.isGlass || theme.ambiance === 'glass';
                    if (presetFilter === 'light') return theme.mode === 'light' && !theme.isGlass;
                    if (presetFilter === 'dark') return theme.mode === 'dark' && !theme.isGlass;
                    return true;
                  })
                  .map((theme) => {
                  const isSelected = selectedPresetId === theme.id;
                  const isGlassTheme = Boolean(theme.isGlass || theme.ambiance === 'glass');
                  return (
                    <div
                      key={theme.id}
                      onClick={() => handleSelectPreset(theme)}
                      className={`group relative rounded-2xl p-4 transition-all duration-200 cursor-pointer border-2 text-right flex flex-col justify-between overflow-hidden ${
                        isSelected
                          ? isGlassTheme
                            ? 'border-sky-500 bg-sky-50/50 dark:bg-sky-950/40 shadow-xl shadow-sky-500/20 scale-[1.02] ring-2 ring-sky-400/40 backdrop-blur-xl'
                            : 'border-primary-600 dark:border-primary-500 bg-primary-50/20 dark:bg-primary-950/30 shadow-lg shadow-primary-500/10 scale-[1.01]'
                          : isGlassTheme
                            ? 'border-sky-300/60 dark:border-sky-500/30 bg-gradient-to-br from-sky-50/40 via-white/80 to-indigo-50/30 dark:from-slate-900/60 dark:via-slate-850/80 dark:to-indigo-950/40 hover:border-sky-400 dark:hover:border-sky-400/60 hover:shadow-lg backdrop-blur-md'
                            : 'border-gray-200 dark:border-slate-800 hover:border-gray-300 dark:hover:border-slate-700 bg-white dark:bg-slate-800/80 hover:shadow-md'
                      }`}
                    >
                      {/* Active Checkmark Badge */}
                      {isSelected && (
                        <div className={`absolute top-3 left-3 w-6 h-6 rounded-full text-white flex items-center justify-center shadow-md animate-scale-up z-10 ${
                          isGlassTheme ? 'bg-gradient-to-r from-sky-500 to-indigo-600' : 'bg-primary-600'
                        }`}>
                          <Check size={14} strokeWidth={3} />
                        </div>
                      )}

                      <div>
                        {/* Theme Header with Tag */}
                        <div className="flex items-center justify-between mb-2">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            isGlassTheme
                              ? 'bg-gradient-to-r from-sky-500/20 to-indigo-500/20 text-sky-700 dark:text-sky-300 border border-sky-300/50 dark:border-sky-700/60 font-black shadow-2xs'
                              : theme.mode === 'dark' 
                                ? 'bg-slate-900 text-sky-400 border border-slate-700' 
                                : 'bg-gray-100 text-gray-700 dark:bg-slate-700 dark:text-gray-300'
                          }`}>
                            {theme.tag}
                          </span>
                          <span className="text-[10px] font-medium text-gray-400">
                            {theme.mode === 'dark' ? 'داكن' : 'فاتح'}
                          </span>
                        </div>

                        {/* Title & English name */}
                        <h3 className="font-extrabold text-sm sm:text-base text-gray-900 dark:text-white flex items-center gap-1.5">
                          {isGlassTheme && <Sparkles size={14} className="text-sky-500 shrink-0" />}
                          <span>{theme.name}</span>
                        </h3>
                        <p className="text-[11px] text-gray-400 font-medium font-sans mb-3 truncate">
                          {theme.nameEn}
                        </p>

                        <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2 leading-relaxed mb-4">
                          {theme.description}
                        </p>
                      </div>

                      {/* Theme Mini Visual Palette Card Preview */}
                      <div 
                        className="w-full rounded-xl p-2.5 border shadow-inner transition-transform group-hover:scale-[1.02]"
                        style={{
                          backgroundColor: theme.bgPreviewHex,
                          borderColor: theme.borderPreviewHex,
                        }}
                      >
                        <div 
                          className="rounded-lg p-2 shadow-xs border flex items-center justify-between"
                          style={{
                            backgroundColor: theme.cardPreviewHex,
                            borderColor: theme.borderPreviewHex,
                          }}
                        >
                          <div className="flex items-center gap-1.5">
                            <span 
                              className="w-3 h-3 rounded-full shrink-0" 
                              style={{ backgroundColor: theme.accentHex }}
                            />
                            <div className="space-y-1">
                              <div 
                                className="w-12 h-1.5 rounded-full opacity-80" 
                                style={{ backgroundColor: theme.mode === 'dark' ? '#94a3b8' : '#475569' }} 
                              />
                              <div 
                                className="w-8 h-1 rounded-full opacity-50" 
                                style={{ backgroundColor: theme.mode === 'dark' ? '#64748b' : '#94a3b8' }} 
                              />
                            </div>
                          </div>

                          <span 
                            className="text-[9px] font-bold px-2 py-0.5 rounded-md"
                            style={{
                              backgroundColor: theme.badgePreviewHex,
                              color: theme.accentHex,
                            }}
                          >
                            معاينة
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Custom Studio Tab */
            <div className="space-y-6">
              {/* 1. Mode Switcher (Light / Dark / System) */}
              <div className="bg-gray-50 dark:bg-slate-800/60 p-5 rounded-2xl border border-gray-150 dark:border-slate-800">
                <label className="block text-sm font-extrabold text-gray-900 dark:text-white mb-2 flex items-center gap-2">
                  <Sun size={17} className="text-amber-500" />
                  <span>نمط الإضاءة الأساسي</span>
                </label>
                <p className="text-xs text-gray-400 mb-3">
                  اختر بين الوضع الفاتح المريح نهاراً، الداكن ليلاً، أو التلقائي المتزامن مع جهازك
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    { key: 'light' as const, label: 'وضع فاتح', desc: 'نهاري ومشرق', icon: Sun },
                    { key: 'dark' as const, label: 'وضع داكن', desc: 'ليلي مريح للعين', icon: Moon },
                    { key: 'system' as const, label: 'تلقائي (حسب جهازك)', desc: 'يتغير حسب إعداد النظام', icon: Monitor },
                  ].map((m) => {
                    const isMActive = currentMode === m.key;
                    const Icon = m.icon;
                    return (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => handleApplyCustom(m.key, currentColor, currentAmbiance, currentDensity)}
                        className={`p-3.5 rounded-xl border-2 transition-all flex items-center gap-3 text-right cursor-pointer ${
                          isMActive
                            ? 'border-primary-600 bg-white dark:bg-slate-800 shadow-md text-primary-600 dark:text-primary-400'
                            : 'border-gray-200 dark:border-slate-700 bg-white/60 dark:bg-slate-800/40 text-gray-700 dark:text-gray-300 hover:border-gray-300'
                        }`}
                      >
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          isMActive 
                            ? 'bg-primary-600 text-white' 
                            : 'bg-gray-150 dark:bg-slate-700 text-gray-500 dark:text-gray-400'
                        }`}>
                          <Icon size={18} />
                        </div>
                        <div>
                          <span className="block font-bold text-xs sm:text-sm">{m.label}</span>
                          <span className="block text-[10px] text-gray-400">{m.desc}</span>
                        </div>
                        {isMActive && <Check size={16} className="mr-auto text-primary-600 dark:text-primary-400" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Color Palette Selector */}
              <div className="bg-gray-50 dark:bg-slate-800/60 p-5 rounded-2xl border border-gray-150 dark:border-slate-800">
                <label className="block text-sm font-extrabold text-gray-900 dark:text-white mb-2 flex items-center gap-2">
                  <Palette size={17} className="text-primary-500" />
                  <span>لون النظام الأساسي (Accent Color)</span>
                </label>
                <p className="text-xs text-gray-400 mb-3.5">
                  يؤثر في أزرار الإجراءات، البادجات النشطة، ومؤشرات التذاكر والإحصائيات
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {PALETTE_OPTIONS.map((pal) => {
                    const isPalActive = currentColor === pal.key;
                    return (
                      <button
                        key={pal.key}
                        type="button"
                        onClick={() => handleApplyCustom(currentMode, pal.key, currentAmbiance, currentDensity)}
                        className={`p-2.5 rounded-xl border-2 transition-all flex items-center gap-2.5 text-right cursor-pointer ${
                          isPalActive
                            ? 'border-gray-900 dark:border-white bg-white dark:bg-slate-800 shadow-md font-black scale-105'
                            : 'border-gray-200 dark:border-slate-700 bg-white/60 dark:bg-slate-800/40 text-gray-700 dark:text-gray-300 hover:border-gray-300'
                        }`}
                      >
                        <span 
                          className="w-5 h-5 rounded-full shrink-0 shadow-sm flex items-center justify-center text-white"
                          style={{ backgroundColor: pal.hex }}
                        >
                          {isPalActive && <Check size={12} strokeWidth={3} />}
                        </span>
                        <span className="text-xs truncate">{pal.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Ambiance & Density */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Ambiance */}
                <div className="bg-gray-50 dark:bg-slate-800/60 p-5 rounded-2xl border border-gray-150 dark:border-slate-800">
                  <label className="block text-sm font-extrabold text-gray-900 dark:text-white mb-2 flex items-center gap-2">
                    <Sparkles size={17} className="text-purple-500" />
                    <span>نقشة ومؤثرات الخلفية</span>
                  </label>
                  <p className="text-xs text-gray-400 mb-3">
                    مظهر السطح الخلفي للواجهة
                  </p>

                  <div className="space-y-2">
                    {AMBIANCE_OPTIONS.map((amb) => {
                      const isAmbActive = currentAmbiance === amb.key;
                      return (
                        <button
                          key={amb.key}
                          type="button"
                          onClick={() => handleApplyCustom(currentMode, currentColor, amb.key, currentDensity)}
                          className={`w-full p-2.5 rounded-xl border-2 transition-all flex items-center justify-between text-right cursor-pointer ${
                            isAmbActive
                              ? 'border-primary-600 bg-white dark:bg-slate-800 shadow-sm text-primary-600 dark:text-primary-400 font-bold'
                              : 'border-gray-200 dark:border-slate-700 bg-white/60 dark:bg-slate-800/40 text-gray-700 dark:text-gray-300 hover:border-gray-300'
                          }`}
                        >
                          <div>
                            <span className="block text-xs font-bold">{amb.label}</span>
                            <span className="block text-[10px] text-gray-400">{amb.description}</span>
                          </div>
                          {isAmbActive && <Check size={16} />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Density */}
                <div className="bg-gray-50 dark:bg-slate-800/60 p-5 rounded-2xl border border-gray-150 dark:border-slate-800">
                  <label className="block text-sm font-extrabold text-gray-900 dark:text-white mb-2 flex items-center gap-2">
                    <Layout size={17} className="text-indigo-500" />
                    <span>كثافة ومسافات الواجهة</span>
                  </label>
                  <p className="text-xs text-gray-400 mb-3">
                    التحكم في حجم وهوامش الجداول والقوائم
                  </p>

                  <div className="space-y-2">
                    {DENSITY_OPTIONS.map((den) => {
                      const isDenActive = currentDensity === den.key;
                      return (
                        <button
                          key={den.key}
                          type="button"
                          onClick={() => handleApplyCustom(currentMode, currentColor, currentAmbiance, den.key)}
                          className={`w-full p-2.5 rounded-xl border-2 transition-all flex items-center justify-between text-right cursor-pointer ${
                            isDenActive
                              ? 'border-primary-600 bg-white dark:bg-slate-800 shadow-sm text-primary-600 dark:text-primary-400 font-bold'
                              : 'border-gray-200 dark:border-slate-700 bg-white/60 dark:bg-slate-800/40 text-gray-700 dark:text-gray-300 hover:border-gray-300'
                          }`}
                        >
                          <div>
                            <span className="block text-xs font-bold">{den.label}</span>
                            <span className="block text-[10px] text-gray-400">{den.description}</span>
                          </div>
                          {isDenActive && <Check size={16} />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 4. Detailed Font Scale Studio */}
              <div className="bg-gray-50 dark:bg-slate-800/60 p-5 rounded-2xl border border-gray-150 dark:border-slate-800">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-sm font-extrabold text-gray-900 dark:text-white flex items-center gap-2">
                    <Type size={17} className="text-primary-500" />
                    <span>مقاسات تكبير وتصغير الخط المتناسقة مع الشاشة</span>
                  </label>
                  <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400">
                    6 درجات تكبير وتصغير
                  </span>
                </div>
                <p className="text-xs text-gray-400 mb-3.5">
                  يتكيف مقاس الخط هندسياً مع دقة الشاشات (الهواتف المحمولة 14px، الحواسيب اللوحية 15px، شاشات الحواسيب 16px، والشاشات العريضة 17.5px) مضروباً في نسبة التكبير المختارة.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {FONT_SCALE_OPTIONS.map((scaleOpt) => {
                    const isSelected = currentFontScale === scaleOpt.key;
                    return (
                      <button
                        key={scaleOpt.key}
                        type="button"
                        onClick={() => handleFontScaleChange(scaleOpt.key)}
                        className={`p-3.5 rounded-xl border-2 transition-all flex flex-col justify-between text-right cursor-pointer ${
                          isSelected
                            ? 'border-primary-600 bg-white dark:bg-slate-800 shadow-md text-primary-600 dark:text-primary-400 font-bold scale-[1.02] ring-2 ring-primary-400/20'
                            : 'border-gray-200 dark:border-slate-700 bg-white/60 dark:bg-slate-800/40 text-gray-700 dark:text-gray-300 hover:border-gray-300'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full mb-2">
                          <span className="font-extrabold text-xs sm:text-sm text-gray-900 dark:text-white flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-primary-500"></span>
                            {scaleOpt.label}
                          </span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            isSelected
                              ? 'bg-primary-100 text-primary-700 dark:bg-primary-950 dark:text-primary-300'
                              : 'bg-gray-150 dark:bg-slate-700 text-gray-500'
                          }`}>
                            {scaleOpt.badge}
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-400 mb-2 leading-relaxed">
                          {scaleOpt.description}
                        </p>
                        <div className="w-full pt-2 border-t border-gray-150 dark:border-slate-700 flex items-center justify-between text-[11px]">
                          <span className="text-gray-400 font-mono text-[10px]">
                            معدل {scaleOpt.multiplier}x
                          </span>
                          {isSelected ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1 text-[11px]">
                              <Check size={13} strokeWidth={3} />
                              المفعل حالياً
                            </span>
                          ) : (
                            <span className="text-gray-400 text-[10px]">اضغط للتفعيل</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-gray-100 dark:border-slate-800 bg-gray-50/80 dark:bg-slate-900 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>تُحفظ الإعدادات سحابياً ومحلياً على كافة أجهزتك</span>
            <kbd className="hidden sm:inline-block text-[10px] font-mono bg-white dark:bg-slate-800 px-1.5 py-0.5 rounded border border-gray-200 dark:border-slate-700">Alt + T</kbd>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-6 py-2.5 bg-primary-600 hover:bg-primary-700 text-white font-extrabold rounded-xl shadow-md shadow-primary-500/25 transition-all cursor-pointer text-xs sm:text-sm active:scale-95"
          >
            إتمام وتأكيد المظهر
          </button>
        </div>
      </div>
    </div>
  );
};
