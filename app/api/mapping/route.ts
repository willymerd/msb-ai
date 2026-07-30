import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

import { getMappingConfig, saveMappingConfig } from "@/lib/mapping-config";

export async function GET() {
  const mapping = await getMappingConfig();
  return NextResponse.json(mapping);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const mapping = await saveMappingConfig({
      workspaceMode: body?.workspaceMode,
      isOnboardingComplete: body?.isOnboardingComplete,
      mainDatabases: body?.mainDatabases,
      msbTemplateUrl: body?.msbTemplateUrl,
      userCustomNarrative: body?.userCustomNarrative
    });

    return NextResponse.json({ status: "ok", mapping });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to save mapping";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
