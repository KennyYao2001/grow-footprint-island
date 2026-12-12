import { NextRequest, NextResponse } from "next/server";
import {
  AiAssetBlueprint,
  generateLocalAiBlueprint,
  iterateLocalAiBlueprint,
} from "@/lib/aiAssetArchitect";
import {
  AiSculpturePart,
  BIOME_ORDER,
  BiomeType,
  TravelTrait,
} from "@/types/footprint";

import type { AiProviderId } from "@/types/aiStudio";
export type { AiProviderId };

interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}

interface AiAssetRequestBody {
  prompt: string;
  photoDataUrl?: string;
  photoColors?: [string, string, string];
  iterationInstruction?: string;
  currentBlueprint?: AiAssetBlueprint | null;
  history?: ChatTurn[];
  provider?: AiProviderId;
  model?: string;
  apiKey?: string;
  baseUrl?: string;
}

const VALID_SHAPES = new Set([
  "box",
  "sphere",
  "cylinder",
  "cone",
  "torus",
  "capsule",
  "rock",
  "arch",
  "pyramid",
  "dome",
  "ring",
]);

const VALID_TRAITS = new Set<TravelTrait>([
  "modern",
  "nature",
  "culture",
  "ocean",
  "alpine",
  "culinary",
]);

const DEFAULT_MODELS: Record<Exclude<AiProviderId, "auto">, string> = {
  claude: "claude-sonnet-4-5-20250929",
  gemini: "gemini-2.5-pro",
  openai: "gpt-4.1",
  openrouter: "anthropic/claude-sonnet-4",
};

function sanitizeParts(raw: unknown): AiSculpturePart[] {
  if (!Array.isArray(raw)) return [];
  const out: AiSculpturePart[] = [];
  for (let i = 0; i < Math.min(raw.length, 48); i++) {
    const item = raw[i] as Record<string, unknown>;
    if (!item || typeof item !== "object") continue;
    const shape = String(item.shape || "box");
    if (!VALID_SHAPES.has(shape)) continue;
    const posArr = Array.isArray(item.pos) ? item.pos.map(Number) : [0, 0.3, 0];
    const argsArr = Array.isArray(item.args) ? item.args.map(Number) : [0.3, 0.3, 0.3];
    if (posArr.length < 3 || posArr.some((n) => !Number.isFinite(n))) continue;
    if (argsArr.length < 1 || argsArr.some((n) => !Number.isFinite(n) || n <= 0)) continue;

    out.push({
      id: typeof item.id === "string" ? item.id : `p-${i}`,
      shape: shape as AiSculpturePart["shape"],
      pos: [
        Math.max(-1.25, Math.min(1.25, posArr[0])),
        Math.max(0, Math.min(2.4, posArr[1])),
        Math.max(-1.25, Math.min(1.25, posArr[2])),
      ],
      rot:
        Array.isArray(item.rot) && item.rot.length === 3
          ? [Number(item.rot[0]) || 0, Number(item.rot[1]) || 0, Number(item.rot[2]) || 0]
          : undefined,
      scale:
        Array.isArray(item.scale) && item.scale.length === 3
          ? [
              Math.max(0.08, Math.min(2.8, Number(item.scale[0]) || 1)),
              Math.max(0.08, Math.min(2.8, Number(item.scale[1]) || 1)),
              Math.max(0.08, Math.min(2.8, Number(item.scale[2]) || 1)),
            ]
          : undefined,
      args: argsArr.slice(0, 4).map((n) => Math.max(0.015, Math.min(2.4, n))),
      color: typeof item.color === "string" && /^#[0-9a-fA-F]{6}$/.test(item.color) ? item.color : "#e2e8f0",
      emissive:
        typeof item.emissive === "string" && /^#[0-9a-fA-F]{6}$/.test(item.emissive)
          ? item.emissive
          : undefined,
      role: typeof item.role === "string" ? (item.role as AiSculpturePart["role"]) : undefined,
    });
  }
  return out;
}

