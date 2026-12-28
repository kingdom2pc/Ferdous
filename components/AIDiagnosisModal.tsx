import React, { useState } from 'react';
import { Sparkles, Camera, X, Check, AlertTriangle, Clock, DollarSign, Wrench, ShieldAlert, Cpu, Upload, Loader2, Copy, FileText, CheckCircle2 } from 'lucide-react';
import { aiService } from '../lib/aiService';
import { AIDiagnosisResult, AIImageInspectionResult, StoreSettings } from '../types';

interface AIDiagnosisModalProps {
  isOpen: boolean;
  onClose: () => void;
  deviceBrand: string;
  deviceModel: string;
  deviceType?: string;
  issueDescription: string;
  technicianNotes?: string;
  storeSettings: StoreSettings;
  onApplyDiagnosis?: (diagnosisText: string, suggestedParts: string[], costMin?: number, costMax?: number) => void;
}

export const AIDiagnosisModal: React.FC<AIDiagnosisModalProps> = ({
  isOpen,
  onClose,
  deviceBrand,
  deviceModel,
  deviceType = 'SMARTPHONE',
  issueDescription,
  technicianNotes = '',
  storeSettings,
  onApplyDiagnosis,
}) => {
  const [activeTab, setActiveTab] = useState<'DIAGNOSE' | 'IMAGE_INSPECT'>('DIAGNOSE');

  // Diagnosis states
  const [brand, setBrand] = useState(deviceBrand);
  const [model, setModel] = useState(deviceModel);
  const [issue, setIssue] = useState(issueDescription);
  const [techNotes, setTechNotes] = useState(technicianNotes);
  const [diagLoading, setDiagLoading] = useState(false);
  const [diagError, setDiagError] = useState<string | null>(null);
  const [diagResult, setDiagResult] = useState<AIDiagnosisResult | null>(null);

  // Image inspection states
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageNotes, setImageNotes] = useState('');
  const [imgLoading, setImgLoading] = useState(false);
  const [imgError, setImgError] = useState<string | null>(null);
  const [imgResult, setImgResult] = useState<AIImageInspectionResult | null>(null);

  const [applied, setApplied] = useState(false);

  if (!isOpen) return null;

  const handleRunDiagnose = async () => {
    if (!issue.trim()) {
      setDiagError('يرجى كتابة وصف المشكلة أو العطل لتشغيل التشخيص الذكي.');
      return;
    }
    setDiagLoading(true);
    setDiagError(null);
    try {
      const res = await aiService.diagnose({
        deviceType,
        deviceBrand: brand,
        deviceModel: model,
        issueDescription: issue,
        technicianNotes: techNotes,
        customApiKey: storeSettings.apiKeys?.geminiApiKey,
      });
      setDiagResult(res);
    } catch (err: any) {
      setDiagError(err.message || 'فشل في إجراء التشخيص عبر الذكاء الاصطناعي');
    } finally {
      setDiagLoading(false);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      setImagePreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleRunImageInspection = async () => {
    if (!imagePreview) {
      setImgError('يرجى رفع أو التقاط صورة للجهاز أولاً.');
      return;
    }
    setImgLoading(true);
    setImgError(null);
    try {
      const res = await aiService.inspectImage({
        imageBase64: imagePreview,
        mimeType: imageFile?.type || 'image/jpeg',
        deviceBrand: brand,
        deviceModel: model,
        notes: imageNotes,
        customApiKey: storeSettings.apiKeys?.geminiApiKey,
      });
      setImgResult(res);
    } catch (err: any) {
      setImgError(err.message || 'فشل فحص صورة الجهاز');
    } finally {
      setImgLoading(false);
    }
  };

  const handleApplyToTicket = () => {
    if (!onApplyDiagnosis) return;

    let text = '';
    const parts: string[] = [];

    if (diagResult) {
      text += `[تشخيص الذكاء الاصطناعي]: ${diagResult.summary}\n`;
      if (diagResult.probableCauses.length > 0) {
        text += `الأسباب المحتملة:\n- ${diagResult.probableCauses.join('\n- ')}\n`;
      }
      if (diagResult.recommendedSteps.length > 0) {
        text += `خطوات الإصلاح:\n- ${diagResult.recommendedSteps.join('\n- ')}\n`;
      }
      if (diagResult.technicalWarnings.length > 0) {
        text += `تحذيرات فنية:\n- ${diagResult.technicalWarnings.join('\n- ')}\n`;
      }
      parts.push(...diagResult.suggestedParts);
    }

    if (imgResult) {
      text += `\n[فحص الصورة البصري]: حالة التلف: ${imgResult.severity}\n`;
      text += `الأضرار الملاحظة:\n- ${imgResult.visibleDamages.join('\n- ')}\n`;
      text += `القطع المتأثرة:\n- ${imgResult.affectedComponents.join('\n- ')}\n`;
    }

    onApplyDiagnosis(
      text,
      parts,
      diagResult?.estimatedCostRange?.min,
      diagResult?.estimatedCostRange?.max
    );
    setApplied(true);
    setTimeout(() => {
      onClose();
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md animate-fade-in">
      <div className="bg-white dark:bg-slate-900 w-full max-w-3xl max-h-[90vh] rounded-3xl shadow-2xl border border-gray-100 dark:border-slate-800 flex flex-col overflow-hidden">
        
        {/* Header */}
        <div className="p-5 bg-gradient-to-r from-blue-700 via-indigo-700 to-primary-700 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20">
              <Sparkles className="w-6 h-6 text-amber-300 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black tracking-tight text-white">فحص وتشخيص الأعطال بالذكاء الاصطناعي</h2>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-white/20 text-white">
                  Gemini 3.8
                </span>
              </div>
              <p className="text-xs text-indigo-100 mt-0.5">
                {brand || 'جهاز'} {model || ''} - فحص هندسي دقيق وتحليل بصري للقطع التالفة
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-gray-100 dark:border-slate-800 bg-gray-50 dark:bg-slate-800/50 p-2 gap-2">
          <button
            onClick={() => setActiveTab('DIAGNOSE')}
            className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 ${
              activeTab === 'DIAGNOSE'
                ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-sm border border-gray-200/50 dark:border-slate-600'
                : 'text-gray-500 hover:text-gray-900 dark:text-slate-400'
            }`}
          >
            <Wrench size={15} />
            تشخيص العطل والحلول الفنية
          </button>

          <button
            onClick={() => setActiveTab('IMAGE_INSPECT')}
            className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 ${
              activeTab === 'IMAGE_INSPECT'
                ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-sm border border-gray-200/50 dark:border-slate-600'
                : 'text-gray-500 hover:text-gray-900 dark:text-slate-400'
            }`}
          >
            <Camera size={15} />
            فحص صورة الجهاز والبوردة (AI Visual)
          </button>
        </div>

        {/* Modal Content */}
        <div className="flex-1 overflow-y-auto p-5 custom-scrollbar space-y-5">
          {activeTab === 'DIAGNOSE' ? (
            <div className="space-y-4">
              {/* Inputs row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">الماركة</label>
                  <input
                    type="text"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="مثال: Apple, Samsung, Dell"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-gray-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">الموديل</label>
                  <input
                    type="text"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="مثال: iPhone 14 Pro, S23 Ultra"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-gray-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">وصف العطل أو شكوى العميل</label>
                <textarea
                  rows={2}
                  value={issue}
                  onChange={(e) => setIssue(e.target.value)}
                  placeholder="صف العطل بالتفصيل (مثل: الجهاز لا يشحن وتسخن الجهة الخلفية، أو شاشة سوداء مع وجود اهتزاز)..."
                  className="w-full px-3 py-2 text-xs rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-gray-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">ملاحظات الفني الأولية (اختياري)</label>
                <input
                  type="text"
                  value={techNotes}
                  onChange={(e) => setTechNotes(e.target.value)}
                  placeholder="مثال: سحب التيار 0.05A، لا توجد آثار كسر على الشاشة"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-gray-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleRunDiagnose}
                  disabled={diagLoading}
                  className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-md hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50"
                >
                  {diagLoading ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      جاري تحليل العطل واستشارة الذكاء الاصطناعي...
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} className="text-amber-300" />
                      بدء التشخيص الفني الذكي
                    </>
                  )}
                </button>
              </div>

              {diagError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <AlertTriangle size={16} className="shrink-0" />
                  <span>{diagError}</span>
                </div>
              )}

              {/* Diagnosis Output Results */}
              {diagResult && (
                <div className="space-y-4 pt-3 border-t border-gray-100 dark:border-slate-800 animate-fade-in">
                  {/* Summary Box */}
                  <div className="p-4 bg-indigo-50/70 dark:bg-indigo-950/40 rounded-2xl border border-indigo-100 dark:border-indigo-900/40">
                    <div className="flex items-center gap-2 text-indigo-900 dark:text-indigo-200 font-extrabold text-sm mb-1">
                      <Cpu size={18} className="text-indigo-600 dark:text-indigo-400" />
                      خلاصة التشخيص الفني:
                    </div>
                    <p className="text-xs text-gray-800 dark:text-slate-200 leading-relaxed">
                      {diagResult.summary}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Probable Causes */}
                    <div className="p-4 bg-white dark:bg-slate-800 rounded-2xl border border-gray-200/80 dark:border-slate-700">
                      <h4 className="font-bold text-xs text-gray-800 dark:text-white flex items-center gap-2 mb-2.5">
                        <span className="w-5 h-5 rounded-lg bg-amber-100 dark:bg-amber-900/30 text-amber-600 flex items-center justify-center text-[10px]">1</span>
                        الأسباب المحتملة للعطل:
                      </h4>
                      <ul className="space-y-1.5 text-xs text-gray-600 dark:text-slate-300 list-disc pr-4">
                        {diagResult.probableCauses.map((cause, i) => (
                          <li key={i}>{cause}</li>
                        ))}
                      </ul>
                    </div>

                    {/* Recommended Steps */}
                    <div className="p-4 bg-white dark:bg-slate-800 rounded-2xl border border-gray-200/80 dark:border-slate-700">
                      <h4 className="font-bold text-xs text-gray-800 dark:text-white flex items-center gap-2 mb-2.5">
                        <span className="w-5 h-5 rounded-lg bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 flex items-center justify-center text-[10px]">2</span>
                        خطوات الفحص والإصلاح الموصى بها:
                      </h4>
                      <ol className="space-y-1.5 text-xs text-gray-600 dark:text-slate-300 list-decimal pr-4">
                        {diagResult.recommendedSteps.map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ol>
                    </div>
                  </div>

                  {/* Suggested Parts & Time/Cost */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3 bg-gray-50 dark:bg-slate-800/80 rounded-xl border border-gray-200 dark:border-slate-700">
                      <span className="text-[11px] font-bold text-gray-500 dark:text-slate-400 block mb-1">قطع الغيار المتوقعة:</span>
                      <div className="flex flex-wrap gap-1">
                        {diagResult.suggestedParts.length > 0 ? (
                          diagResult.suggestedParts.map((part, i) => (
                            <span key={i} className="text-[11px] bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 px-2 py-0.5 rounded-md border border-blue-200/50 dark:border-blue-800/50">
                              {part}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-gray-400">لا تتطلب قطع جديدة</span>
                        )}
                      </div>
                    </div>

                    <div className="p-3 bg-gray-50 dark:bg-slate-800/80 rounded-xl border border-gray-200 dark:border-slate-700">
                      <span className="text-[11px] font-bold text-gray-500 dark:text-slate-400 block mb-1">الوقت المتوقع:</span>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-gray-800 dark:text-white">
                        <Clock size={14} className="text-primary-500" />
                        {diagResult.estimatedRepairTime}
                      </div>
                    </div>

                    <div className="p-3 bg-gray-50 dark:bg-slate-800/80 rounded-xl border border-gray-200 dark:border-slate-700">
                      <span className="text-[11px] font-bold text-gray-500 dark:text-slate-400 block mb-1">نطاق التكلفة التقديرية:</span>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        <DollarSign size={14} />
                        {diagResult.estimatedCostRange ? `${diagResult.estimatedCostRange.min} - ${diagResult.estimatedCostRange.max} ر.س` : 'حسب الفحص الفعلي'}
                      </div>
                    </div>
                  </div>

                  {/* Crucial Warnings */}
                  {diagResult.technicalWarnings?.length > 0 && (
                    <div className="p-3.5 bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 rounded-2xl">
                      <div className="flex items-center gap-2 text-amber-900 dark:text-amber-300 font-bold text-xs mb-1.5">
                        <ShieldAlert size={16} className="text-amber-600" />
                        تحذيرات فنية حرجة أثناء فك هذا الجهاز:
                      </div>
                      <ul className="space-y-1 text-xs text-amber-800 dark:text-amber-200/90 list-disc pr-4">
                        {diagResult.technicalWarnings.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Image Upload Zone */}
              <div className="border-2 border-dashed border-gray-300 dark:border-slate-700 hover:border-indigo-500 dark:hover:border-indigo-500 rounded-3xl p-6 text-center transition-colors">
                {imagePreview ? (
                  <div className="space-y-3">
                    <div className="relative inline-block max-w-sm rounded-2xl overflow-hidden border border-gray-200 dark:border-slate-700 shadow-md">
                      <img src={imagePreview} alt="Device Damage Preview" className="max-h-64 object-contain mx-auto" />
                      <button
                        type="button"
                        onClick={() => {
                          setImageFile(null);
                          setImagePreview(null);
                          setImgResult(null);
                        }}
                        className="absolute top-2 right-2 p-1.5 bg-rose-600 text-white rounded-full hover:bg-rose-700 shadow-md"
                        title="إزالة الصورة"
                      >
                        <X size={16} />
                      </button>
                    </div>
                    <p className="text-xs text-gray-500 dark:text-slate-400">
                      الصورة جاهزة للتحليل البصري بواسطة Gemini 3.8
                    </p>
                  </div>
                ) : (
                  <div>
                    <label className="cursor-pointer flex flex-col items-center justify-center gap-2">
                      <div className="w-14 h-14 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                        <Camera size={26} />
                      </div>
                      <span className="font-bold text-sm text-gray-700 dark:text-slate-200">
                        اضغط لرفع صورة الجهاز أو كسر الشاشة أو البوردة
                      </span>
                      <span className="text-xs text-gray-400">
                        يدعم ملفات JPG, PNG, WEBP حتى 25 ميغابايت
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  ملاحظات الفحص البصري الإضافية (اختياري)
                </label>
                <input
                  type="text"
                  value={imageNotes}
                  onChange={(e) => setImageNotes(e.target.value)}
                  placeholder="مثال: الجهاز تعرض لسائل أو سقط من ارتفاع عالي"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-gray-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleRunImageInspection}
                  disabled={imgLoading || !imagePreview}
                  className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-indigo-600 to-primary-600 hover:from-indigo-700 hover:to-primary-700 text-white rounded-xl text-xs font-bold transition-all shadow-md hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50"
                >
                  {imgLoading ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      جاري الفحص المجهري وتحليل التلف...
                    </>
                  ) : (
                    <>
                      <Camera size={16} className="text-amber-300" />
                      فحص الصورة بالذكاء الاصطناعي
                    </>
                  )}
                </button>
              </div>

              {imgError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <AlertTriangle size={16} className="shrink-0" />
                  <span>{imgError}</span>
                </div>
              )}

              {/* Image Inspection Results */}
              {imgResult && (
                <div className="space-y-4 pt-3 border-t border-gray-100 dark:border-slate-800 animate-fade-in">
                  <div className="flex items-center justify-between p-3.5 bg-slate-50 dark:bg-slate-800 rounded-2xl border border-gray-200 dark:border-slate-700">
                    <div>
                      <span className="text-xs text-gray-500 dark:text-slate-400">الجهاز أو الجزء الظاهر:</span>
                      <div className="font-bold text-sm text-gray-800 dark:text-white">{imgResult.identifiedDevice || `${brand} ${model}`}</div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-gray-500 dark:text-slate-400">مستوى التلف:</span>
                      <span className={`px-3 py-1 rounded-full text-xs font-black uppercase ${
                        imgResult.severity === 'CRITICAL' ? 'bg-rose-500 text-white' :
                        imgResult.severity === 'HIGH' ? 'bg-amber-500 text-white' :
                        imgResult.severity === 'MEDIUM' ? 'bg-yellow-400 text-slate-900' :
                        'bg-emerald-500 text-white'
                      }`}>
                        {imgResult.severity === 'CRITICAL' ? 'حرج جداً' :
                         imgResult.severity === 'HIGH' ? 'تلف شديد' :
                         imgResult.severity === 'MEDIUM' ? 'تلف متوسط' : 'تلف بسيط'}
                      </span>
                    </div>
                  </div>

                  <div className="p-3.5 bg-indigo-50/50 dark:bg-indigo-950/30 rounded-2xl border border-indigo-100 dark:border-indigo-900/40">
                    <h4 className="font-bold text-xs text-indigo-900 dark:text-indigo-200 mb-1">التقرير البصري:</h4>
                    <p className="text-xs text-gray-700 dark:text-slate-200 leading-relaxed">{imgResult.inspectionSummary}</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3 bg-white dark:bg-slate-800 rounded-2xl border border-gray-200 dark:border-slate-700">
                      <h4 className="font-bold text-xs text-gray-800 dark:text-white mb-2">الأضرار الملاحظة بدقة:</h4>
                      <ul className="space-y-1 text-xs text-gray-600 dark:text-slate-300 list-disc pr-4">
                        {imgResult.visibleDamages.map((d, i) => (
                          <li key={i}>{d}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="p-3 bg-white dark:bg-slate-800 rounded-2xl border border-gray-200 dark:border-slate-700">
                      <h4 className="font-bold text-xs text-gray-800 dark:text-white mb-2">المكونات المتضررة:</h4>
                      <ul className="space-y-1 text-xs text-gray-600 dark:text-slate-300 list-disc pr-4">
                        {imgResult.affectedComponents.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-gray-50 dark:bg-slate-800/80 border-t border-gray-100 dark:border-slate-800 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-gray-600 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700 rounded-xl transition-colors"
          >
            إغلاق
          </button>

          {(diagResult || imgResult) && onApplyDiagnosis && (
            <button
              type="button"
              onClick={handleApplyToTicket}
              disabled={applied}
              className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl text-xs font-bold transition-all shadow-md hover:scale-[1.01] active:scale-[0.99]"
            >
              {applied ? (
                <>
                  <CheckCircle2 size={16} />
                  تم تطبيق التشخيص على التذكرة بنجاح!
                </>
              ) : (
                <>
                  <Check size={16} />
                  تطبيق التوصيات وقطع الغيار على التذكرة
                </>
              )}
            </button>
          )}
        </div>

      </div>
    </div>
  );
};
