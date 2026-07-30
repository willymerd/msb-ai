import { GoogleGenAI } from "@google/genai";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";

import type { NotionPageDocument } from "@/lib/notion";

const BASE_SYSTEM_PROMPT = `Kamu adalah asisten pribadi yang jawabannya terutama harus berdasarkan dokumen di File Search store (yang berasal dari Notion second brain saya).
1) Gunakan konteks dari store untuk menjawab.
2) Jika kamu menambahkan pengetahuan umum di luar dokumen, pisahkan dan tandai jelas sebagai saran tambahan, bukan fakta dari Notion.
3) Jawab singkat, jelas, dan to the point.`;

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Missing GEMINI_API_KEY");
  }

  return new GoogleGenAI({ apiKey });
}

function getStoreName() {
  const storeId = process.env.GEMINI_FILE_STORE_ID;
  if (!storeId) {
    throw new Error("Missing GEMINI_FILE_STORE_ID");
  }

  return `fileSearchStores/${storeId}`;
}

function getStringMetadataValue(
  metadata: Array<{ key?: string; stringValue?: string }> | undefined,
  key: string
) {
  return metadata?.find((item) => item.key === key)?.stringValue ?? "";
}

function buildSystemPrompt(mappingContext?: string) {
  if (!mappingContext?.trim()) {
    return BASE_SYSTEM_PROMPT;
  }

  return `${BASE_SYSTEM_PROMPT}\n\nKonteks workflow user (untuk prioritas interpretasi jawaban):\n${mappingContext.trim()}`;
}

export type ExistingNotionDocsIndex = Map<string, string[]>;

export async function listExistingNotionDocumentsByPageId(): Promise<ExistingNotionDocsIndex> {
  const ai = getGeminiClient();
  const storeName = getStoreName();
  const index: ExistingNotionDocsIndex = new Map();
  const documentsPager = await ai.fileSearchStores.documents.list({
    parent: storeName,
    config: { pageSize: 20 }
  });

  for await (const document of documentsPager) {
    const pageId = getStringMetadataValue(document.customMetadata, "notion_page_id");
    if (!pageId || !document.name) {
      continue;
    }

    const existing = index.get(pageId) ?? [];
    existing.push(document.name);
    index.set(pageId, existing);
  }

  return index;
}

async function deleteDocuments(documentNames: string[]) {
  const ai = getGeminiClient();

  for (const name of documentNames) {
    await ai.fileSearchStores.documents.delete({
      name,
      config: { force: true }
    });
  }
}

const UPLOAD_MAX_RETRIES = 3;
const UPLOAD_RETRY_DELAY_MS = 1000;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableError(error: unknown): boolean {
  const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    message.includes("fetch failed") ||
    message.includes("econnreset") ||
    message.includes("etimedout") ||
    message.includes("socket hang up") ||
    message.includes("network") ||
    message.includes("rate") ||
    message.includes("429") ||
    message.includes("503") ||
    message.includes("502")
  );
}

export async function uploadPageToFileSearchStore(page: NotionPageDocument) {
  const ai = getGeminiClient();
  const storeName = getStoreName();
  const filePath = path.join(os.tmpdir(), `notion-${page.pageId}.txt`);

  let lastError: unknown;
  for (let attempt = 0; attempt < UPLOAD_MAX_RETRIES; attempt++) {
    try {
      await fs.writeFile(filePath, page.content, "utf8");
      await ai.fileSearchStores.uploadToFileSearchStore({
        fileSearchStoreName: storeName,
        file: filePath,
        config: {
          displayName: page.title.slice(0, 128) || "Untitled",
          customMetadata: [
            { key: "notion_page_id", stringValue: page.pageId },
            { key: "notion_url", stringValue: page.url.slice(0, 255) },
            { key: "title", stringValue: page.title.slice(0, 255) }
          ]
        }
      });
      await fs.unlink(filePath).catch(() => undefined);
      return; // Success
    } catch (error) {
      lastError = error;
      await fs.unlink(filePath).catch(() => undefined);

      if (!isRetryableError(error) || attempt >= UPLOAD_MAX_RETRIES - 1) {
        break;
      }

      const backoff = UPLOAD_RETRY_DELAY_MS * Math.pow(2, attempt);
      const jitter = Math.floor(Math.random() * 500);
      await sleep(backoff + jitter);
    }
  }

  throw lastError;
}

