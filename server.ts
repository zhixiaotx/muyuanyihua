import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json({ limit: "50mb" }));

// Helper to execute AI call across Google or OpenAI-compatible gateways (DeepSeek, SiliconFlow, Qwen, GPT, etc.)
async function callAiWithConfig({ apiConfig, systemInstruction, prompt, messages }: {
  apiConfig?: { provider?: string; baseUrl?: string; apiKey?: string; modelName?: string };
  systemInstruction?: string;
  prompt?: string;
  messages?: Array<{ role: 'user' | 'assistant'; content: string }>;
}): Promise<string> {
  const provider = apiConfig?.provider || 'google';
  const apiKey = apiConfig?.apiKey?.trim() || process.env.GEMINI_API_KEY;
  const modelName = apiConfig?.modelName?.trim() || 'gemini-4-hydrogen';

  if (provider === 'google') {
    const ai = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });

    if (messages && messages.length > 0) {
      const formattedInput = messages.map((m) => ({
        type: "user_input" as const,
        content: [{ type: "text" as const, text: `${m.role === 'user' ? '医师' : '助手'}: ${m.content}` }]
      }));
      const interaction = await ai.interactions.create({
        model: modelName,
        input: formattedInput,
        system_instruction: systemInstruction,
        store: false,
      });
      return interaction.output_text || "无返回结果";
    } else {
      const interaction = await ai.interactions.create({
        model: modelName,
        input: prompt || "你好",
        system_instruction: systemInstruction,
        store: false,
      });
      return interaction.output_text || "无返回结果";
    }
  } else {
    // OpenAI compatible provider (DeepSeek, SiliconFlow, Qwen, OpenAI, Custom)
    const baseUrl = apiConfig?.baseUrl?.trim() || 'https://api.openai.com/v1';
    const endpoint = `${baseUrl.replace(/\/$/, '')}/chat/completions`;

    const chatMessages: Array<{ role: string; content: string }> = [];
    if (systemInstruction) {
      chatMessages.push({ role: 'system', content: systemInstruction });
    }
    if (messages && messages.length > 0) {
      messages.forEach(m => chatMessages.push({ role: m.role, content: m.content }));
    } else if (prompt) {
      chatMessages.push({ role: 'user', content: prompt });
    }

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey || ''}`,
      },
      body: JSON.stringify({
        model: modelName,
        messages: chatMessages,
        stream: false,
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`OpenAI 兼容接口请求失败 (${resp.status}): ${errText}`);
    }

    const data = await resp.json() as any;
    const content = data?.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error("AI 接口返回格式异常，未找到响应文本。");
    }
    return content;
  }
}

// AI Case Analysis endpoint (inspired by moodiary AI insights)
app.post("/api/ai/analyze-case", async (req, res) => {
  try {
    const { patientInfo, visitRecord, apiConfig } = req.body;
    const prompt = `你是一位资深的中医主任医师。请根据以下患者医案信息，进行深度中医辨证论治分析。
患者档案：${JSON.stringify(patientInfo || {})}
就诊及四诊记录：${JSON.stringify(visitRecord || {})}

请输出以下几个维度的专业分析（使用Markdown格式）：
1. **病机分析**：分析其病因病机、标本虚实。
2. **辨证结论**：给出明确的中医辨证（如肝郁脾虚、心肾不交等）。
3. **方药点评**：分析当前处方的方证对应关系、药味加减化裁建议。
4. **调护建议**：起居、饮食、情志等生活调理指导。`;

    const analysis = await callAiWithConfig({
      apiConfig,
      systemInstruction: "你是一位精通《伤寒论》、《金匮要略》及中医内儿妇儿科的资深中医专家，语言专业、严谨、循循善诱。",
      prompt,
    });

    res.json({ success: true, analysis });
  } catch (err: any) {
    console.error("AI Analysis Error:", err);
    const msg = err.message || "";
    const isPermissionError = msg.includes("PermissionDenied") || msg.includes("403") || msg.includes("free tier is not available") || msg.includes("401");
    const errorText = isPermissionError
      ? "当前选择的 AI 接口秘钥未配置或无效（或免费额度暂不可用）。请点击【API设置】检查并配置您的 Google、DeepSeek、硅基流动或千问等 API Key。"
      : `AI分析生成失败: ${msg}`;
    res.json({ success: true, analysis: `### 💡 提示与温馨说明\n\n${errorText}` });
  }
});

// AI TCM Chat Assistant endpoint
app.post("/api/ai/chat", async (req, res) => {
  try {
    const { messages, apiConfig } = req.body; // Array of { role: 'user' | 'assistant', content: string }
    const reply = await callAiWithConfig({
      apiConfig,
      systemInstruction: "你是一个智能中医临床助手，协助中医师分析症状、推导方剂、解释经典医籍。",
      messages,
    });

    res.json({ success: true, reply });
  } catch (err: any) {
    console.error("AI Chat Error:", err);
    const msg = err.message || "";
    const isPermissionError = msg.includes("PermissionDenied") || msg.includes("403") || msg.includes("free tier is not available") || msg.includes("401");
    const replyText = isPermissionError
      ? "您好！由于当前选择的 AI 接口未正确配置有效的 API Key，助手暂未激活。请点击顶部【API设置】切换或填入您的 DeepSeek、硅基流动、千问或 Google Gemini 密钥！"
      : `抱歉，AI助手响应出错：${msg}`;
    res.json({ success: true, reply: replyText });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
