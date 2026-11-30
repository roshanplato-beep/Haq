import Dexie, { type EntityTable } from "dexie";
import type { InterviewState } from "@/lib/interview/engine";
import type { IsoDate, Lang } from "@/lib/types";

/** Everything is stored on the device in IndexedDB. Nothing is sent to a server. */
export type CaseStatus = "interview" | "ready" | "printed" | "replied" | "appealed";

export interface CaseRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  lang: Lang;
  status: CaseStatus;
  interview: InterviewState;
  printedAt?: string;
  /** Date the office received the application (from the stamped copy or speed-post record). */
  receivedDate?: IsoDate;
  proofPhoto?: Blob;
  proofSavedAt?: string;
  repliedAt?: string;
  appealPrintedAt?: string;
}

export interface SettingRecord {
  key: string;
  value: string;
}

export class HaqDb extends Dexie {
  cases!: EntityTable<CaseRecord, "id">;
  settings!: EntityTable<SettingRecord, "key">;

  constructor(name = "haq") {
    super(name);
    this.version(1).stores({ cases: "id, updatedAt, status", settings: "key" });
  }
}

let instance: HaqDb | null = null;

export function db(): HaqDb {
  if (!instance) instance = new HaqDb();
  return instance;
}

export function newCaseId(): string {
  return `case-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function saveCase(record: CaseRecord, database: HaqDb = db()): Promise<void> {
  await database.cases.put({ ...record, updatedAt: new Date().toISOString() });
}

export async function getCase(id: string, database: HaqDb = db()): Promise<CaseRecord | undefined> {
  return database.cases.get(id);
}

export async function listCases(database: HaqDb = db()): Promise<CaseRecord[]> {
  return database.cases.orderBy("updatedAt").reverse().toArray();
}

export async function getSetting(key: string, database: HaqDb = db()): Promise<string | undefined> {
  return (await database.settings.get(key))?.value;
}

export async function setSetting(key: string, value: string, database: HaqDb = db()): Promise<void> {
  await database.settings.put({ key, value });
}

export async function removeSetting(key: string, database: HaqDb = db()): Promise<void> {
  await database.settings.delete(key);
}

export const CURRENT_CASE_KEY = "currentCaseId";
export const DEMO_OFFSET_KEY = "demoOffsetDays";
