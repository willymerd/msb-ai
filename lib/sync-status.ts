export type SyncPhase = "idle" | "running" | "completed" | "failed";

export type SyncStatus = {
  jobId: string | null;
  phase: SyncPhase;
  processedPages: number;
  syncedPages: number;
  updatedPages: number;
  totalPages: number;
  startedAt: string | null;
  finishedAt: string | null;
  error: string | null;
};

type SyncStore = {
  status: SyncStatus;
};

const initialStatus: SyncStatus = {
  jobId: null,
  phase: "idle",
  processedPages: 0,
  syncedPages: 0,
  updatedPages: 0,
  totalPages: 0,
  startedAt: null,
  finishedAt: null,
  error: null
};

function getStore(): SyncStore {
  const globalObject = globalThis as typeof globalThis & {
    __msbSyncStore?: SyncStore;
  };

  if (!globalObject.__msbSyncStore) {
    globalObject.__msbSyncStore = { status: initialStatus };
  }

  return globalObject.__msbSyncStore;
}

export function getSyncStatus(): SyncStatus {
  return getStore().status;
}

export function setSyncStatus(next: SyncStatus) {
  getStore().status = next;
}

export function patchSyncStatus(next: Partial<SyncStatus>) {
  const store = getStore();
  store.status = { ...store.status, ...next };
}
