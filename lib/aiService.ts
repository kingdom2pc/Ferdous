import { AIDiagnosisResult, AIImageInspectionResult } from '../types';

export interface DiagnoseParams {
  deviceType?: string;
  deviceBrand?: string;
  deviceModel?: string;
  issueDescription: string;
  technicianNotes?: string;
  customApiKey?: string;
}

export interface ImageInspectParams {
  imageBase64: string;
  mimeType?: string;
  deviceBrand?: string;
  deviceModel?: string;
  notes?: string;
  customApiKey?: string;
}

export interface RefineTextParams {
  text: string;
  type?: 'technical_issue' | 'technician_notes' | 'customer_summary';
  deviceBrand?: string;
  deviceModel?: string;
  customApiKey?: string;
}

export interface WhatsAppDraftParams {
  customerName: string;
  deviceBrand?: string;
  deviceModel?: string;
  ticketId: string;
  status: string;
  totalCost?: number;
  remainingAmount?: number;
  issueDescription?: string;
  storeName?: string;
  customApiKey?: string;
}

export interface DashboardInsightsParams {
  stats: any;
  ticketsSummary: any[];
  deliveredUnpaidCount: number;
  customApiKey?: string;
}

export interface ChatMessageParams {
  message: string;
  history?: Array<{ role: 'user' | 'model'; text: string }>;
  context?: any;
  customApiKey?: string;
}

export const aiService = {
  async getStatus(): Promise<{ available: boolean; model: string }> {
    try {
      const res = await fetch('/api/ai/status');
      if (!res.ok) throw new Error('Status check failed');
      const data = await res.json();
      return { available: data.available, model: data.model };
    } catch {
      return { available: false, model: 'gemini-3.6-flash' };
    }
  },

  async testConnection(customApiKey?: string): Promise<{ success: boolean; message: string; latencyMs?: number; model?: string }> {
    const res = await fetch('/api/ai/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customApiKey }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'تعذر الاتصال بخادم الذكاء الاصطناعي');
    }
    return data;
  },

  async diagnose(params: DiagnoseParams): Promise<AIDiagnosisResult> {
    const res = await fetch('/api/ai/diagnose', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'تعذر الحصول على تشخيص الذكاء الاصطناعي');
    }
    return data.data;
  },

  async inspectImage(params: ImageInspectParams): Promise<AIImageInspectionResult> {
    const res = await fetch('/api/ai/inspect-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'تعذر فحص الصورة بواسطة الذكاء الاصطناعي');
    }
    return data.data;
  },

  async refineText(params: RefineTextParams): Promise<string> {
    const res = await fetch('/api/ai/refine-text', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'تعذر تحسين النص');
    }
    return data.refinedText;
  },

  async draftWhatsApp(params: WhatsAppDraftParams): Promise<string> {
    const res = await fetch('/api/ai/whatsapp-draft', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'تعذر صياغة رسالة الواتساب');
    }
    return data.message;
  },

  async getDashboardInsights(params: DashboardInsightsParams): Promise<any> {
    const res = await fetch('/api/ai/dashboard-insights', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'تعذر تحليل أداء لوحة التحكم');
    }
    return data.data;
  },

  async getCustomerInsight(params: { customer: any; tickets?: any[]; [key: string]: any }): Promise<any> {
    const res = await fetch('/api/ai/customer-insight', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'تعذر تحليل بيانات العميل');
    }
    return data.data;
  },

  async chat(params: ChatMessageParams): Promise<string> {
    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'تعذر الاتصال بالمساعد الذكي');
    }
    return data.reply;
  },
};
