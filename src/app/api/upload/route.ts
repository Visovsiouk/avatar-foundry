import { NextRequest, NextResponse } from "next/server";
import { fal } from "@/lib/fal";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json(
        { error: "No file provided" },
        { status: 400 }
      );
    }

    const url = await fal.storage.upload(file);
    return NextResponse.json({ url });
  } catch (error: unknown) {
    console.error("[Upload] Error:", error);
    const message =
      error instanceof Error ? error.message : "Upload failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
