import { NextRequest, NextResponse } from "next/server";
import { saveUploadedImage } from "@/lib/storage";

export async function POST(req: NextRequest) {
  if (process.env.NEXT_PUBLIC_PUBLIC_MODE === "true") {
    return NextResponse.json({ error: "Public showcase mode is read-only" }, { status: 403 });
  }
  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (
      !file ||
      typeof file === "string" ||
      typeof (file as unknown as { arrayBuffer?: unknown }).arrayBuffer !== "function"
    ) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const blobLike = file as unknown as {
      arrayBuffer: () => Promise<ArrayBuffer>;
      name?: string;
    };
    const arrayBuffer = await blobLike.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const ext = (blobLike.name || "photo.jpg").split(".").pop() || "jpg";
    const url = await saveUploadedImage(buffer, ext);

    return NextResponse.json({ url }, { status: 201 });
  } catch (err) {
    console.error("POST /api/upload error:", err);
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}
