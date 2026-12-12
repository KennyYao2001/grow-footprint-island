import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import type { AntigravityCoSculptDraft } from "@/types/aiStudio";
export type { AntigravityCoSculptDraft };

const DRAFT_FILE = path.join(process.cwd(), "data", "antigravity-draft.json");

async function readDraft(): Promise<AntigravityCoSculptDraft | null> {
  try {
    const raw = await fs.readFile(DRAFT_FILE, "utf8");
    const parsed = JSON.parse(raw) as AntigravityCoSculptDraft;
    if (!parsed || !parsed.blueprint || !Array.isArray(parsed.blueprint.parts)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/** GET /api/ai-asset/draft -> Live poll endpoint so browser sees Antigravity's 3D sculpture updates in real time! */
export async function GET() {
  const draft = await readDraft();
  return NextResponse.json(
    { draft },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

/** POST /api/ai-asset/draft -> Save/update draft from either Antigravity or the web studio */
export async function POST(req: NextRequest) {
  if (process.env.NEXT_PUBLIC_PUBLIC_MODE === "true") {
    return NextResponse.json({ error: "Public showcase mode is read-only" }, { status: 403 });
  }
  try {
    const body = (await req.json()) as Partial<AntigravityCoSculptDraft>;
    if (!body.blueprint || !Array.isArray(body.blueprint.parts)) {
      return NextResponse.json({ error: "Invalid sculpture blueprint" }, { status: 400 });
    }
    const existing = await readDraft();
    const draft: AntigravityCoSculptDraft = {
      id: body.id || existing?.id || `ag-draft-${Date.now()}`,
      version: (existing?.version || 0) + 1,
      updatedAt: Date.now(),
      prompt: body.prompt || existing?.prompt || body.blueprint.name,
      title: body.title || existing?.title || body.blueprint.name,
      location: body.location || existing?.location || body.blueprint.inferredLocation,
      targetYear: body.targetYear || existing?.targetYear,
      photoUrl: body.photoUrl || existing?.photoUrl,
      note: body.note || existing?.note || "",
      blueprint: {
        ...body.blueprint,
        engine: body.blueprint.engine || "antigravity",
        modelUsed: body.blueprint.modelUsed || "Antigravity Co-Sculptor",
      },
      history: body.history || existing?.history || [
        { role: "assistant", text: body.blueprint.aiReply || "Antigravity 已更新 3D 雕塑草稿！" },
      ],
    };
    await fs.mkdir(path.dirname(DRAFT_FILE), { recursive: true });
    await fs.writeFile(DRAFT_FILE, JSON.stringify(draft, null, 2), "utf8");
    return NextResponse.json({ draft }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("Failed to save Antigravity draft:", err);
    return NextResponse.json({ error: "保存雕塑草稿失败" }, { status: 500 });
  }
}

/** DELETE /api/ai-asset/draft -> Dismiss or archive active draft after planting onto the island */
export async function DELETE() {
  if (process.env.NEXT_PUBLIC_PUBLIC_MODE === "true") {
    return NextResponse.json({ error: "Public showcase mode is read-only" }, { status: 403 });
  }
  try {
    await fs.unlink(DRAFT_FILE);
  } catch {
    // Ignore if already absent
  }
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
