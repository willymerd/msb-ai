import { promises as fs } from "node:fs";
import path from "node:path";

type SyncCheckpointState = {
  databases: Record<string, { lastSuccessfulSyncAt: string }>;
};

const CHECKPOINT_FILE = path.join(process.cwd(), ".msb-sync-checkpoint.json");

async function readCheckpointState(): Promise<SyncCheckpointState> {
  try {
    const raw = await fs.readFile(CHECKPOINT_FILE, "utf8");
    const parsed = JSON.parse(raw) as SyncCheckpointState;
    if (!parsed || typeof parsed !== "object") {
      return { databases: {} };
    }

    return {
      databases: parsed.databases ?? {}
    };
  } catch {
    return { databases: {} };
  }
}

async function writeCheckpointState(state: SyncCheckpointState) {
  await fs.writeFile(CHECKPOINT_FILE, JSON.stringify(state, null, 2), "utf8");
}

export async function getLastSuccessfulSyncAt(databaseId: string) {
  const state = await readCheckpointState();
  return state.databases[databaseId]?.lastSuccessfulSyncAt ?? null;
}

export async function setLastSuccessfulSyncAt(
  databaseId: string,
  lastSuccessfulSyncAt: string
) {
  const state = await readCheckpointState();
  state.databases[databaseId] = { lastSuccessfulSyncAt };
  await writeCheckpointState(state);
}
