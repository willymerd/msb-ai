import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

import { askWithFileSearch } from "@/lib/gemini";
import { buildMappingPromptContext, getMappingConfig } from "@/lib/mapping-config";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const question = typeof body?.question === "string" ? body.question.trim() : "";

    if (!question) {
      return NextResponse.json(
        { error: "Question is required" },
        { status: 400 }
      );
    }

    const mapping = await getMappingConfig();
    const mappingContext = buildMappingPromptContext(mapping);
    const result = await askWithFileSearch(question, { mappingContext });

    return NextResponse.json({
      answer: result.answer,
      raw: result.raw,
      sources: result.sources
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Chat failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
