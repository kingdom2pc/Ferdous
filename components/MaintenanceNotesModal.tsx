import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  X,
  Check,
  StickyNote,
  User,
  Clock,
  Smartphone,
  Sparkles,
  Trash2,
  FileText,
  Calendar,
  CheckCircle2,
} from "lucide-react";
import { Ticket } from "../types";

interface MaintenanceNotesModalProps {
  ticket: Ticket | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updatedTicket: Ticket) => void;
}

const QUICK_TAGS = [
  "تم فحص الجهاز وتحديد العطل بنجاح",
  "بانتظار وصول قطعة الغيار المطلوبة",
  "تم استبدال القطعة واختبار عمل الجهاز",
  "تم عمل صيانة وقائية وتنظيف شامل",
  "تم عمل سوفت وير وفحص النظام بالكامل",
  "تمت الصيانة بنجاح والجهاز جاهز للتسليم",
  "تم إبلاغ العميل بتكلفة الصيانة",
];

export const MaintenanceNotesModal: React.FC<MaintenanceNotesModalProps> = ({
  ticket,
  isOpen,
  onClose,
  onSave,
}) => {
  const [activeTab, setActiveTab] = useState<"technician" | "internal">("technician");
  const [technicianNotes, setTechnicianNotes] = useState("");
  const [internalNotes, setInternalNotes] = useState("");
  const [isSavedRecently, setIsSavedRecently] = useState(false);

  useEffect(() => {
    if (ticket && isOpen) {
      setTechnicianNotes(ticket.technicianNotes || "");
      setInternalNotes(ticket.notes || "");
      setIsSavedRecently(false);
      // If technician notes are empty but internal notes exist, open internal tab
      if (!ticket.technicianNotes?.trim() && ticket.notes?.trim()) {
        setActiveTab("internal");
      } else {
        setActiveTab("technician");
      }
    }
  }, [ticket, isOpen]);

  if (!isOpen || !ticket) return null;

  const handleSave = () => {
    const updatedTicket: Ticket = {
      ...ticket,
      technicianNotes: technicianNotes.trim(),
      notes: internalNotes.trim(),
      updatedAt: new Date().toISOString(),
    };
    onSave(updatedTicket);
    setIsSavedRecently(true);
    setTimeout(() => {
      onClose();
    }, 250);
  };

  const handleAddTimestamp = () => {
    const now = new Date();
    const formatted = `[${now.toLocaleDateString("ar-SA")} ${now.toLocaleTimeString("ar-SA", {
      hour: "2-digit",
      minute: "2-digit",
    })}] `;

    if (activeTab === "technician") {
      setTechnicianNotes((prev) => (prev ? `${prev}\n${formatted}` : formatted));
    } else {
      setInternalNotes((prev) => (prev ? `${prev}\n${formatted}` : formatted));
    }
  };

  const handleAppendTag = (tagText: string) => {
    if (activeTab === "technician") {
      setTechnicianNotes((prev) => (prev ? `${prev}\n• ${tagText}` : `• ${tagText}`));
    } else {
      setInternalNotes((prev) => (prev ? `${prev}\n• ${tagText}` : `• ${tagText}`));
    }
  };

  const handleClearCurrent = () => {
    if (activeTab === "technician") {
      setTechnicianNotes("");
    } else {
      setInternalNotes("");
    }
  };

  const hasTechNotes = Boolean(technicianNotes.trim());
  const hasIntNotes = Boolean(internalNotes.trim());
  const hasAnyNotes = hasTechNotes || hasIntNotes;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      handleSave();
    } else if (e.key === "Escape") {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm transition-all"
        dir="rtl"
        onKeyDown={handleKeyDown}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="relative w-full max-w-2xl bg-white dark:bg-slate-900 border border-amber-500/20 dark:border-amber-400/20 shadow-2xl rounded-2xl overflow-hidden flex flex-col max-h-[92vh]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="relative px-5 py-4 border-b border-gray-100 dark:border-slate-800 bg-gradient-to-r from-amber-500/10 via-orange-500/5 to-transparent flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="relative p-2.5 rounded-xl bg-amber-500 text-white shadow-md shadow-amber-500/30 flex items-center justify-center">
                <StickyNote className="w-5 h-5" />
                {hasAnyNotes && (
                  <span className="absolute -top-1 -right-1 flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-600" />
                  </span>
                )}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-black text-gray-900 dark:text-white">
                    ملاحظات الصيانة والتشخيص
                  </h3>
                  <span className="px-2 py-0.5 text-xs font-mono font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 rounded-md border border-amber-200 dark:border-amber-800/60">
                    #{ticket.id}
                  </span>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  عرض وتعديل الملاحظات الفنية المباشرة للتذكرة
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
              title="إغلاق (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Ticket Quick Info Bar */}
          <div className="px-5 py-2.5 bg-slate-50/80 dark:bg-slate-800/40 border-b border-gray-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="flex items-center gap-1.5 font-bold text-gray-700 dark:text-gray-300">
                <Smartphone className="w-3.5 h-3.5 text-blue-500" />
                {ticket.deviceBrand} {ticket.deviceModel}
              </span>
              <span className="text-gray-300 dark:text-slate-600">|</span>
              <span className="flex items-center gap-1.5 font-medium text-gray-600 dark:text-gray-400">
                <User className="w-3.5 h-3.5 text-emerald-500" />
                {ticket.customerName}
              </span>
              {ticket.technicianName && (
                <>
                  <span className="text-gray-300 dark:text-slate-600">|</span>
                  <span className="flex items-center gap-1.5 font-medium text-gray-600 dark:text-gray-400">
                    <User className="w-3.5 h-3.5 text-amber-500" />
                    الفني: {ticket.technicianName}
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              {ticket.updatedAt && (
                <span className="flex items-center gap-1 text-[11px] text-gray-400 dark:text-gray-500">
                  <Clock className="w-3 h-3" />
                  آخر تحديث: {new Date(ticket.updatedAt).toLocaleTimeString("ar-SA", { hour: "2-digit", minute: "2-digit" })}
                </span>
              )}
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="px-5 pt-3 pb-1 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab("technician")}
                className={`relative px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
                  activeTab === "technician"
                    ? "bg-amber-500 text-white shadow-sm shadow-amber-500/30"
                    : "text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800"
                }`}
              >
                <StickyNote className="w-3.5 h-3.5" />
                <span>تقرير وملاحظات الصيانة</span>
                {hasTechNotes && (
                  <span
                    className={`w-2 h-2 rounded-full ${
                      activeTab === "technician" ? "bg-white" : "bg-amber-500"
                    }`}
                  />
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("internal")}
                className={`relative px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
                  activeTab === "internal"
                    ? "bg-amber-500 text-white shadow-sm shadow-amber-500/30"
                    : "text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800"
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>ملاحظات إضافية / خاصة</span>
                {hasIntNotes && (
                  <span
                    className={`w-2 h-2 rounded-full ${
                      activeTab === "internal" ? "bg-white" : "bg-amber-500"
                    }`}
                  />
                )}
              </button>
            </div>

            {/* Quick Actions */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleAddTimestamp}
                className="px-2.5 py-1 text-xs font-semibold rounded-lg border border-gray-200 dark:border-slate-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors flex items-center gap-1"
                title="إدراج التاريخ والوقت الحالي"
              >
                <Calendar className="w-3 h-3 text-amber-500" />
                <span>ختم الوقت</span>
              </button>

              {((activeTab === "technician" && hasTechNotes) ||
                (activeTab === "internal" && hasIntNotes)) && (
                <button
                  type="button"
                  onClick={handleClearCurrent}
                  className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors"
                  title="مسح الحقل الحالي"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Body Content */}
          <div className="p-5 overflow-y-auto space-y-4 flex-1">
            {/* Quick Suggestion Chips */}
            <div>
              <div className="flex items-center gap-1 text-[11px] font-bold text-gray-500 dark:text-gray-400 mb-2">
                <Sparkles className="w-3 h-3 text-amber-500" />
                <span>عبارات سريعة للاقتراح والإدراج:</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_TAGS.map((tag, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleAppendTag(tag)}
                    className="px-2.5 py-1 text-[11px] font-medium rounded-lg bg-gray-100 hover:bg-amber-100 dark:bg-slate-800 dark:hover:bg-amber-950/50 text-gray-700 dark:text-gray-300 hover:text-amber-800 dark:hover:text-amber-300 border border-gray-200/60 dark:border-slate-700/60 transition-all active:scale-95 text-right"
                  >
                    + {tag}
                  </button>
                ))}
              </div>
            </div>

            {/* Main Textarea */}
            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">
                {activeTab === "technician"
                  ? "نص ملاحظات الصيانة وتقرير الفني:"
                  : "نص الملاحظات الإضافية / الخاصة بالتذكرة:"}
              </label>

              <div className="relative">
                <textarea
                  autoFocus
                  rows={7}
                  value={activeTab === "technician" ? technicianNotes : internalNotes}
                  onChange={(e) =>
                    activeTab === "technician"
                      ? setTechnicianNotes(e.target.value)
                      : setInternalNotes(e.target.value)
                  }
                  placeholder={
                    activeTab === "technician"
                      ? "اكتب هنا تفاصيل الفحص، حالة العطل، خطوات الإصلاح المتبعة، توصيات الفني، أو أية معلومات تخص صيانة الجهاز..."
                      : "اكتب هنا أية ملاحظات إضافية خاصة بالمحل أو العميل..."
                  }
                  className="w-full px-3.5 py-3 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 text-sm leading-relaxed outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition-all resize-y min-h-[140px]"
                />
              </div>

              <div className="flex items-center justify-between mt-1.5 text-[11px] text-gray-400">
                <span>
                  {activeTab === "technician" ? technicianNotes.length : internalNotes.length}{" "}
                  حرف
                </span>
                <span className="hidden sm:inline">
                  اضغط <kbd className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 font-mono text-[10px]">Ctrl + Enter</kbd> للحفظ السريع
                </span>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="px-5 py-3.5 bg-gray-50 dark:bg-slate-850 border-t border-gray-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white hover:bg-gray-200/60 dark:hover:bg-slate-800 rounded-xl transition-colors"
            >
              إلغاء
            </button>

            <button
              type="button"
              onClick={handleSave}
              className={`px-5 py-2.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 shadow-md ${
                isSavedRecently
                  ? "bg-emerald-600 text-white shadow-emerald-600/30"
                  : "bg-amber-500 hover:bg-amber-600 text-white shadow-amber-500/30 hover:scale-105 active:scale-95"
              }`}
            >
              {isSavedRecently ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>تم الحفظ!</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>حفظ الملاحظات</span>
                </>
              )}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