const SYSTEM_INSTRUCTION = `You are a master 3D toy/diorama sculptor for an EYEZMAZE GROW Island travel world (chunky cel-shaded silhouettes with crisp black ink outlines, charming proportions, rich architectural storytelling).
Given a travel title/prompt (and optionally a photo, conversation history, current 3D JSON, and an iteration instruction), output ONLY valid JSON (no markdown fences) describing a super recognizable, cute 14-to-36-part 3D miniature sculpture AND which predefined island category it should upgrade!

Predefined biomes (choose by PHYSICAL ENVIRONMENT — 落位看物理环境):
- "mountain" (山川·地貌: peaks, volcanoes, canyons, glaciers, mountain onsen)
- "heritage" (古迹·人文: temples, ancient ruins, historic towns, castles, cathedrals)
- "city" (都市·烟火: skylines, modern towers, cafes, neon streets, food markets)
- "forest" (生态·田园: woods, lakes, oases, parks, camping, meadows)
- "coast" (滨水·港湾: harbors, coastal icons like Sydney Opera House / Golden Gate, beaches, islands)
- "wonder" (奇观·梦境: pyramids, auroras, theme parks like Disneyland, hot-air balloons, world wonders)

Predefined traits (choose by TRAVEL EXPERIENCE — 气质升级看旅行体验):
- "modern" (摩登都市) | "nature" (自然户外) | "culture" (人文古韵) | "ocean" (蔚蓝海风) | "alpine" (奇境探索) | "culinary" (街巷烟火)
Examples: Sydney Opera House -> biome:"coast", trait:"modern"; Mount Fuji Onsen -> biome:"mountain", trait:"nature"; Disneyland -> biome:"wonder", trait:"alpine".

Rich 3D Primitive DSL (11 shapes):
- "box": args [width, height, depth]
- "sphere": args [radius]
- "cylinder": args [radiusTop, radiusBottom, height, radialSegments]
- "cone": args [radius, height, radialSegments]
- "torus": args [radius, tubeRadius]
- "capsule": args [radius, length]
- "rock": args [radius] (faceted organic boulder)
- "arch": args [radius, tubeRadius, arcRadians(default 3.14159)] (semicircular bridge/gate/window arch!)
- "pyramid": args [radius, height] (4-sided pitched spire/roof/pyramid!)
- "dome": args [radius, heightScale(default 1.0)] (hemisphere/onion cathedral dome!)
- "ring": args [innerRadius, outerRadius] (flat horizontal halo/fountain/plaza ring!)

Sculpting Craft Rules:
1. Build from y=0 upward with a grounded base/plinth, distinct main silhouette, layered roofs/arches/domes, and cute micro details (windows, glowing lights, trees, flags, water rim).
2. Keep pos.x & pos.z in [-0.95, 0.95], pos.y in [0, 1.9]. Ensure connected parts touch cleanly with NO floating disconnected pieces unless intentionally clouds/halos.
3. On iteration requests, preserve the recognizable core sculpture and apply the user's requested edits faithfully & thoughtfully!

Return strictly this JSON object:
{
  "name": "简短中文模型名 (<=12字)",
  "biome": "mountain|heritage|city|forest|coast|wonder",
  "trait": "modern|nature|culture|ocean|alpine|culinary",
  "inferredLocation": "国家 · 地点",
  "upgradeReason": "一句简短中文，按「物理环境落位 + 旅行体验升级」解释为什么匹配该分区与风貌标签",
  "aiReply": "一句自然亲切的中文回复，具体说明刚雕刻或刚修改了哪些 3D 结构细节",
  "suggestions": ["3-4条贴合当前模型的继续迭代灵感建议"],
  "parts": [ ...14 to 36 parts... ]
}`;

