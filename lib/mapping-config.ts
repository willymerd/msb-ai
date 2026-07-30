import { promises as fs } from "node:fs";
import path from "node:path";

export type WorkspaceMode = "msb" | "general";

export type MappingConfig = {
  workspaceMode: WorkspaceMode;
  isOnboardingComplete: boolean;
  mainDatabases: string;
  msbTemplateUrl: string;
  userCustomNarrative: string;
  updatedAt: string;
};

const MAPPING_FILE = path.join(process.cwd(), ".msb-mapping.json");

const DEFAULT_MAPPING: MappingConfig = {
  workspaceMode: "msb",
  isOnboardingComplete: false,
  mainDatabases: "",
  msbTemplateUrl: "",
  userCustomNarrative: "",
  updatedAt: ""
};

// Auto-generated narratives based on workspace mode
const MSB_NARRATIVE = `Kamu membantu MSB (My Second Brain) user dengan framework PARA.

Database utama: Areas, Projects, Tasks, Notes, Links, People, Tags

Ketika menjawab:
- Prioritaskan Projects dengan status "In Progress" dan "Maintenance"
- Areas = tanggung jawab jangka panjang
- Projects = hal yang dikerjakan sekarang
- Tasks = aktivitas untuk menyelesaikan project
- Selalu tampilkan source (link Notion) di akhir`;

const GENERAL_NARRATIVE = `Notion workspace dengan struktur custom.
Gunakan semua database dan pages yang tersedia untuk menjawab.`;

export function getAutoNarrative(mode: WorkspaceMode, mainDatabases: string): string {
  let base = mode === "msb" ? MSB_NARRATIVE : GENERAL_NARRATIVE;

  if (mainDatabases && mode === "general") {
    base += `\n\nDatabase utama user: ${mainDatabases}. Prioritaskan hasil dari database ini.`;
  }

  return base;
}

function normalizeMode(value: unknown): WorkspaceMode {
  return value === "general" ? "general" : "msb";
}

export async function getMappingConfig(): Promise<MappingConfig> {
  try {
    const raw = await fs.readFile(MAPPING_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<MappingConfig>;

    return {
      workspaceMode: normalizeMode(parsed.workspaceMode),
      isOnboardingComplete: typeof parsed.isOnboardingComplete === "boolean" ? parsed.isOnboardingComplete : false,
      mainDatabases: typeof parsed.mainDatabases === "string" ? parsed.mainDatabases.trim() : "",
      msbTemplateUrl: typeof parsed.msbTemplateUrl === "string" ? parsed.msbTemplateUrl.trim() : "",
      userCustomNarrative: typeof parsed.userCustomNarrative === "string" ? parsed.userCustomNarrative.trim() : "",
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : ""
    };
  } catch {
    return DEFAULT_MAPPING;
  }
}

export async function saveMappingConfig(
  payload: Partial<Omit<MappingConfig, "updatedAt">>
): Promise<MappingConfig> {
  const current = await getMappingConfig();
  const next: MappingConfig = {
    workspaceMode: normalizeMode(payload.workspaceMode ?? current.workspaceMode),
    isOnboardingComplete: typeof payload.isOnboardingComplete === "boolean"
      ? payload.isOnboardingComplete
      : current.isOnboardingComplete,
    mainDatabases: typeof payload.mainDatabases === "string"
      ? payload.mainDatabases.trim()
      : current.mainDatabases,
    msbTemplateUrl: typeof payload.msbTemplateUrl === "string"
      ? payload.msbTemplateUrl.trim()
      : current.msbTemplateUrl,
    userCustomNarrative: typeof payload.userCustomNarrative === "string"
      ? payload.userCustomNarrative.trim()
      : current.userCustomNarrative,
    updatedAt: new Date().toISOString()
  };

  await fs.writeFile(MAPPING_FILE, JSON.stringify(next, null, 2), "utf8");
  return next;
}

export function buildMappingPromptContext(mapping: MappingConfig): string {
  const lines: string[] = [];

  lines.push(`Workspace mode: ${mapping.workspaceMode.toUpperCase()}`);

  if (mapping.mainDatabases) {
    lines.push(`Database utama: ${mapping.mainDatabases}`);
  }

  // Use custom narrative if provided, otherwise use auto-generated
  const narrative = mapping.userCustomNarrative || getAutoNarrative(mapping.workspaceMode, mapping.mainDatabases);
  lines.push("");
  lines.push(narrative);

  return lines.join("\n");
}
