import React, { useState, useEffect } from 'react';
import { Sparkles, TrendingUp, AlertTriangle, CheckCircle2, RefreshCw, Lightbulb, ChevronDown, ChevronUp, Zap, ShieldAlert } from 'lucide-react';
import { aiService } from '../lib/aiService';
import { StoreSettings, Ticket } from '../types';

interface AIDashboardInsightsProps {
  stats: any;
  tickets: Ticket[];
  storeSettings: StoreSettings;
  deliveredUnpaidCount: number;
}

export const AIDashboardInsights: React.FC<AIDashboardInsightsProps> = ({
  stats,
  tickets,
  storeSettings,
  deliveredUnpaidCount,
}) => {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(true);

  // Load cached insights from localStorage if available
  useEffect(() => {
    try {
      const cached = localStorage.getItem('repair_dashboard_ai_insights');
      if (cached) {
        setData(JSON.parse(cached));
      } else if (tickets.length > 0) {
        fetchInsights();
      }
    } catch {}
  }, []);

  const fetchInsights = async () => {
    setLoading(true);
    setError(null);
    try {
      // Build tickets sample (last 15 active tickets)
      const activeSample = tickets
        .filter(t => t.status !== 'DELIVERED' && t.status !== 'CANCELLED')
        .slice(0, 15)
        .map(t => ({
          id: t.id,
          device: `${t.deviceBrand} ${t.deviceModel}`,
          status: t.status,
          cost: t.costEstimate,
          paid: t.paidAmount,
          daysSinceCreated: Math.floor((Date.now() - new Date(t.createdAt).getTime()) / (1000 * 60 * 60 * 24)),
        }));

      const res = await aiService.getDashboardInsights({
        stats,
        ticketsSummary: activeSample,
        deliveredUnpaidCount,
        customApiKey: storeSettings.apiKeys?.geminiApiKey,
      });

      setData(res);
      try {
        localStorage.setItem('repair_dashboard_ai_insights', JSON.stringify(res));
      } catch {}
    } catch (err: any) {
      const msg = err?.message || '';
      if (msg.includes('503') || msg.includes('high demand') || msg.includes('UNAVAILABLE') || msg.includes('ضغط')) {
        setError('خوادم الذكاء الاصطناعي تشهد ضغطاً مؤقتاً، يمكنك النقر لإعادة المحاولة.');
      } else {
        setError(msg || 'فشل توليد التقرير الذكي');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 rounded-3xl p-5 sm:p-6 text-white shadow-xl border border-indigo-500/20 mb-6 overflow-hidden relative group">
      {/* Subtle Background Glow */}
      <div className="absolute -top-24 -right-24 w-72 h-72 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none"></div>
      <div className="absolute -bottom-24 -left-24 w-72 h-72 bg-primary-500/10 rounded-full blur-3xl pointer-events-none"></div>

      {/* Header */}
      <div className="flex items-center justify-between relative z-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-500 to-primary-500 flex items-center justify-center shadow-lg shadow-indigo-500/30">
            <Sparkles className="w-5 h-5 text-amber-300 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-extrabold tracking-tight text-white">المستشار الذكي لإدارة الورشة</h3>
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-indigo-500/30 text-indigo-300 border border-indigo-400/30">
                Gemini 3.8 Flash AI
              </span>
            </div>
            <p className="text-xs text-indigo-200/80 mt-0.5">
              تحليل فوري لمؤشرات الإنتاجية، الاختناقات، والتوصيات لتعظيم الأرباح
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchInsights}
            disabled={loading}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-indigo-600/60 hover:bg-indigo-600 border border-indigo-400/30 rounded-xl transition-all shadow-sm hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50"
            title="تحديث التحليل الذكي"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            <span className="hidden sm:inline">{loading ? 'جاري التحليل...' : 'تحديث التحليل'}</span>
          </button>

          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-2 text-indigo-300 hover:text-white hover:bg-white/10 rounded-xl transition-colors"
          >
            {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div className="mt-4 p-3 bg-rose-500/20 border border-rose-500/30 rounded-xl text-xs text-rose-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle size={15} className="shrink-0 text-rose-300" />
            <span>{error}</span>
          </div>
          <button
            onClick={fetchInsights}
            disabled={loading}
            className="px-2.5 py-1 bg-rose-500/30 hover:bg-rose-500/50 text-white rounded-lg transition-colors font-bold text-[11px] shrink-0"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      {/* Expanded Content */}
      {isExpanded && (
        <div className="mt-5 pt-4 border-t border-indigo-500/20 space-y-4 relative z-10 animate-fade-in">
          {loading && !data ? (
            <div className="py-8 flex flex-col items-center justify-center gap-3 text-indigo-200">
              <RefreshCw size={24} className="animate-spin text-amber-300" />
              <p className="text-xs font-medium animate-pulse">جاري استشارة الذكاء الاصطناعي لتحليل تذاكر الورشة ومؤشرات الأداء...</p>
            </div>
          ) : data ? (
            <>
              {/* Headline Banner */}
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold text-indigo-300 uppercase tracking-wider block mb-0.5">الرؤية الاستراتيجية الرئيسية:</span>
                  <div className="text-sm font-extrabold text-white leading-snug">{data.headline}</div>
                </div>

                <div className="shrink-0">
                  <span className={`px-3 py-1 rounded-full text-xs font-black uppercase ${
                    data.performanceLevel === 'EXCELLENT' ? 'bg-emerald-500/30 text-emerald-300 border border-emerald-500/50' :
                    data.performanceLevel === 'GOOD' ? 'bg-blue-500/30 text-blue-300 border border-blue-500/50' :
                    data.performanceLevel === 'ATTENTION_NEEDED' ? 'bg-amber-500/30 text-amber-300 border border-amber-500/50' :
                    'bg-rose-500/30 text-rose-300 border border-rose-500/50'
                  }`}>
                    {data.performanceLevel === 'EXCELLENT' ? 'أداء ممتاز 🚀' :
                     data.performanceLevel === 'GOOD' ? 'أداء جيد ومستقر' :
                     data.performanceLevel === 'ATTENTION_NEEDED' ? 'يتطلب انتباهاً ⚠️' : 'حرج ومزدحم 🚨'}
                  </span>
                </div>
              </div>

              {/* Grid of Highlights, Bottlenecks & Recommendations */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                {/* Highlights */}
                <div className="p-3.5 rounded-2xl bg-indigo-950/60 border border-indigo-500/20 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-black text-emerald-400">
                    <CheckCircle2 size={16} />
                    نقاط القوة والإيجابيات
                  </div>
                  <ul className="space-y-1.5 text-xs text-indigo-100/90 list-disc pr-4">
                    {data.highlights?.map((h: string, i: number) => (
                      <li key={i}>{h}</li>
                    ))}
                  </ul>
                </div>

                {/* Bottlenecks */}
                <div className="p-3.5 rounded-2xl bg-indigo-950/60 border border-indigo-500/20 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-black text-amber-400">
                    <ShieldAlert size={16} />
                    العوائق والتأخيرات المرصودة
                  </div>
                  <ul className="space-y-1.5 text-xs text-indigo-100/90 list-disc pr-4">
                    {data.bottlenecks?.map((b: string, i: number) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                </div>

                {/* Recommendations */}
                <div className="p-3.5 rounded-2xl bg-indigo-950/60 border border-indigo-500/20 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-black text-primary-400">
                    <Lightbulb size={16} />
                    توصيات زيادة الأرباح
                  </div>
                  <ul className="space-y-1.5 text-xs text-indigo-100/90 list-disc pr-4">
                    {data.recommendations?.map((r: string, i: number) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </>
          ) : (
            <div className="text-center py-4 text-xs text-indigo-200">
              اضغط على "تحديث التحليل" للحصول على تقرير ذكاء الأعمال الفوري لمتاجرك.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