function buildUserTextPrompt(body: AiAssetRequestBody): string {
  const historyBlock =
    body.history && body.history.length > 0
      ? `\nRecent conversation:\n${body.history
          .slice(-6)
          .map((h) => `${h.role === "user" ? "User" : "Assistant"}: ${h.text}`)
          .join("\n")}\n`
      : "";

  if (body.iterationInstruction && body.currentBlueprint) {
    return `Original landmark prompt: "${body.prompt}"${historyBlock}
Current 3D sculpture JSON: ${JSON.stringify({
      name: body.currentBlueprint.name,
      biome: body.currentBlueprint.biome,
      trait: body.currentBlueprint.trait,
      parts: body.currentBlueprint.parts,
    })}
User's new iteration request: "${body.iterationInstruction}"
Update the 3D parts (and biome/trait only if requested) cleanly to fulfill the user's request while keeping the sculpture adorable, grounded, and recognizable.`;
  }

  return `Create a highly recognizable, charming EYEZMAZE-style 3D miniature sculpture for: "${body.prompt}".${historyBlock}
Photo extracted palette hints: ${JSON.stringify(body.photoColors || [])}.
Use 16-34 parts across our 11-shape DSL (box/sphere/cylinder/cone/torus/capsule/rock/arch/pyramid/dome/ring) to capture its signature silhouette, plus pick the best predefined biome & trait.`;
}

function parseJsonResponse(
  rawText: string,
  body: AiAssetRequestBody,
  engine: AiAssetBlueprint["engine"],
  modelUsed: string
): AiAssetBlueprint | null {
  try {
    const cleaned = rawText
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    const startIdx = cleaned.indexOf("{");
    const endIdx = cleaned.lastIndexOf("}");
    if (startIdx < 0 || endIdx <= startIdx) return null;
    const parsed = JSON.parse(cleaned.slice(startIdx, endIdx + 1));
    const parts = sanitizeParts(parsed.parts);
    if (parts.length < 3) return null;

    const biome: BiomeType = BIOME_ORDER.includes(parsed.biome) ? parsed.biome : "heritage";
    const trait: TravelTrait = VALID_TRAITS.has(parsed.trait) ? parsed.trait : "culture";
    return {
      name: String(parsed.name || body.prompt).slice(0, 16),
      parts,
      biome,
      trait,
      fallbackKind: "pagoda-eave",
      primaryColor: parts[0]?.color || body.photoColors?.[0] || "#38bdf8",
      secondaryColor: parts[1]?.color || body.photoColors?.[1] || "#f8fafc",
      accentColor: parts[2]?.color || body.photoColors?.[2] || "#f59e0b",
      inferredLocation: String(parsed.inferredLocation || body.prompt).slice(0, 20),
      upgradeReason: String(parsed.upgradeReason || "AI 已按物理环境与旅行体验为你匹配最契合的升级方向"),
      aiReply: String(parsed.aiReply || "已根据你的想法雕刻完成专属 3D 微缩模型！"),
      suggestions: Array.isArray(parsed.suggestions)
        ? parsed.suggestions.slice(0, 4).map(String)
        : ["加一点积雪", "多加几棵树", "加上暖光灯", "调整配色氛围"],
      engine,
      modelUsed,
    };
  } catch {
    return null;
  }
}

async function callClaude(
  apiKey: string,
  model: string,
  body: AiAssetRequestBody
): Promise<{ blueprint: AiAssetBlueprint | null; error?: string }> {
  try {
    const content: Array<Record<string, unknown>> = [];
    if (body.photoDataUrl && body.photoDataUrl.startsWith("data:image/")) {
      const m = body.photoDataUrl.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
      if (m) {
        content.push({
          type: "image",
          source: { type: "base64", media_type: m[1], data: m[2] },
        });
      }
    }
    content.push({ type: "text", text: buildUserTextPrompt(body) });

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        temperature: 0.65,
        system: SYSTEM_INSTRUCTION,
        messages: [{ role: "user", content }],
      }),
    });
    if (!res.ok) {
      const errTxt = await res.text().catch(() => "");
      return { blueprint: null, error: `Claude API ${res.status}: ${errTxt.slice(0, 120)}` };
    }
    const data = await res.json();
    const rawText: string =
      data?.content?.find((c: { type?: string; text?: string }) => c.type === "text")?.text || "";
    const bp = parseJsonResponse(rawText, body, "claude", model);
    return bp ? { blueprint: bp } : { blueprint: null, error: "Claude 返回的 3D JSON 格式解析失败" };
  } catch (err) {
    return { blueprint: null, error: `Claude 请求异常: ${String(err)}` };
  }
}