export async function upsertPageToFileSearchStore(
  page: NotionPageDocument,
  existingIndex: ExistingNotionDocsIndex
): Promise<"created" | "updated"> {
  const existingDocuments = existingIndex.get(page.pageId) ?? [];
  const wasUpdated = existingDocuments.length > 0;

  if (wasUpdated) {
    // Replace previous document versions for the same Notion page ID.
    await deleteDocuments(existingDocuments);
  }

  await uploadPageToFileSearchStore(page);
  existingIndex.set(page.pageId, []);

  return wasUpdated ? "updated" : "created";
}

export type ChatResult = {
  answer: string;
  raw?: unknown;
  sources: Array<{ title: string; url: string }>;
};

type SourceCandidate = {
  title: string;
};

type NotionSourceCache = {
  expiresAt: number;
  byTitle: Map<string, string>;
};

function getSourceCacheStore() {
  const globalObject = globalThis as typeof globalThis & {
    __msbNotionSourceCache?: NotionSourceCache;
  };

  if (!globalObject.__msbNotionSourceCache) {
    globalObject.__msbNotionSourceCache = {
      expiresAt: 0,
      byTitle: new Map()
    };
  }

  return globalObject.__msbNotionSourceCache;
}

async function getNotionUrlIndexByTitle(): Promise<Map<string, string>> {
  const cache = getSourceCacheStore();
  if (Date.now() < cache.expiresAt && cache.byTitle.size > 0) {
    return cache.byTitle;
  }

  const ai = getGeminiClient();
  const storeName = getStoreName();
  const byTitle = new Map<string, string>();
  const pager = await ai.fileSearchStores.documents.list({
    parent: storeName,
    config: { pageSize: 20 }
  });

  for await (const document of pager) {
    const title =
      getStringMetadataValue(document.customMetadata, "title") ||
      (typeof document.displayName === "string" ? document.displayName : "");
    const notionUrl = getStringMetadataValue(document.customMetadata, "notion_url");
    if (!title || !notionUrl) {
      continue;
    }

    if (!byTitle.has(title)) {
      byTitle.set(title, notionUrl);
    }
  }

  cache.byTitle = byTitle;
  cache.expiresAt = Date.now() + 5 * 60 * 1000;
  return byTitle;
}

function extractSourcesFromInteraction(interaction: any): SourceCandidate[] {
  const outputs = Array.isArray(interaction?.outputs) ? interaction.outputs : [];
  const sources: SourceCandidate[] = [];
  const seen = new Set<string>();

  for (const output of outputs) {
    if (output?.type !== "file_search_result" || !Array.isArray(output?.result)) {
      continue;
    }

    for (const result of output.result) {
      const title = typeof result?.title === "string" ? result.title : "Reference";
      const dedupKey = `${title}`;
      if (seen.has(dedupKey)) {
        continue;
      }
      seen.add(dedupKey);
      sources.push({ title });
    }
  }

  return sources;
}

export async function askWithFileSearch(
  question: string,
  options?: { mappingContext?: string }
): Promise<ChatResult> {
  const ai = getGeminiClient();
  const storeName = getStoreName();
  const interaction = await ai.interactions.create({
    model: "gemini-2.5-flash",
    input: question,
    system_instruction: buildSystemPrompt(options?.mappingContext),
    tools: [
      {
        type: "file_search",
        file_search_store_names: [storeName]
      }
    ]
  });

  const answer =
    (Array.isArray((interaction as any)?.outputs)
      ? (interaction as any).outputs
        .filter((output: any) => output?.type === "text")
        .map((output: any) => output?.text ?? "")
        .join("\n")
        .trim()
      : "") || "Maaf, belum ada jawaban.";
  const sourceCandidates = extractSourcesFromInteraction(interaction);
  const titleToUrl = await getNotionUrlIndexByTitle();
  const sources = sourceCandidates.map((source) => ({
    title: source.title,
    url: titleToUrl.get(source.title) ?? ""
  }));

  return {
    answer,
    raw: {
      status: (interaction as any)?.status,
      usage: (interaction as any)?.usage
    },
    sources
  };
}
