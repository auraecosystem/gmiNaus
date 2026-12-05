import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import type { Content, GenerateContentConfig, Part, Tool } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface IncomingAttachment {
  name: string;
  mimeType: string;
  kind: "image" | "text";
  data: string;
}

interface IncomingMessage {
  role: "user" | "model";
  text: string;
  attachments?: IncomingAttachment[];
}

interface ChatRequestBody {
  messages: IncomingMessage[];
  modeId?: "hydrogen" | "hydrogen-thinking" | "flash-lite";
  systemInstruction?: string;
  useSearch?: boolean;
  useUrlContext?: boolean;
}

interface TitleRequestBody {
  userMessage: string;
  assistantMessage?: string;
}

interface GroundingSourcePayload {
  title: string;
  uri: string;
  domain: string;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Check your Settings > Secrets panel."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function buildParts(text: string, attachments?: IncomingAttachment[]): Part[] {
  const parts: Part[] = [];
  if (attachments && attachments.length > 0) {
    for (const att of attachments) {
      if (att.kind === "image" && att.data) {
        parts.push({
          inlineData: {
            mimeType: att.mimeType || "image/png",
            data: att.data,
          },
        });
      } else if (att.kind === "text" && att.data) {
        parts.push({
          text: `[Attached file: ${att.name}]\n\`\`\`\n${att.data}\n\`\`\``,
        });
      }
    }
  }
  if (text.trim().length > 0 || parts.length === 0) {
    parts.push({ text });
  }
  return parts;
}

function mapModeConfig(modeId: ChatRequestBody["modeId"]) {
  switch (modeId) {
    case "hydrogen-thinking":
      return {
        model: "gemini-4-hydrogen",
        thinkingLevel: ThinkingLevel.HIGH,
      };
    case "flash-lite":
      return {
        model: "gemini-3.1-flash-lite",
        thinkingLevel: ThinkingLevel.MINIMAL,
      };
    case "hydrogen":
    default:
      return {
        model: "gemini-4-hydrogen",
        thinkingLevel: ThinkingLevel.LOW,
      };
  }
}

function extractDomain(uri: string): string {
  try {
    return new URL(uri).hostname.replace(/^www\./, "");
  } catch {
    return uri;
  }
}

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("GEMINI_API_KEY")) {
    return { status: 500, message: raw };
  }
  if (raw.includes("API_KEY_INVALID") || raw.includes("403") || raw.includes("PERMISSION_DENIED")) {
    return {
      status: 403,
      message: "API key permission error. Please verify your key in Settings > Secrets.",
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return {
      status: 429,
      message: "Rate limit or quota reached. Please wait a moment and try again.",
    };
  }
  return {
    status: 500,
    message: raw || "Failed to generate a response from Gemini.",
  };
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: "25mb" }));

  app.post("/api/chat/stream", async (req: Request, res: Response) => {
    const body = req.body as ChatRequestBody;
    if (!body || !Array.isArray(body.messages) || body.messages.length === 0) {
      res.status(400).json({ error: "At least one message is required." });
      return;
    }

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    let clientClosed = false;
    req.on("close", () => {
      clientClosed = true;
    });

    try {
      const ai = getGeminiClient();
      const { model, thinkingLevel } = mapModeConfig(body.modeId);

      const contents: Content[] = body.messages.map((msg) => ({
        role: msg.role,
        parts: buildParts(msg.text ?? "", msg.attachments),
      }));

      const tools: Tool[] = [];
      if (body.useSearch) {
        tools.push({ googleSearch: {} });
      }
      if (body.useUrlContext) {
        tools.push({ urlContext: {} });
      }

      const config: GenerateContentConfig = {
        thinkingConfig: { thinkingLevel },
        systemInstruction:
          body.systemInstruction && body.systemInstruction.trim().length > 0
            ? body.systemInstruction.trim()
            : "You are Gemini, a helpful, accurate, and thoughtful AI assistant. Format responses cleanly with Markdown when helpful, use clear headings and concise code blocks, and be direct.",
      };

      if (tools.length > 0) {
        config.tools = tools;
      }

      const stream = await ai.models.generateContentStream({
        model,
        contents,
        config,
      });

      const sourcesMap = new Map<string, GroundingSourcePayload>();
      const searchQueriesSet = new Set<string>();

      for await (const chunk of stream) {
        if (clientClosed) {
          break;
        }

        const textChunk = chunk.text;
        if (textChunk) {
          sendEvent({ type: "delta", text: textChunk });
        }

        const metadata = chunk.candidates?.[0]?.groundingMetadata;
        if (metadata?.webSearchQueries) {
          for (const q of metadata.webSearchQueries) {
            if (q && q.trim()) {
              searchQueriesSet.add(q.trim());
            }
          }
        }
        if (metadata?.groundingChunks) {
          for (const gc of metadata.groundingChunks) {
            const web = gc.web;
            if (web?.uri && !sourcesMap.has(web.uri)) {
              sourcesMap.set(web.uri, {
                title: web.title || extractDomain(web.uri),
                uri: web.uri,
                domain: extractDomain(web.uri),
              });
            }
          }
        }
      }

      if (!clientClosed) {
        if (sourcesMap.size > 0 || searchQueriesSet.size > 0) {
          sendEvent({
            type: "grounding",
            sources: Array.from(sourcesMap.values()),
            searchQueries: Array.from(searchQueriesSet),
          });
        }
        sendEvent({ type: "done" });
      }
    } catch (err) {
      const { message } = formatApiError(err);
      sendEvent({ type: "error", error: message });
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  app.post("/api/chat/title", async (req: Request, res: Response) => {
    const { userMessage, assistantMessage } = (req.body || {}) as TitleRequestBody;
    if (!userMessage || !userMessage.trim()) {
      res.status(400).json({ error: "userMessage is required" });
      return;
    }

    try {
      const ai = getGeminiClient();
      const prompt = `Summarize this conversation topic in 3 to 5 words as a plain title with no quotes, no trailing punctuation, and no markdown.\n\nUser: ${userMessage.slice(0, 400)}\nAssistant: ${(assistantMessage || "").slice(0, 300)}`;
      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite",
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        },
      });
      const rawTitle = (response.text || "").replace(/["'`*#]/g, "").trim();
      const title = rawTitle.split("\n")[0]?.slice(0, 60) || "New chat";
      res.json({ title });
    } catch {
      const fallback = userMessage.trim().slice(0, 42);
      res.json({
        title: fallback.length < userMessage.trim().length ? `${fallback}...` : fallback,
      });
    }
  });

  app.get("/api/firebase-config", (_req: Request, res: Response) => {
    const configPath = path.resolve(__dirname, "firebase-applet-config.json");
    if (!fs.existsSync(configPath)) {
      res.json({ configured: false, config: null });
      return;
    }
    try {
      const raw = fs.readFileSync(configPath, "utf-8");
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const projectId = typeof parsed.projectId === "string" ? parsed.projectId : "";
      if (!projectId || projectId === "remixed-project-id") {
        res.json({ configured: false, config: null });
        return;
      }
      res.json({ configured: true, config: parsed });
    } catch {
      res.json({ configured: false, config: null });
    }
  });

  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, "0.0.0.0", () => {
    console.log(`Gemini server listening on http://0.0.0.0:${port}`);
  });
}

createServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
