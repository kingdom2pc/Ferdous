import React, { useState, useEffect } from 'react';
import { Sparkles, X, Star, MessageCircle, Copy, Check, TrendingUp, Gift, HeartHandshake, Loader2, AlertCircle } from 'lucide-react';
import { aiService } from '../lib/aiService';
import { Customer, Ticket, StoreSettings } from '../types';

interface AICustomerLoyaltyModalProps {
  isOpen: boolean;
  onClose: () => void;
  customer: Customer | null;
  customerTickets: Ticket[];
  storeSettings: StoreSettings;
}

export const AICustomerLoyaltyModal: React.FC<AICustomerLoyaltyModalProps> = ({
  isOpen,
  onClose,
  customer,
  customerTickets,
  storeSettings,
}) => {
  const [loading, setLoading] = useState(false);
  const [insight, setInsight] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen && customer) {
      loadInsight();
    } else {
      setInsight(null);
      setError(null);
    }
  }, [isOpen, customer]);

  if (!isOpen || !customer) return null;

  const totalSpent = customerTickets.reduce((sum, t) => sum + (t.paidAmount || 0), 0);
  const devices = Array.from(new Set(customerTickets.map(t => `${t.deviceBrand} ${t.deviceModel}`).filter(Boolean)));
  const lastTicket = customerTickets.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];

  const loadInsight = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await aiService.getCustomerInsight({
        customer: {
          name: customer.name,
          phone: customer.phone,
          address: customer.address,
          notes: customer.notes,
        },
        tickets: customerTickets,
        ticketsCount: customerTickets.length,
        totalSpent,
        devicesRepaired: devices,
        lastVisitDate: lastTicket ? new Date(lastTicket.createdAt).toLocaleDateString('ar-EG') : undefined,
        customApiKey: storeSettings.apiKeys?.geminiApiKey,
      });
      setInsight(res);
    } catch (err: any) {
      setError(err.message || 'فشل توليد تحليل ولاء العميل');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSendWhatsApp = (text: string) => {
    let cleanPhone = customer.phone.replace(/[^\d]/g, '');
    if (cleanPhone.startsWith('00')) cleanPhone = cleanPhone.substring(2);
    if (cleanPhone.startsWith('05') && cleanPhone.length === 10) cleanPhone = '966' + cleanPhone.substring(1);
    window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`, '_blank');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md animate-fade-in">
      <div className="bg-white dark:bg-slate-900 w-full max-w-2xl max-h-[90vh] rounded-3xl shadow-2xl border border-gray-100 dark:border-slate-800 flex flex-col overflow-hidden">
        
        {/* Header */}
        <div className="p-5 bg-gradient-to-r from-violet-700 via-purple-700 to-indigo-700 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20">
              <Sparkles className="w-5 h-5 text-amber-300 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-extrabold tracking-tight text-white">تحليل ولاء العميل وعروض الاحتفاظ بالذكاء الاصطناعي</h2>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-white/20 text-white">
                  Gemini 3.8
                </span>
              </div>
              <p className="text-xs text-purple-200 mt-0.5">
                العميل: {customer.name} ({customerTickets.length} تذاكر صيانة - {totalSpent.toLocaleString()} ر.س)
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

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 custom-scrollbar space-y-4">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-gray-500 dark:text-slate-400">
              <Loader2 size={28} className="animate-spin text-purple-600" />
              <p className="text-xs font-bold animate-pulse">جاري تحليل سلوك العميل وتوليد عرض ولاء مخصص...</p>
            </div>
          ) : error ? (
            <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded-2xl text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle size={18} className="shrink-0" />
              <span>{error}</span>
            </div>
          ) : insight ? (
            <div className="space-y-4 animate-fade-in">
              {/* Loyalty Status Card */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 flex items-center justify-between">
                <div>
                  <span className="text-xs text-gray-500 dark:text-slate-400 block mb-0.5">تصنيف ولاء العميل:</span>
                  <div className="text-sm font-black text-gray-800 dark:text-white flex items-center gap-2">
                    <Star size={16} className="text-amber-500 fill-amber-500" />
                    <span>
                      {insight.loyaltyLevel === 'VIP_LOYAL' ? 'عميل ذهبي مميز (VIP Loyal)' :
                       insight.loyaltyLevel === 'REGULAR' ? 'عميل معتاد وموثوق' :
                       insight.loyaltyLevel === 'AT_RISK' ? 'عميل محتمل فقده (يتطلب متابعة)' : 'عميل جديد'}
                    </span>
                  </div>
                </div>

                <span className={`px-3 py-1 rounded-full text-xs font-black uppercase ${
                  insight.loyaltyLevel === 'VIP_LOYAL' ? 'bg-amber-500 text-white' :
                  insight.loyaltyLevel === 'REGULAR' ? 'bg-blue-500 text-white' :
                  insight.loyaltyLevel === 'AT_RISK' ? 'bg-rose-500 text-white' :
                  'bg-emerald-500 text-white'
                }`}>
                  {insight.loyaltyLevel}
                </span>
              </div>

              {/* Retention Advice */}
              <div className="p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/40">
                <div className="flex items-center gap-2 text-indigo-900 dark:text-indigo-200 font-bold text-xs mb-1.5">
                  <HeartHandshake size={16} className="text-indigo-600 dark:text-indigo-400" />
                  توصية الاستشاري الذكي للاحتفاظ بالعميل:
                </div>
                <p className="text-xs text-gray-700 dark:text-slate-200 leading-relaxed">
                  {insight.retentionAdvice}
                </p>
              </div>

              {/* Recommended Offer */}
              <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-100 dark:border-emerald-900/40">
                <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200 font-bold text-xs mb-1.5">
                  <Gift size={16} className="text-emerald-600 dark:text-emerald-400" />
                  العرض المقترح للعميل:
                </div>
                <p className="text-xs text-gray-700 dark:text-slate-200 leading-relaxed font-semibold">
                  {insight.recommendedOffer}
                </p>
              </div>

              {/* Ready-to-send WhatsApp Message */}
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-gray-700 dark:text-slate-200 flex items-center gap-1.5">
                    <MessageCircle size={15} className="text-emerald-500" />
                    صياغة رسالة واتساب مخصصة:
                  </span>

                  <button
                    onClick={() => handleCopy(insight.suggestedWhatsAppMessage)}
                    className="flex items-center gap-1 text-[11px] text-gray-500 hover:text-indigo-600 transition-colors"
                  >
                    {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                    <span>{copied ? 'تم النسخ' : 'نسخ النص'}</span>
                  </button>
                </div>

                <div className="p-3.5 bg-gray-50 dark:bg-slate-900 rounded-xl text-xs text-gray-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed border border-gray-100 dark:border-slate-800">
                  {insight.suggestedWhatsAppMessage}
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    onClick={() => handleSendWhatsApp(insight.suggestedWhatsAppMessage)}
                    className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-md hover:scale-[1.01] active:scale-[0.99]"
                  >
                    <MessageCircle size={15} />
                    إرسال الرسالة عبر واتساب الآن
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="p-4 bg-gray-50 dark:bg-slate-800/80 border-t border-gray-100 dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-gray-600 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700 rounded-xl transition-colors"
          >
            إغلاق
          </button>
        </div>

      </div>
    </div>
  );
};
