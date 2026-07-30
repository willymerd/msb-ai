import { NextResponse } from "next/server";

export const runtime = "nodejs";

import { listAccessibleNotionDatabases } from "@/lib/notion";

export async function GET() {
  try {
    const databases = await listAccessibleNotionDatabases();
    return NextResponse.json({ databases });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch Notion databases";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
