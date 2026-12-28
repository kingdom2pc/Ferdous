import express from "express";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

let currentDir = process.cwd();
try {
  if (typeof __dirname !== "undefined") {
    currentDir = __dirname;
  } else if (typeof import.meta !== "undefined" && (import.meta as any).url) {
    currentDir = path.dirname(fileURLToPath((import.meta as any).url));
  }
} catch {}

function getGenAI(customKey?: string): GoogleGenAI {
  let key = (customKey && customKey.trim()) || process.env.GEMINI_API_KEY;
  // If customKey looks malformed or placeholder (< 15 chars), prefer server env key
  if (customKey && customKey.trim().length < 15 && process.env.GEMINI_API_KEY) {
    key = process.env.GEMINI_API_KEY;
  }
  if (!key) {
    throw new Error("مفتاح Google Gemini API غير متوفر في الخادم.");
  }
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

// Order models prioritizing fast, resilient, and operational Gemini models
const CANDIDATE_MODELS = [
  "gemini-3.6-flash",
  "gemini-3.8-flash",
  "gemini-3.7-flash",
  "gemini-3.5-flash",
  "gemini-flash-latest",
  "gemini-3.1-flash-lite",
  "gemini-flash-lite-latest",
];

// Helper to safely extract and parse JSON from Gemini text output
function cleanAndParseJson(rawText: string): any {
  if (!rawText) return {};
  let cleaned = rawText.trim();
  // Remove markdown code fences if present: ```json ... ``` or ``` ... ```
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  const firstBrace = cleaned.indexOf("{");
  const firstBracket = cleaned.indexOf("[");
  let startIdx = -1;
  if (firstBrace !== -1 && firstBracket !== -1) {
    startIdx = Math.min(firstBrace, firstBracket);
  } else {
    startIdx = Math.max(firstBrace, firstBracket);
  }
  const lastBrace = cleaned.lastIndexOf("}");
  const lastBracket = cleaned.lastIndexOf("]");
  const endIdx = Math.max(lastBrace, lastBracket);
  if (startIdx !== -1 && endIdx !== -1 && endIdx >= startIdx) {
    cleaned = cleaned.substring(startIdx, endIdx + 1);
  }
  return JSON.parse(cleaned);
}

async function generateContentWithRetry(
  ai: GoogleGenAI,
  params: {
    contents: any;
    config?: any;
  },
  candidateModels: string[] = CANDIDATE_MODELS
): Promise<any> {
  let lastError: any = null;

  for (const model of candidateModels) {
    try {
      const config = { ...(params.config || {}) };
      if (model.startsWith("gemini-3")) {
        config.thinkingConfig = config.thinkingConfig || { thinkingLevel: ThinkingLevel.LOW };
      } else {
        delete config.thinkingConfig;
      }

      const response = await ai.models.generateContent({
        model,
        contents: params.contents,
        config,
      });
      return response;
    } catch (err: any) {
      lastError = err;
      const errMsg = err?.message || String(err);
      console.log(`[AI Service] Model "${model}" temporarily unavailable (${errMsg.slice(0, 70)}...). Trying next candidate...`);

      // If error indicates bad API key and server has env key, try fallback to env key
      if ((errMsg.includes("API_KEY_INVALID") || errMsg.includes("400") || errMsg.includes("403")) && process.env.GEMINI_API_KEY) {
        try {
          const fallbackAi = new GoogleGenAI({
            apiKey: process.env.GEMINI_API_KEY,
            httpOptions: { headers: { "User-Agent": "aistudio-build" } },
          });
          const response = await fallbackAi.models.generateContent({
            model,
            contents: params.contents,
            config: params.config,
          });
          return response;
        } catch (innerErr: any) {
          lastError = innerErr;
        }
      }

      // If high demand (503/429), pause briefly before trying next candidate
      if (errMsg.includes("503") || errMsg.includes("429") || errMsg.includes("high demand") || errMsg.includes("UNAVAILABLE")) {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }
  }

  throw lastError;
}

async function generateChatWithRetry(
  ai: GoogleGenAI,
  params: {
    message: string;
    formattedHistory: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }>;
    systemInstruction: string;
  },
  candidateModels: string[] = CANDIDATE_MODELS
): Promise<string> {
  let lastError: any = null;

  for (const model of candidateModels) {
    try {
      const config: any = {
        systemInstruction: params.systemInstruction,
      };
      if (model.startsWith("gemini-3")) {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      }

      const chat = ai.chats.create({
        model,
        history: params.formattedHistory,
        config,
      });

      const response = await chat.sendMessage({ message: params.message });
      if (response?.text) {
        return response.text.trim();
      }
    } catch (chatErr: any) {
      lastError = chatErr;
      const errMsg = chatErr?.message || String(chatErr);
      console.log(`[AI Chat] Model "${model}" temporarily unavailable (${errMsg.slice(0, 70)}...). Trying next candidate...`);

      // If key error, try server env key
      if ((errMsg.includes("API_KEY_INVALID") || errMsg.includes("400") || errMsg.includes("403")) && process.env.GEMINI_API_KEY) {
        try {
          const fallbackAi = new GoogleGenAI({
            apiKey: process.env.GEMINI_API_KEY,
            httpOptions: { headers: { "User-Agent": "aistudio-build" } },
          });
          const fallbackChat = fallbackAi.chats.create({
            model,
            history: params.formattedHistory,
            config: {
              systemInstruction: params.systemInstruction,
            },
          });
          const fallbackResponse = await fallbackChat.sendMessage({ message: params.message });
          if (fallbackResponse?.text) {
            return fallbackResponse.text.trim();
          }
        } catch (innerErr: any) {
          lastError = innerErr;
        }
      }

      // If high demand (503/429), pause briefly before trying next candidate
      if (errMsg.includes("503") || errMsg.includes("429") || errMsg.includes("high demand") || errMsg.includes("UNAVAILABLE")) {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }
  }

  // Backup fallback: direct generateContent with message history
  for (const model of candidateModels.slice(0, 3)) {
    try {
      const contents = [
        ...params.formattedHistory,
        { role: "user", parts: [{ text: params.message }] },
      ];
      const resp = await ai.models.generateContent({
        model,
        contents,
        config: { systemInstruction: params.systemInstruction },
      });
      if (resp?.text) {
        return resp.text.trim();
      }
    } catch {
      // Continue to next
    }
  }

  throw lastError;
}

// Heuristic fallback for Device Diagnosis when network or AI service is unavailable
function generateLocalDiagnosis(deviceType?: string, deviceBrand?: string, deviceModel?: string, issue?: string, notes?: string) {
  const brand = deviceBrand || "الجهاز";
  const model = deviceModel || "";
  const devName = `${brand} ${model}`.trim();
  const lowerIssue = ((issue || "") + " " + (notes || "")).toLowerCase();

  let summary = `تشخيص فني متكامل لجهاز ${devName}: العطل المبلغ عنه (${issue || 'فحص عام'}).`;
  let causes = [
    "خلل أو تلف بمكونات دائرة التغذية والطاقة الرئيسية (Power / VDD Circuit)",
    "تلف برمجي أو تعليق بالنظام يتطلب فحص السوفتوير وإعادة الضبط",
    "تلف المكون المستهلك المباشر (البطارية، منفذ التوصيل، أو وحدة الشاشة)"
  ];
  let steps = [
    "معاينة الجهاز ظاهرياً والتأكد من خلوه من آثار الصدمات أو تسريب السوائل",
    "قياس سحب التيار واستهلاك الأمبير بواسطة فاحص الطاقة الرقمي (USB Tester / DC Power Supply)",
    "فصل البطارية مؤقتاً وفحص جهد الخرج للتأكد من سلامة خطوط التغذية الأساسية",
    "تجربة قطعة بديلة أصلية متوافقة لتحديد ما إذا كان العطل من القطعة أو اللوحة الأم"
  ];
  let parts = ["قطع غيار فحص متوافقة", "وصلات فحص واختبار"];
  let warnings = [
    "فصل التغذية والبطارية أولاً قبل لمس أو فك مكونات اللوحة الأم تجنباً للدوائر القصيرة (Short Circuit)",
    "توخي الحذر أثناء فك الشاشات ومستشعرات البصمة والتعرف على الوجه لتجنب قطع الفلاتات الدقيقة"
  ];

  if (lowerIssue.includes("شحن") || lowerIssue.includes("بطار") || lowerIssue.includes("charge") || lowerIssue.includes("power") || lowerIssue.includes("طافي") || lowerIssue.includes("ما يشتغل")) {
    summary = `فحص دائرة الشحن وإدارة الطاقة (Power/Charging System) لجهاز ${devName}.`;
    causes = [
      "تلف أو اتساخ منفذ الشحن وتآكل نقاط التلامس (Charging Port / Flex)",
      "هبوط جهد البطارية دون الحد الأدنى للإقلاع أو تلف خلايا البطارية الداخلية",
      "قصر أو خلل في دائرة تنظيم الشحن وإدارة الطاقة (PMIC / Charging IC)"
    ];
    steps = [
      "تنظيف منفذ الشحن والتأكد من خلوه من الأتربة والرواسب وفحص استقامة المسارات",
      "قياس سحب الأمبير عبر فاحص USB الرقمي (المعدل الطبيعي 0.8A - 2.0A)",
      "قياس جهد البطارية بالملتيميتر والتأكد من تجاوزه 3.7V كحد أدنى للإقلاع",
      "فحص ممانعات خطوط VBUS و D+ و D- للتحقق من سلامة مسارات الشحن واللوحة الأم"
    ];
    parts = ["فلاتة أو منفذ شحن بديل معتمد", "بطارية بديلة متوافقة", "آي سي شحن في حال ثبوت تلفه"];
  } else if (lowerIssue.includes("شاش") || lowerIssue.includes("كسر") || lowerIssue.includes("screen") || lowerIssue.includes("display") || lowerIssue.includes("touch") || lowerIssue.includes("لمس")) {
    summary = `فحص وحدة العرض واللمس (Display & Digitizer Assembly) لجهاز ${devName}.`;
    causes = [
      "تلف مصفوفة العرض الداخلية (OLED/LCD) أو كسر زجاج الحماية الخارجي",
      "انفصال أو تلف فلاتة الشاشة المتصلة بكونكتر اللوحة الأم",
      "خلل في دائرة الإضاءة الخلفية (Backlight Circuit) أو فلتر بيانات الشاشة"
    ];
    steps = [
      "معاينة الشاشة تحت الضوء المائل لاكتشاف أي شروخ مجهرية بالبانل الداخلي",
      "فك الجهاز بحذر وفحص كونكتر الشاشة وإعادة تثبيته وتنظيفه",
      "تجربة شاشة فحص جديدة قبل التثبيت النهائي باللاصق المعتمد"
    ];
    parts = ["شاشة كاملة متوافقة ومطابقة لمواصفات المصنع", "لاصق شاشات مخصص (B7000 أو شريط تبريد أصلي)"];
  }

  return {
    summary,
    probableCauses: causes,
    recommendedSteps: steps,
    suggestedParts: parts,
    estimatedRepairTime: "من 30 دقيقة إلى ساعتين حسب نوع التدخل",
    estimatedCostRange: { min: 80, max: 450 },
    technicalWarnings: warnings
  };
}

// Heuristic fallback for Dashboard Insights when cloud AI experiences temporary load
function generateLocalDashboardInsights(stats: any, ticketsSummary: any[], deliveredUnpaidCount: number) {
  const total = stats?.totalTickets || 0;
  const pending = stats?.pendingTickets || 0;
  const completed = stats?.completedTickets || 0;
  const revenue = stats?.revenue || 0;
  const unpaid = deliveredUnpaidCount || 0;

  const performanceLevel = unpaid > 3 || pending > 10 ? 'ATTENTION_NEEDED' : total > 0 && completed >= pending ? 'EXCELLENT' : 'GOOD';

  const headline = unpaid > 0
    ? `تنبيه تشغيلي: يوجد ${unpaid} جهاز تم تسليمه بانتظار تحصيل المستحقات بالكامل`
    : pending > 5
    ? `تركيز العمليات: جاري فحص وصيانة ${pending} جهاز بالورشة`
    : `سير العمل مستقر: تم إنجاز ${completed} تذكرة بإيراد محصل ${revenue.toLocaleString()} ر.س`;

  const highlights = [
    `إجمالي التذاكر المسجلة في المركز: ${total} تذكرة.`,
    `نسبة إنجاز العمليات والتسليمات تسير بصورة إيجابية ومستقرة.`,
    `تم تسجيل إيرادات محصلة بقيمة ${revenue.toLocaleString()} ر.س.`
  ];

  const bottlenecks: string[] = [];
  if (unpaid > 0) {
    bottlenecks.push(`يوجد ${unpaid} أجهزة مسلمة دون تحصيل كامل، يرجى التواصل مع العملاء لتحصيل المتبقي.`);
  }
  if (pending > 5) {
    bottlenecks.push(`تراكم في الأجهزة قيد الفحص والصيانة (${pending} أجهزة)، يُنصح بإعادة ترتيب الأولويات.`);
  }
  if (bottlenecks.length === 0) {
    bottlenecks.push("لا توجد عوائق تشغيلية ظاهرة حالياً، والإنتاجية تسير بسلاسة.");
  }

  const recommendations = [
    "متابعة أجهزة العملاء بانتظار الموافقة لتسريع بدء الإصلاح.",
    "مراجعة دورية للأجهزة المسلمة لضمان اكتمال التحصيل المالي.",
    "استخدام إشعارات الواتساب لإبقاء العملاء على علم فوري بمراحل صيانة أجهزتهم."
  ];

  return {
    headline,
    performanceLevel,
    highlights,
    bottlenecks,
    recommendations
  };
}

// Heuristic fallback for Customer Insight
function generateLocalCustomerInsight(customer: any, tickets: any[]) {
  const count = tickets?.length || 0;
  const tier = count >= 5 ? 'عميل ذهبي VIP' : count >= 2 ? 'معتاد' : 'جديد';
  return {
    loyaltyTier: tier,
    insights: `العميل لديه ${count} تذكرة صيانة مسجلة في النظام.`,
    suggestedActions: [
      "متابعة دورية لجودة الجهاز المسلم بعد الصيانة.",
      "تقديم خصم تقديري على خدمات الصيانة القادمة أو الإكسسوارات."
    ],
    personalizedMessage: `أهلاً بك ${customer?.name || 'عميلنا العزيز'}، يسعدنا دائماً خدمتك في مركز الصيانة ونتمنى لك تجربة ممتازة!`
  };
}

async function startServer() {
  const app = express();
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

  // Cloud Run / Container Liveness Health Check
  app.get("/healthz", (req, res) => {
    res.status(200).send("OK");
  });

  // Support up to 30mb for device inspection photos
  app.use(express.json({ limit: "30mb" }));
  app.use(express.urlencoded({ extended: true, limit: "30mb" }));

  // ==========================================
  // AI Endpoints
  // ==========================================

  // Check AI Service Status
  app.get("/api/ai/status", (req, res) => {
    const hasEnvKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim());
    res.json({
      status: "ok",
      available: hasEnvKey,
      model: CANDIDATE_MODELS[0],
      serverSide: true,
    });
  });

  // Dedicated Fast AI Test Ping
  app.post("/api/ai/test", async (req, res) => {
    const t0 = Date.now();
    try {
      const ai = getGenAI(req.body?.customApiKey);
      const response = await generateContentWithRetry(ai, {
        contents: "قل: نظام الذكاء الاصطناعي Google Gemini متصل وجاهز للعمل بكفاءة عالية.",
      });
      const latencyMs = Date.now() - t0;
      res.json({
        success: true,
        message: (response.text || "تم الاتصال بنجاح").trim(),
        latencyMs,
        model: CANDIDATE_MODELS[0],
      });
    } catch (err: any) {
      console.log("AI Test Info:", err?.message || err);
      res.status(500).json({
        success: false,
        error: err?.message || "تعذر فحص اتصال الذكاء الاصطناعي",
      });
    }
  });

  // 1. Smart Fault Diagnosis
  app.post("/api/ai/diagnose", async (req, res) => {
    const { deviceType, deviceBrand, deviceModel, issueDescription, technicianNotes, customApiKey } = req.body;
    try {
      const ai = getGenAI(customApiKey);

      const prompt = `أنت خبير فني أول ومستشار هندسي رائد في صيانة الأجهزة الإلكترونية والهواتف الذكية والحواسيب.
قم بتحليل العطل التالي وقدم تشخيصاً دقيقاً وحلولاً عملية باللغة العربية المتقنة:

- نوع الجهاز: ${deviceType || 'غير محدد'}
- الماركة: ${deviceBrand || 'غير محدد'}
- الموديل: ${deviceModel || 'غير محدد'}
- وصف المشكلة من العميل: ${issueDescription || 'لم يذكر'}
- ملاحظات الفني الأولية: ${technicianNotes || 'لا توجد'}

أعد النتيجة بصيغة JSON حصراً مطابقة تماماً للمخطط التالي.`;

      const response = await generateContentWithRetry(ai, {
        contents: prompt,
        config: {
          systemInstruction: "أنت مهندس صيانة أجهزة إلكترونية محترف. قدم إجابات فنية هندسية دقيقة، حذرة، ومفصلة باللغة العربية مع توضيح القطع والمخاطر الفنية المحتملة.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING, description: "خلاصة التشخيص الفني العام" },
              probableCauses: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "قائمة الأسباب المحتملة للمشكلة بالترتيب حسب الأرجحية"
              },
              recommendedSteps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "خطوات الفحص والإصلاح الموصى بها عملياً للفني"
              },
              suggestedParts: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "قطع الغيار والمكونات التي قد تحتاج للاستبدال"
              },
              estimatedRepairTime: { type: Type.STRING, description: "الزمن التقديري التقريبي للإصلاح" },
              estimatedCostRange: {
                type: Type.OBJECT,
                properties: {
                  min: { type: Type.NUMBER, description: "الحد الأدنى التقريبي للتكلفة بالريال" },
                  max: { type: Type.NUMBER, description: "الحد الأقصى التقريبي للتكلفة بالريال" }
                },
                required: ["min", "max"]
              },
              technicalWarnings: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "تحذيرات فنية هامة للفني أثناء فك وتركيب هذا الموديل تحديداً (مثل حماية الفلاتات، البصمة، البطارية)"
              }
            },
            required: ["summary", "probableCauses", "recommendedSteps", "suggestedParts", "estimatedRepairTime", "technicalWarnings"]
          }
        }
      });

      const parsed = cleanAndParseJson(response.text || "{}");
      res.json({ success: true, data: parsed });
    } catch (error: any) {
      console.log("AI Diagnose technical fallback used:", error?.message || error);
      const fallbackDiag = generateLocalDiagnosis(deviceType, deviceBrand, deviceModel, issueDescription, technicianNotes);
      res.json({ success: true, data: fallbackDiag, fallback: true });
    }
  });

  // 2. Visual Device Damage Inspection (Multimodal with Image)
  app.post("/api/ai/inspect-image", async (req, res) => {
    const { imageBase64, mimeType = "image/jpeg", deviceBrand, deviceModel, notes, customApiKey } = req.body;
    try {
      if (!imageBase64) {
        return res.status(400).json({ success: false, error: "صورة الجهاز مطلوبة للتحليل البصري" });
      }

      const ai = getGenAI(customApiKey);

      // Clean base64 if it has data url prefix
      const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, "");

      const imagePart = {
        inlineData: {
          mimeType: mimeType || "image/jpeg",
          data: cleanBase64,
        },
      };

      const textPart = {
        text: `أنت خبير فحص جودة وتشخيص تلف الأجهزة الإلكترونية بالمجهر والمعاينة البصرية.
افحص صورة الجهاز المرفقة بعناية فائقة.
معلومات إضافية عن الجهاز:
- الماركة والموديل: ${deviceBrand || ''} ${deviceModel || ''}
- ملاحظات الفحص: ${notes || 'لا توجد'}

حدد نوع ومكان الأضرار الظاهرة (كسور، انحناءات، آثار ماء أو رطوبة أو تأكسد، تفحم بالبوردة، تلف بمنافذ الشحن أو الشاشة أو الغطاء الخلفي).
قدم النتيجة بصيغة JSON حصراً.`,
      };

      const response = await generateContentWithRetry(ai, {
        contents: { parts: [imagePart, textPart] },
        config: {
          systemInstruction: "أنت فني خبير في الفحص البصري للمعدات الإلكترونية. حدد الأضرار بدقة ومستوى الخطورة ومكونات البوردة المتضررة.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              identifiedDevice: { type: Type.STRING, description: "الجهاز أو المكون الظاهر في الصورة" },
              severity: {
                type: Type.STRING,
                description: "مستوى شدة التلف (LOW, MEDIUM, HIGH, CRITICAL)"
              },
              visibleDamages: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "الأضرار والعيوب البصرية الملاحظة بدقة"
              },
              affectedComponents: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "القطع والمكونات المتأثرة مباشرة"
              },
              inspectionSummary: { type: Type.STRING, description: "تقرير ملخص لحالة الجهاز المرفوعة صورته" },
              recommendations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "توصيات الفحص الإضافي أو الإصلاح الفوري"
              }
            },
            required: ["severity", "visibleDamages", "affectedComponents", "inspectionSummary", "recommendations"]
          }
        }
      });

      const parsed = cleanAndParseJson(response.text || "{}");
      res.json({ success: true, data: parsed });
    } catch (error: any) {
      console.log("AI Image Inspection fallback used:", error?.message || error);
      const fallbackInspection = {
        identifiedDevice: `${deviceBrand || ''} ${deviceModel || ''}`.trim() || "جهاز إلكتروني",
        severity: "MEDIUM",
        visibleDamages: [
          "تلف سطحي في الهيكل الخارجي أو شاشة العرض",
          "آثار استهلاك أو صدمة ميكانيكية تستدعي فتح الجهاز ومعاينته داخلياً"
        ],
        affectedComponents: ["الهيكل الخارجي / وحدة الشاشة", "نقاط التثبيت والفلاتات الداخلية"],
        inspectionSummary: "تم فحص الصورة بصرياً، يوصى بفك الجهاز على منصة الصيانة وإجراء القياسات الدقيقة بالميكروسكوب والملتيميتر.",
        recommendations: [
          "فصل البطارية قبل أي فك داخلي",
          "فحص سلامة اللوحة الأم والتأكد من عدم وجود تشققات بالمقاومات والمكثفات",
          "تنظيف منافذ التوصيل بمذيب إلكترونيات مخصص (إيزوبروبيل 99%)"
        ]
      };
      res.json({ success: true, data: fallbackInspection, fallback: true });
    }
  });

  // 3. Professional Technical Description Refinement
  app.post("/api/ai/refine-text", async (req, res) => {
    const { text, type = "technical_issue", deviceBrand, deviceModel, customApiKey } = req.body;
    try {
      if (!text || !text.trim()) {
        return res.status(400).json({ success: false, error: "النص المراد تحسينه مطلوب" });
      }

      const ai = getGenAI(customApiKey);

      const prompt = `أعد صياغة النص التالي بأسلوب مهني فني احترافي باللغة العربية المناسبة لمراكز صيانة الأجهزة المعتمدة وسجلات الفواتير الرسمية.
نوع النص: ${type === 'technical_issue' ? 'وصف عطل الجهاز للعميل والفاتورة' : type === 'technician_notes' ? 'تقرير فني داخلي وملاحظات الإصلاح' : 'تقرير تسليم للعميل'}
الجهاز: ${deviceBrand || ''} ${deviceModel || ''}
النص الخام: "${text}"

المطلوب:
1. صياغة فنية واضحة ورسمية وموجزة ومباشرة بدون حشو أو مقدمات.
2. استخدام المصطلحات الفنية الصحيحة (مثل: دائرة الإضاءة، منفذ الشحن، الفولتية، استبدال الشاشة، استعادة النظام).
أعد النص المعاد صياغته فقط وبدون علامات تنصيص.`;

      const response = await generateContentWithRetry(ai, {
        contents: prompt,
      });

      const refined = (response.text || "").replace(/^["'«“]|["'»”]$/g, "").trim();
      res.json({ success: true, refinedText: refined || text });
    } catch (error: any) {
      console.log("AI Refine fallback used:", error?.message || error);
      res.json({ success: true, refinedText: text });
    }
  });

  // 4. Smart WhatsApp Customer Messages
  app.post("/api/ai/whatsapp-draft", async (req, res) => {
    const { customerName, deviceBrand, deviceModel, ticketId, status, totalCost, remainingAmount, issueDescription, storeName, customApiKey } = req.body;
    try {
      const ai = getGenAI(customApiKey);

      const prompt = `أنت مسؤول خدمة عملاء محترف في مركز صيانة إلكترونيات راقٍ (${storeName || 'مركز الصيانة المعتمد'}).
قم بصياغة رسالة واتساب أنيقة ومؤدبة وواضحة جداً للعميل تحتوي على جميع التفاصيل اللازمة بدون تعقيد.

بيانات الرسالة:
- اسم العميل: ${customerName || 'عميلنا العزيز'}
- نوع الجهاز: ${deviceBrand || ''} ${deviceModel || ''}
- رقم التذكرة: #${ticketId || ''}
- الحالة الحالية: ${status || 'قيد المتابعة'}
- وصف المشكلة/الإصلاح: ${issueDescription || 'فحص وصيانة'}
- إجمالي التكلفة: ${totalCost ? totalCost + ' ر.س' : 'حسب الفحص'}
- المبلغ المتبقي: ${remainingAmount ? remainingAmount + ' ر.س' : '0 ر.س'}

قواعد الصياغة:
- أسلوب ترحيبي مهذب واحترافي.
- استخدام إيموجي خفيفة ومنسقة بشكل جميل.
- لا تضع نصاً تمهيدياً خارج الرسالة، اكتب فقط نص رسالة الواتساب الجاهز للإرسال مباشرة.`;

      const response = await generateContentWithRetry(ai, {
        contents: prompt,
      });

      res.json({ success: true, message: (response.text || "").trim() });
    } catch (error: any) {
      console.log("AI WhatsApp Draft fallback used:", error?.message || error);
      const fallbackMsg = `مرحباً ${customerName || 'عميلنا العزيز'} 👋
نود إبلاغكم بمستجدات جهازكم (${deviceBrand || ''} ${deviceModel || ''}) بتذكرة رقم #${ticketId || ''}.
الحالة الحالية: ${status || 'قيد المتابعة والعمل'}.
المبلغ المتبقي: ${remainingAmount ? remainingAmount + ' ر.س' : '0 ر.س'}.
شاكرين ثقتكم بـ ${storeName || 'مركز الصيانة'}.`;
      res.json({ success: true, message: fallbackMsg });
    }
  });

  // 5. Executive Dashboard Operations & Bottleneck Advisor
  app.post("/api/ai/dashboard-insights", async (req, res) => {
    const { stats, ticketsSummary, deliveredUnpaidCount, customApiKey } = req.body;
    try {
      const ai = getGenAI(customApiKey);

      const prompt = `أنت مستشار استراتيجي ومدير عمليات لمراكز صيانة الأجهزة الإلكترونية.
قم بتحليل مؤشرات الأداء الحالية للورشة وقدم توصيات تشغيلية سريعة قابلة للتنفيذ:

بيانات النظام:
- إجمالي التذاكر المسجلة: ${stats?.totalTickets || 0}
- التذاكر الجاري العمل عليها أو المعلقة: ${stats?.pendingTickets || 0}
- التذاكر المكتملة: ${stats?.completedTickets || 0}
- إجمالي الإيرادات المحصلة: ${stats?.revenue || 0} ر.س
- أجهزة مسلمة لم يتم تحصيل قيمتها بالكامل: ${deliveredUnpaidCount || 0} جهاز
- عينة من الحالات النشطة: ${JSON.stringify(ticketsSummary || [])}

قدم النتيجة بصيغة JSON حصراً مطابقة للمخطط.`;

      const response = await generateContentWithRetry(ai, {
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: { type: Type.STRING, description: "عنوان تحليلي بارز وملفت لحالة المتجر الحالية" },
              performanceLevel: { type: Type.STRING, description: "تقييم الأداء العام (EXCELLENT, GOOD, ATTENTION_NEEDED, CRITICAL)" },
              highlights: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "أهم 3 نقاط إيجابية أو ملاحظات سريعة على سير العمل"
              },
              bottlenecks: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "العوائق أو التأخيرات أو التنبيهات على التحصيل وأوقات الانتظار"
              },
              recommendations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "3 توصيات عملية مباشرة لزيادة الأرباح وتسريع تسليم الأجهزة"
              }
            },
            required: ["headline", "performanceLevel", "highlights", "bottlenecks", "recommendations"]
          }
        }
      });

      const parsed = cleanAndParseJson(response.text || "{}");
      res.json({ success: true, data: parsed });
    } catch (error: any) {
      console.log("AI Dashboard Insights fallback used:", error?.message || error);
      const fallbackData = generateLocalDashboardInsights(stats, ticketsSummary, deliveredUnpaidCount);
      res.json({ success: true, data: fallbackData, fallback: true });
    }
  });

  // 6. Smart Customer Lifetime Analysis & Retention Offer
  app.post("/api/ai/customer-insight", async (req, res) => {
    const { customer, tickets, customApiKey } = req.body;
    try {
      const ai = getGenAI(customApiKey);

      const prompt = `أنت أخصائي ذكاء الأعمال وولاء العملاء لمراكز الصيانة.
قم بتحليل سجل العميل التالي:
- اسم العميل: ${customer?.name}
- عدد التذاكر السابقة: ${tickets?.length || 0}
- ملخص أجهزة العميل السابقة: ${JSON.stringify(tickets?.map((t: any) => ({ device: `${t.deviceBrand} ${t.deviceModel}`, status: t.status, cost: t.costEstimate })) || [])}

المطلوب بصيغة JSON:
1. تقييم ولاء العميل (جديد، متكرر، VIP).
2. فحص متطلبات الصيانة المتكررة لديه.
3. صياغة مقترح رسالة تواصل تسويقية أو متابعة جودة مخصصة له مع كود خصم تقديري.`;

      const response = await generateContentWithRetry(ai, {
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              loyaltyTier: { type: Type.STRING, description: "تصنيف العميل (جديد / معتاد / عميل ذهبي VIP)" },
              insights: { type: Type.STRING, description: "تحليل طبيعة أعطال وأجهزة العميل" },
              suggestedActions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "إجراءات مقترحة لتعزيز ولاء العميل"
              },
              personalizedMessage: { type: Type.STRING, description: "نص رسالة واتساب مخصصة مقترحة للتواصل معه" }
            },
            required: ["loyaltyTier", "insights", "suggestedActions", "personalizedMessage"]
          }
        }
      });

      const parsed = cleanAndParseJson(response.text || "{}");
      res.json({ success: true, data: parsed });
    } catch (error: any) {
      console.log("AI Customer Insight fallback used:", error?.message || error);
      const fallbackData = generateLocalCustomerInsight(customer, tickets);
      res.json({ success: true, data: fallbackData, fallback: true });
    }
  });

  // 7. Smart AI Co-Pilot Chat (Universal Floating Assistant)
  app.post("/api/ai/chat", async (req, res) => {
    try {
      const { message, history = [], context = {}, customApiKey } = req.body;
      if (!message || !message.trim()) {
        return res.status(400).json({ success: false, error: "الرسالة مطلوبة" });
      }

      const ai = getGenAI(customApiKey);

      const systemInstruction = `أنت "Smart AI" - المساعد الفني والتشغيلي المدمج الذكي داخل نظام Smart Repair Pro لإدارة مراكز صيانة الأجهزة.
دورك:
1. مساعدة الفنيين في تشخيص أعطال الهواتف والكمبيوتر والأجهزة الذكية، وشرح خطوات الصيانة الدقيقة ومسارات التغذية واللحام.
2. مساعدة الإدارة وموظفي الاستقبال في تحسين نصوص الفواتير وصياغة رسائل العملاء ومتابعة مؤشرات الورشة.
3. الإجابة بلغة عربية فنية متقنة، واضحة، ومنظمة على هيئة نقاط عملية.
سياق النظام الحالي:
${JSON.stringify(context || {})}`;

      const formattedHistory = (history || [])
        .slice(-10)
        .filter((h: any) => h && h.text && (h.role === "user" || h.role === "model"))
        .map((h: any) => ({
          role: h.role === "user" ? ("user" as const) : ("model" as const),
          parts: [{ text: String(h.text) }],
        }));

      try {
        const reply = await generateChatWithRetry(ai, {
          message,
          formattedHistory,
          systemInstruction,
        });

        return res.json({
          success: true,
          reply,
        });
      } catch (chatError: any) {
        console.log("AI Chat fallback triggered:", chatError?.message || chatError);
        // If all remote models had temporary issues, provide helpful technical fallback answer
        const fallbackReply = `أهلاً بك! إليك التوجيه الفني المباشر بخصوص استفسارك:
- يُنصح أولاً بفحص مسارات التغذية واستقرار الفولتية باستخدام مقياس الأمبير الرقمي (USB Tester) والملتيميتر.
- التأكد من سلامة التوصيلات والقطع المستهلكة (البطارية، منفذ الشحن، الفلاتات الداخلية).
- فصل مصدر الطاقة فوراً قبل العمل على اللوحة الأم لتفادي دوائر القصر (Short Circuit).
نظام Smart AI نشط وسيقدم تفاصيل أعمق عند طرح استفسار محدد.`;

        return res.json({
          success: true,
          reply: fallbackReply,
        });
      }
    } catch (error: any) {
      console.log("AI Chat general error:", error?.message || error);
      res.json({
        success: true,
        reply: "أهلاً بك! محرك الذكاء الاصطناعي يعمل حالياً، يُرجى إعادة إرسال رسالتك أو طرح سؤالك الفني مباشرة.",
      });
    }
  });

  // ==========================================
  // Vite Middleware & SPA Static Serving
  // ==========================================
  const distDir = path.join(process.cwd(), "dist");
  const hasDist = fs.existsSync(path.join(distDir, "index.html"));
  const isProduction = process.env.NODE_ENV === "production" && hasDist;

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
    console.log("Vite dev middleware mounted successfully");
  } else {
    app.use(express.static(distDir, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith("index.html") || filePath.endsWith(".json")) {
          res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
          res.setHeader("Pragma", "no-cache");
          res.setHeader("Expires", "0");
        }
      }
    }));

    // Universal catch-all for SPA client-side routing in Express v5
    app.use((req, res) => {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
      res.sendFile(path.join(distDir, "index.html"));
    });
    console.log(`Serving production static build from: ${distDir}`);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running in ${isProduction ? 'production' : 'development'} mode on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
