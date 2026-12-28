import React, { useState, useRef, useEffect } from 'react';
import { Sparkles, X, Send, Bot, User, Trash2, RefreshCw, AlertCircle, Check, Copy, MessageSquare, Wrench, ChevronDown } from 'lucide-react';
import { aiService } from '../lib/aiService';
import { AICoPilotMessage, StoreSettings, Ticket, Customer } from '../types';

interface AICoPilotProps {
  storeSettings: StoreSettings;
  currentView: string;
  tickets?: Ticket[];
  customers?: Customer[];
}

export const AICoPilot: React.FC<AICoPilotProps> = ({
  storeSettings,
  currentView,
  tickets = [],
  customers = []
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<AICoPilotMessage[]>(() => {
    try {
      const saved = localStorage.getItem('repair_copilot_messages');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [
      {
        id: '1',
        role: 'model',
        text: 'مرحباً بك! أنا "Smart AI" مساعدك الذكي المتخصص في صيانة الأجهزة وإدارة الورشة. كيف يمكنني مساعدتك اليوم؟ يمكنك سؤالي عن تشخيص أعطال البوردات، فك الأجهزة المعقدة، مسارات الباور، أو استخراج أرقام ومؤشرات الورشة.',
        timestamp: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
      }
    ];
  });
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem('repair_copilot_messages', JSON.stringify(messages));
    } catch {}
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen]);

  const quickPrompts = [
    { label: '🔍 تشخيص عطل شحن لا يشحن', prompt: 'ما هي خطوات تشخيص هاتف لا يستجيب للشحن إطلاقاً وسحب التيار صفر أمبير على التيستر؟' },
    { label: '📱 فك شاشة منحنية بأمان', prompt: 'ما هي الطريقة الآمنة لفك شاشات سامسونج المنحنية OLED دون إتلاف الفلاتة أو كسر الزجاج؟' },
    { label: '⚡ قصر في خط VDD_MAIN', prompt: 'كيف أحدد المكثف التالف المسبب للشورت في خط التغذية الرئيسي بالبوردة باستخدام الكاميرا الحرارية أو الروسين؟' },
    { label: '📊 تحليل ضغط عمل الورشة', prompt: 'لدينا عدد من التذاكر قيد الصيانة، ما هي أهم النصائح لتسريع تسليم الأجهزة وزيادة رضا العملاء؟' },
    { label: '💬 رسالة اعتذار تأخير قطع', prompt: 'صغ لي رسالة واتساب راقية للعميل للاعتذار بلطف عن تأخر وصول شاشة أصلية وتحديد موعد جديد.' }
  ];

  const handleSend = async (userText?: string) => {
    const textToSend = userText || input;
    if (!textToSend.trim() || loading) return;

    const userMsg: AICoPilotMessage = {
      id: Date.now().toString(),
      role: 'user',
      text: textToSend.trim(),
      timestamp: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!userText) setInput('');
    setLoading(true);

    try {
      const safeTicketsList = Array.isArray(tickets) ? tickets : [];
      const safeCustomersList = Array.isArray(customers) ? customers : [];
      const activeTicketsCount = safeTicketsList.filter(t => t.status !== 'DELIVERED' && t.status !== 'CANCELLED').length;
      const context = {
        storeName: storeSettings.name,
        currentView,
        totalTickets: safeTicketsList.length,
        activeTicketsCount,
        totalCustomers: safeCustomersList.length,
      };

      const reply = await aiService.chat({
        message: textToSend,
        history: messages.map(m => ({ role: m.role, text: m.text })),
        context,
        customApiKey: storeSettings.apiKeys?.geminiApiKey,
      });

      const modelMsg: AICoPilotMessage = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: reply,
        timestamp: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, modelMsg]);
    } catch (err: any) {
      const errorMsg: AICoPilotMessage = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: `⚠️ عذراً، حدث خطأ أثناء معالجة الطلب: ${err.message || 'يرجى التحقق من مفتاح Gemini API'}.`,
        timestamp: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const clearChat = () => {
    if (window.confirm('هل ترغب في مسح سجل محادثة المساعد الذكي؟')) {
      const initial: AICoPilotMessage = {
        id: '1',
        role: 'model',
        text: 'تم بدء محادثة جديدة. جاهز لمساعدتك في أي استفسار فني أو تشغيلي!',
        timestamp: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages([initial]);
      try {
        localStorage.removeItem('repair_copilot_messages');
      } catch {}
    }
  };

  return (
    <>
      {/* Floating Trigger Button */}
      <button
        id="ai-copilot-trigger"
        onClick={() => setIsOpen(!isOpen)}
        className={`fixed bottom-6 left-6 z-40 flex items-center gap-2.5 px-4 py-3 rounded-full shadow-2xl transition-all duration-300 transform hover:scale-105 active:scale-95 group ${
          isOpen
            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
            : 'bg-gradient-to-r from-blue-600 via-indigo-600 to-primary-600 text-white hover:shadow-indigo-500/40 hover:shadow-xl'
        }`}
        title="مساعد الذكاء الاصطناعي الفني والتشغيلي (Smart AI)"
      >
        <div className="relative">
          <Sparkles className="w-5 h-5 animate-pulse text-amber-300" />
          <span className="absolute -top-1 -right-1 w-2 h-2 bg-emerald-400 rounded-full animate-ping"></span>
        </div>
        <span className="font-bold text-sm tracking-tight hidden sm:inline">
          مساعد الذكاء الاصطناعي
        </span>
        <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-white/20 text-white">
          AI
        </span>
      </button>

      {/* Slide-in Chat Drawer / Window */}
      {isOpen && (
        <div 
          id="ai-copilot-drawer"
          className="fixed bottom-20 left-4 sm:left-6 z-50 w-[94vw] sm:w-[420px] md:w-[460px] h-[600px] max-h-[85vh] bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-indigo-100 dark:border-slate-800 flex flex-col overflow-hidden animate-fade-in backdrop-blur-xl"
        >
          {/* Header */}
          <div className="p-4 bg-gradient-to-r from-indigo-900 via-slate-900 to-slate-950 text-white flex items-center justify-between border-b border-indigo-900/50">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-indigo-500 to-primary-500 flex items-center justify-center shadow-md">
                <Sparkles className="w-5 h-5 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-extrabold text-sm tracking-tight text-white">مساعد Smart AI</h3>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-indigo-500/30 text-indigo-200 border border-indigo-400/30">
                    Gemini 3.8 Flash
                  </span>
                </div>
                <p className="text-[11px] text-slate-300">استشارات صيانة اللوحات وإدارة الورشة</p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={clearChat}
                className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-colors"
                title="مسح المحادثة"
              >
                <Trash2 size={16} />
              </button>
              <button
                onClick={() => setIsOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
                title="إغلاق"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Quick Prompts Carousel */}
          <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border-b border-gray-100 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto custom-scrollbar shrink-0 text-xs">
            <span className="text-[10px] font-bold text-gray-400 dark:text-slate-400 shrink-0 px-1">مقترحات:</span>
            {quickPrompts.map((qp, i) => (
              <button
                key={i}
                disabled={loading}
                onClick={() => handleSend(qp.prompt)}
                className="shrink-0 px-2.5 py-1 bg-white dark:bg-slate-700 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-gray-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-300 rounded-lg border border-gray-200 dark:border-slate-600 text-[11px] font-medium transition-colors shadow-2xs whitespace-nowrap"
              >
                {qp.label}
              </button>
            ))}
          </div>

          {/* Messages Area */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-gray-50/50 dark:bg-slate-900/50 custom-scrollbar">
            {messages.map((m) => {
              const isModel = m.role === 'model';
              const isCopied = copiedId === m.id;
              return (
                <div
                  key={m.id}
                  className={`flex gap-2.5 ${isModel ? 'justify-start' : 'justify-end'}`}
                >
                  {isModel && (
                    <div className="w-7 h-7 rounded-xl bg-indigo-100 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 mt-1 border border-indigo-200 dark:border-indigo-800">
                      <Bot size={15} />
                    </div>
                  )}

                  <div className={`max-w-[85%] rounded-2xl p-3.5 text-xs leading-relaxed relative group shadow-2xs ${
                    isModel
                      ? 'bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 border border-gray-200/80 dark:border-slate-700/80'
                      : 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-br-none'
                  }`}>
                    <div className="whitespace-pre-wrap font-normal">{m.text}</div>
                    
                    <div className="flex items-center justify-between gap-2 mt-2 pt-1 border-t border-gray-100 dark:border-slate-700/50 text-[10px] text-gray-400 dark:text-slate-400">
                      <span>{m.timestamp}</span>
                      {isModel && (
                        <button
                          onClick={() => handleCopy(m.id, m.text)}
                          className="flex items-center gap-1 hover:text-indigo-500 transition-colors"
                          title="نسخ الرد"
                        >
                          {isCopied ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                          <span>{isCopied ? 'تم النسخ' : 'نسخ'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {!isModel && (
                    <div className="w-7 h-7 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 mt-1 shadow-sm">
                      <User size={14} />
                    </div>
                  )}
                </div>
              );
            })}

            {loading && (
              <div className="flex items-center gap-2.5 text-xs text-gray-500 dark:text-slate-400 bg-white dark:bg-slate-800 p-3 rounded-2xl border border-gray-200 dark:border-slate-700 max-w-[70%]">
                <Sparkles size={16} className="text-indigo-500 animate-spin" />
                <span className="font-medium animate-pulse">جاري التفكير وصياغة الحل الهندسي...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Bar */}
          <div className="p-3 bg-white dark:bg-slate-900 border-t border-gray-200 dark:border-slate-800 shrink-0">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="اسأل الذكاء الاصطناعي عن أي عطل أو دائرة أو كود..."
                disabled={loading}
                className="flex-1 px-3.5 py-2.5 text-xs bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 text-gray-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="p-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-xl hover:from-blue-700 hover:to-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-sm shrink-0"
                title="إرسال"
              >
                <Send size={15} />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
