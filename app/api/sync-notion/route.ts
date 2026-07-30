import { NextResponse } from "next/server";

export const runtime = "nodejs";

import {
  listExistingNotionDocumentsByPageId,
  upsertPageToFileSearchStore
} from "@/lib/gemini";
import {
  fetchNotionDatabasePageRefs,
  fetchNotionPageDocument,
  listAccessibleNotionDatabases
} from "@/lib/notion";
import {
  getSyncStatus,
  patchSyncStatus,
  setSyncStatus,
  type SyncStatus
} from "@/lib/sync-status";
import {
  getLastSuccessfulSyncAt,
  setLastSuccessfulSyncAt
} from "@/lib/sync-checkpoint";

function createJobId() {
  return `sync-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function getSyncConcurrency() {
  const raw = Number(process.env.SYNC_CONCURRENCY ?? "4");
  if (!Number.isFinite(raw)) {
    return 4;
  }

  return Math.min(10, Math.max(1, Math.floor(raw)));
}

function getSyncBatchSize() {
  const raw = Number(process.env.SYNC_BATCH_SIZE ?? "100");
  if (!Number.isFinite(raw)) {
    return 100;
  }

  return Math.min(1000, Math.max(1, Math.floor(raw)));
}

async function runSyncJob(databaseIds: string[], jobId: string) {
  try {
    const existingIndex = await listExistingNotionDocumentsByPageId();
    const concurrency = getSyncConcurrency();
    const batchSize = getSyncBatchSize();
    const startedAt = new Date().toISOString();
    const pagesByDatabase = await Promise.all(
      databaseIds.map(async (databaseId) => {
        const lastSuccessfulSyncAt = await getLastSuccessfulSyncAt(databaseId);
        const pageRefs = await fetchNotionDatabasePageRefs(databaseId, {
          editedAfter: lastSuccessfulSyncAt ?? undefined
        });

        return { databaseId, pageRefs };
      })
    );
    const totalPages = pagesByDatabase.reduce((sum, item) => sum + item.pageRefs.length, 0);
    let processedPages = 0;
    let syncedPages = 0;
    let updatedPages = 0;

    patchSyncStatus({
      totalPages,
      processedPages,
      syncedPages,
      updatedPages
    });

    for (const pagesInDatabase of pagesByDatabase) {
      const { databaseId, pageRefs } = pagesInDatabase;

      for (let batchStart = 0; batchStart < pageRefs.length; batchStart += batchSize) {
        const batch = pageRefs.slice(batchStart, batchStart + batchSize);
        let nextIndex = 0;
        const workers = Array.from(
          { length: Math.min(concurrency, batch.length || 1) },
          async () => {
            while (true) {
              const currentIndex = nextIndex;
              nextIndex += 1;

              if (currentIndex >= batch.length) {
                return;
              }

              const pageRef = batch[currentIndex];
              const page = await fetchNotionPageDocument(pageRef);
              const upsertResult = await upsertPageToFileSearchStore(page, existingIndex);

              if (upsertResult === "updated") {
                updatedPages += 1;
              }
              processedPages += 1;
              syncedPages += 1;
              patchSyncStatus({ processedPages, syncedPages, updatedPages, totalPages });
            }
          }
        );

        await Promise.all(workers);
      }

      await setLastSuccessfulSyncAt(databaseId, startedAt);
    }

    patchSyncStatus({
      phase: "completed",
      finishedAt: new Date().toISOString(),
      processedPages,
      syncedPages,
      updatedPages,
      totalPages,
      error: null
    });
  } catch (error) {
    patchSyncStatus({
      phase: "failed",
      finishedAt: new Date().toISOString(),
      error: error instanceof Error ? error.message : "Sync failed"
    });
  }
}

export async function GET() {
  return NextResponse.json(getSyncStatus());
}

export async function POST() {
  // Always sync ALL accessible databases
  const allDatabases = await listAccessibleNotionDatabases();
  let databaseIds = allDatabases.map((db) => db.id);

  // Fallback to env variable if no databases found
  if (databaseIds.length === 0) {
    const fallbackDatabaseId = process.env.NOTION_DATABASE_ID;
    if (fallbackDatabaseId) {
      databaseIds = [fallbackDatabaseId];
    }
  }

  if (databaseIds.length === 0) {
    return NextResponse.json(
      { error: "No database to sync. Connect Notion integration first." },
      { status: 500 }
    );
  }

  const current = getSyncStatus();
  if (current.phase === "running") {
    return NextResponse.json(current, { status: 202 });
  }

  const jobId = createJobId();
  const next: SyncStatus = {
    jobId,
    phase: "running",
    processedPages: 0,
    syncedPages: 0,
    updatedPages: 0,
    totalPages: 0,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    error: null
  };

  setSyncStatus(next);
  void runSyncJob(databaseIds, jobId);

  return NextResponse.json(next, { status: 202 });
}