async function callGemini(
  apiKey: string,
  model: string,
  body: AiAssetRequestBody
): Promise<{ blueprint: AiAssetBlueprint | null; error?: string }> {
  try {
    const userParts: Array<Record<string, unknown>> = [];
    if (body.photoDataUrl && body.photoDataUrl.startsWith("data:image/")) {
      const m = body.photoDataUrl.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
      if (m) {
        userParts.push({ inlineData: { mimeType: m[1], data: m[2] } });
      }
    }
    userParts.push({ text: buildUserTextPrompt(body) });

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
          contents: [{ role: "user", parts: userParts }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.65,
          },
        }),
      }
    );
    if (!res.ok) {
      const errTxt = await res.text().catch(() => "");
      return { blueprint: null, error: `Gemini API ${res.status}: ${errTxt.slice(0, 120)}` };
    }
    const data = await res.json();
    const rawText: string = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const bp = parseJsonResponse(rawText, body, "gemini", model);
    return bp ? { blueprint: bp } : { blueprint: null, error: "Gemini 返回的 3D JSON 格式解析失败" };
  } catch (err) {
    return { blueprint: null, error: `Gemini 请求异常: ${String(err)}` };
  }
}

async function callOpenAICompatible(
  apiKey: string,
  model: string,
  baseUrl: string,
  engine: "openai" | "openrouter",
  body: AiAssetRequestBody
): Promise<{ blueprint: AiAssetBlueprint | null; error?: string }> {
  try {
    const userContent: Array<Record<string, unknown>> = [
      { type: "text", text: buildUserTextPrompt(body) },
    ];
    if (body.photoDataUrl && body.photoDataUrl.startsWith("data:image/")) {
      userContent.push({
        type: "image_url",
        image_url: { url: body.photoDataUrl, detail: "low" },
      });
    }

    const endpoint = `${baseUrl.replace(/\/+$/, "")}/chat/completions`;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    };
    if (engine === "openrouter") {
      headers["HTTP-Referer"] = "http://localhost:3000";
      headers["X-Title"] = "GROW Footprint Island 3D Sculptor";
    }

    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        temperature: 0.65,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_INSTRUCTION },
          { role: "user", content: userContent },
        ],
      }),
    });
    if (!res.ok) {
      const errTxt = await res.text().catch(() => "");
      return { blueprint: null, error: `${engine} API ${res.status}: ${errTxt.slice(0, 120)}` };
    }
    const data = await res.json();
    const rawText: string = data?.choices?.[0]?.message?.content || "";
    const bp = parseJsonResponse(rawText, body, engine, model);
    return bp ? { blueprint: bp } : { blueprint: null, error: `${engine} 返回的 3D JSON 解析失败` };
  } catch (err) {
    return { blueprint: null, error: `${engine} 请求异常: ${String(err)}` };
  }
}

