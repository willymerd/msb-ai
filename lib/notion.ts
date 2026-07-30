import { Client } from "@notionhq/client";

export type NotionPageDocument = {
  pageId: string;
  title: string;
  url: string;
  content: string;
};

export type NotionPageRef = {
  pageId: string;
  title: string;
  url: string;
};

export type NotionDatabaseRef = {
  id: string;
  title: string;
  url: string;
  lastEditedTime: string;
};

const notion = new Client({ auth: process.env.NOTION_API_KEY });
const NOTION_MAX_RETRIES = 5;
const RETRY_BASE_DELAY_MS = 600;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toErrorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}

function isRetryableNotionError(error: unknown) {
  const message = toErrorMessage(error).toLowerCase();
  if (
    message.includes("econnreset") ||
    message.includes("etimedout") ||
    message.includes("socket hang up") ||
    message.includes("network")
  ) {
    return true;
  }

  const status = (error as { status?: number } | undefined)?.status;
  if (typeof status === "number" && (status === 429 || status >= 500)) {
    return true;
  }

  const code = (error as { code?: string } | undefined)?.code;
  if (typeof code === "string") {
    const normalizedCode = code.toLowerCase();
    if (
      normalizedCode === "rate_limited" ||
      normalizedCode === "service_unavailable" ||
      normalizedCode === "internal_server_error"
    ) {
      return true;
    }
  }

  return false;
}

async function withRetry<T>(operation: () => Promise<T>): Promise<T> {
  let attempt = 0;
  let lastError: unknown;

  while (attempt < NOTION_MAX_RETRIES) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      attempt += 1;

      if (!isRetryableNotionError(error) || attempt >= NOTION_MAX_RETRIES) {
        break;
      }

      const backoff = RETRY_BASE_DELAY_MS * Math.pow(2, attempt - 1);
      const jitter = Math.floor(Math.random() * 200);
      await sleep(backoff + jitter);
    }
  }

  throw lastError;
}

function getPlainTextFromRichText(richText: Array<{ plain_text?: string }>) {
  return richText.map((chunk) => chunk.plain_text ?? "").join("");
}

function getPageTitle(properties: Record<string, any>): string {
  const titleProp = Object.values(properties).find(
    (value: any) => value?.type === "title"
  ) as { title?: Array<{ plain_text?: string }> } | undefined;

  if (!titleProp?.title) {
    return "Untitled";
  }

  const title = getPlainTextFromRichText(titleProp.title);
  return title.trim() || "Untitled";
}

function extractBlockText(block: any): string {
  const blockType = block.type;
  const blockValue = block[blockType];

  if (!blockValue || !Array.isArray(blockValue.rich_text)) {
    return "";
  }

  return getPlainTextFromRichText(blockValue.rich_text);
}

function getDatabaseTitle(database: any): string {
  if (!Array.isArray(database?.title)) {
    return "Untitled";
  }

  const title = getPlainTextFromRichText(database.title);
  return title.trim() || "Untitled";
}

export async function listAccessibleNotionDatabases(): Promise<NotionDatabaseRef[]> {
  let cursor: string | undefined;
  const databases: NotionDatabaseRef[] = [];

  do {
    const response = await withRetry(() =>
      notion.search({
        query: "",
        start_cursor: cursor,
        page_size: 100,
        filter: { value: "database", property: "object" },
        sort: { direction: "descending", timestamp: "last_edited_time" }
      })
    );

    for (const item of response.results) {
      if (item.object !== "database") {
        continue;
      }

      databases.push({
        id: item.id,
        title: getDatabaseTitle(item),
        url: typeof (item as any).url === "string" ? (item as any).url : "",
        lastEditedTime:
          typeof (item as any).last_edited_time === "string"
            ? (item as any).last_edited_time
            : ""
      });
    }

    cursor = response.has_more ? response.next_cursor ?? undefined : undefined;
  } while (cursor);

  return databases;
}

// Pull page children recursively to capture the main text body from Notion blocks.
async function readBlockTree(blockId: string): Promise<string[]> {
  let cursor: string | undefined;
  const lines: string[] = [];

  do {
    let response;
    try {
      response = await withRetry(() =>
        notion.blocks.children.list({
          block_id: blockId,
          start_cursor: cursor,
          page_size: 100
        })
      );
    } catch (error) {
      // If we can't read this block's children, skip it
      const message = toErrorMessage(error).toLowerCase();
      if (message.includes("not supported")) {
        return lines;
      }
      throw error;
    }

    for (const block of response.results) {
      try {
        const text = extractBlockText(block);
        if (text) {
          lines.push(text);
        }

        if ((block as any).has_children) {
          const nested = await readBlockTree(block.id);
          lines.push(...nested);
        }
      } catch (error) {
        // Skip blocks that cause errors (unsupported types like 'transcription')
        const message = toErrorMessage(error).toLowerCase();
        if (message.includes("not supported")) {
          continue;
        }
        // Log but continue for other errors
        console.warn(`Skipping block ${block.id}: ${toErrorMessage(error)}`);
        continue;
      }
    }

    cursor = response.has_more ? response.next_cursor ?? undefined : undefined;
  } while (cursor);

  return lines;
}

export async function fetchNotionDatabasePages(
  databaseId: string
): Promise<NotionPageDocument[]> {
  const refs = await fetchNotionDatabasePageRefs(databaseId);
  const pages: NotionPageDocument[] = [];

  for (const ref of refs) {
    pages.push(await fetchNotionPageDocument(ref));
  }

  return pages;
}

export async function fetchNotionDatabasePageRefs(
  databaseId: string,
  options?: { editedAfter?: string }
): Promise<NotionPageRef[]> {
  let cursor: string | undefined;
  const pageRefs: NotionPageRef[] = [];
  const editedAfter = options?.editedAfter;

  do {
    const response = await withRetry(() =>
      notion.databases.query({
        database_id: databaseId,
        start_cursor: cursor,
        page_size: 100,
        ...(editedAfter
          ? {
            filter: {
              timestamp: "last_edited_time",
              last_edited_time: { after: editedAfter }
            }
          }
          : {})
      })
    );

    for (const row of response.results) {
      if (row.object !== "page") {
        continue;
      }

      pageRefs.push({
        pageId: row.id,
        title: getPageTitle((row as any).properties ?? {}),
        url: typeof (row as any).url === "string" ? (row as any).url : "",
      });
    }

    cursor = response.has_more ? response.next_cursor ?? undefined : undefined;
  } while (cursor);

  return pageRefs;
}

export async function fetchNotionPageDocument(
  pageRef: NotionPageRef
): Promise<NotionPageDocument> {
  const bodyLines = await readBlockTree(pageRef.pageId);
  const content = [
    `# ${pageRef.title}`,
    "",
    ...bodyLines.filter(Boolean)
  ]
    .join("\n")
    .trim();

  return {
    pageId: pageRef.pageId,
    title: pageRef.title,
    url: pageRef.url,
    content
  };
}