/** GET /api/ai-asset -> reports which server env providers are pre-configured (never exposes keys!) */
export async function GET() {
  return NextResponse.json(
    {
      configuredProviders: {
        claude: Boolean(process.env.ANTHROPIC_API_KEY),
        gemini: Boolean(process.env.GEMINI_API_KEY),
        openai: Boolean(process.env.OPENAI_API_KEY),
        openrouter: Boolean(process.env.OPENROUTER_API_KEY),
      },
      defaultModels: DEFAULT_MODELS,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  if (process.env.NEXT_PUBLIC_PUBLIC_MODE === "true") {
    return NextResponse.json({ error: "Public showcase mode is read-only" }, { status: 403 });
  }
  try {
    const body = (await req.json()) as AiAssetRequestBody;
    const prompt = (body.prompt || "").trim();
    if (!prompt && !body.currentBlueprint) {
      return NextResponse.json({ error: "请输入地标提示词或上传照片" }, { status: 400 });
    }

    const requested = body.provider || "auto";
    const userKey = (body.apiKey || "").trim();
    const customModel = (body.model || "").trim();
    const customBase = (body.baseUrl || "").trim();

    // Resolve provider + key priority: explicit choice first, then auto-detect strongest configured provider (Claude -> Gemini Pro -> OpenAI -> OpenRouter)
    const candidates: Array<{
      provider: Exclude<AiProviderId, "auto">;
      key: string;
      model: string;
      baseUrl: string;
    }> = [];

    const addIfKey = (
      provider: Exclude<AiProviderId, "auto">,
      envKey?: string,
      defaultBase = ""
    ) => {
      const k = requested === provider ? userKey || envKey || "" : envKey || "";
      if (!k) return;
      candidates.push({
        provider,
        key: k,
        model: (requested === provider && customModel) || DEFAULT_MODELS[provider],
        baseUrl: (requested === provider && customBase) || defaultBase,
      });
    };

    if (requested !== "auto") {
      if (requested === "claude") addIfKey("claude", process.env.ANTHROPIC_API_KEY);
      if (requested === "gemini") addIfKey("gemini", process.env.GEMINI_API_KEY);
      if (requested === "openai")
        addIfKey("openai", process.env.OPENAI_API_KEY, process.env.OPENAI_BASE_URL || "https://api.openai.com/v1");
      if (requested === "openrouter")
        addIfKey("openrouter", process.env.OPENROUTER_API_KEY, "https://openrouter.ai/api/v1");
    } else {
      // Auto mode: check strongest configured providers in order
      if (userKey) {
        if (userKey.startsWith("sk-ant-")) {
          candidates.push({ provider: "claude", key: userKey, model: customModel || DEFAULT_MODELS.claude, baseUrl: "" });
        } else if (userKey.startsWith("sk-or-")) {
          candidates.push({ provider: "openrouter", key: userKey, model: customModel || DEFAULT_MODELS.openrouter, baseUrl: customBase || "https://openrouter.ai/api/v1" });
        } else if (userKey.startsWith("sk-")) {
          candidates.push({ provider: "openai", key: userKey, model: customModel || DEFAULT_MODELS.openai, baseUrl: customBase || "https://api.openai.com/v1" });
        } else {
          candidates.push({ provider: "gemini", key: userKey, model: customModel || DEFAULT_MODELS.gemini, baseUrl: "" });
        }
      }
      if (process.env.ANTHROPIC_API_KEY) {
        candidates.push({ provider: "claude", key: process.env.ANTHROPIC_API_KEY, model: DEFAULT_MODELS.claude, baseUrl: "" });
      }
      if (process.env.GEMINI_API_KEY) {
        candidates.push({ provider: "gemini", key: process.env.GEMINI_API_KEY, model: DEFAULT_MODELS.gemini, baseUrl: "" });
      }
      if (process.env.OPENAI_API_KEY) {
        candidates.push({ provider: "openai", key: process.env.OPENAI_API_KEY, model: DEFAULT_MODELS.openai, baseUrl: process.env.OPENAI_BASE_URL || "https://api.openai.com/v1" });
      }
      if (process.env.OPENROUTER_API_KEY) {
        candidates.push({ provider: "openrouter", key: process.env.OPENROUTER_API_KEY, model: DEFAULT_MODELS.openrouter, baseUrl: "https://openrouter.ai/api/v1" });
      }
    }

    let lastWarning: string | undefined;
    for (const c of candidates) {
      const result =
        c.provider === "claude"
          ? await callClaude(c.key, c.model, body)
          : c.provider === "gemini"
          ? await callGemini(c.key, c.model, body)
          : await callOpenAICompatible(c.key, c.model, c.baseUrl, c.provider, body);
      if (result.blueprint) {
        return NextResponse.json({ blueprint: result.blueprint });
      }
      lastWarning = result.error;
    }

    // Fallback: Built-in zero-key local AI 3D architect (explicitly informs user if no LLM key is configured)
    const blueprint =
      body.iterationInstruction && body.currentBlueprint
        ? iterateLocalAiBlueprint(body.currentBlueprint, body.iterationInstruction)
        : generateLocalAiBlueprint(prompt, body.photoColors);

    return NextResponse.json({
      blueprint,
      warning:
        lastWarning ||
        "当前未配置大模型 API Key（已使用本地规则引擎），点击右上角「切换大模型」可接入 Claude / Gemini 2.5 Pro / GPT-4.1 / OpenRouter，或直接让 Antigravity 帮你雕刻并实时同步！",
    });
  } catch (err) {
    console.error("AI Asset generation error:", err);
    return NextResponse.json({ error: "AI 模型生成失败，请重试" }, { status: 500 });
  }
}
