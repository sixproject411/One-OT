import assert from "node:assert/strict"
import test from "node:test"

import type { Firestore } from "firebase-admin/firestore"

import {
  cleanupPowerHistoryForDate,
  getCurrentFactoryDate,
  isExpiredPowerHistory,
  isPowerHistoryDocumentPath,
} from "./power-history-cleanup"

const CURRENT_FACTORY_DATE = "2026-09-23"

type FakeHistoryDocument = {
  path: string
  data: Record<string, unknown>
}

class FakeDocumentReference {
  constructor(private readonly database: FakeFirestore, readonly path: string) {}

  collection(name: string): FakeCollectionReference {
    return new FakeCollectionReference(this.database, `${this.path}/${name}`)
  }
}

class FakeDocumentSnapshot {
  constructor(readonly ref: FakeDocumentReference, private readonly document: FakeHistoryDocument) {}

  data(): Record<string, unknown> {
    return this.document.data
  }
}

class FakeQuery {
  private pageSize = Number.POSITIVE_INFINITY
  private cursorPath: string | undefined

  constructor(private readonly database: FakeFirestore) {}

  where(field: string, operator: string, value: unknown): this {
    assert.equal(field, "factoryDate")
    assert.equal(operator, "<")
    assert.equal(value, CURRENT_FACTORY_DATE)
    return this
  }

  limit(value: number): this {
    this.pageSize = value
    this.database.queryLimits.push(value)
    return this
  }

  startAfter(snapshot: FakeDocumentSnapshot): FakeQuery {
    const query = new FakeQuery(this.database)
    query.pageSize = this.pageSize
    query.cursorPath = snapshot.ref.path
    this.database.cursorPaths.push(snapshot.ref.path)
    return query
  }

  async get(): Promise<{ docs: FakeDocumentSnapshot[] }> {
    this.database.queryCount += 1
    if (this.database.queryError) throw this.database.queryError

    const documents = this.database.documents
      .filter(({ data }) => typeof data.factoryDate === "string" && data.factoryDate < CURRENT_FACTORY_DATE)
      .sort((left, right) => left.path.localeCompare(right.path))
    const firstAfterCursor = this.cursorPath
      ? documents.findIndex(({ path }) => path > this.cursorPath!)
      : 0
    const start = firstAfterCursor < 0 ? documents.length : firstAfterCursor

    return {
      docs: documents
        .slice(start, start + this.pageSize)
        .map((document) => new FakeDocumentSnapshot(new FakeDocumentReference(this.database, document.path), document)),
    }
  }
}

class FakeCollectionReference {
  constructor(private readonly database: FakeFirestore, private readonly path: string) {}

  doc(id: string): FakeDocumentReference {
    return new FakeDocumentReference(this.database, `${this.path}/${id}`)
  }

  where(field: string, operator: string, value: unknown): FakeQuery {
    return new FakeQuery(this.database).where(field, operator, value)
  }

  async get(): Promise<{ docs: Array<{ ref: FakeDocumentReference }> }> {
    assert.equal(this.path, "projects/power-monitoring/devices")
    return {
      docs: [new FakeDocumentReference(this.database, "projects/power-monitoring/devices/UPA-PWR-001")].map((ref) => ({ ref })),
    }
  }
}

class FakeWriteBatch {
  private readonly references: FakeDocumentReference[] = []

  constructor(private readonly database: FakeFirestore) {}

  delete(reference: FakeDocumentReference): void {
    this.references.push(reference)
  }

  async commit(): Promise<void> {
    this.database.commitCount += 1
    if (this.database.commitError) throw this.database.commitError
    const deletedPaths = new Set(this.references.map(({ path }) => path))
    this.database.documents = this.database.documents.filter(({ path }) => !deletedPaths.has(path))
  }
}

class FakeFirestore {
  documents: FakeHistoryDocument[]
  queryCount = 0
  queryLimits: number[] = []
  cursorPaths: string[] = []
  commitCount = 0
  queryError: Error | undefined
  commitError: Error | undefined

  constructor(documents: FakeHistoryDocument[]) {
    this.documents = documents
  }

  collection(name: string): FakeCollectionReference {
    assert.equal(name, "projects")
    return new FakeCollectionReference(this, name)
  }

  batch(): FakeWriteBatch {
    return new FakeWriteBatch(this)
  }
}

function createExpiredHistoryDocuments(count: number): FakeHistoryDocument[] {
  return Array.from({ length: count }, (_, index) => ({
    path: `projects/power-monitoring/devices/UPA-PWR-001/history/${String(index).padStart(4, "0")}`,
    data: { factoryDate: "2026-09-22" },
  }))
}

test("marks prior factory dates as expired", () => {
  assert.equal(isExpiredPowerHistory("2026-09-22", "2026-09-23"), true)
})

test("preserves current factory date history", () => {
  assert.equal(isExpiredPowerHistory("2026-09-23", "2026-09-23"), false)
})

test("preserves malformed and missing factory dates", () => {
  assert.equal(isExpiredPowerHistory(undefined, "2026-09-23"), false)
  assert.equal(isExpiredPowerHistory(null, "2026-09-23"), false)
  assert.equal(isExpiredPowerHistory("2026/09/22", "2026-09-23"), false)
  assert.equal(isExpiredPowerHistory("not-a-date", "2026-09-23"), false)
  assert.equal(isExpiredPowerHistory("2026-02-29", "2026-09-23"), false)
  assert.equal(isExpiredPowerHistory("2026-09-22", "2026-02-30"), false)
})

test("rejects invalid current factory dates before touching Firestore", async () => {
  await assert.rejects(
    cleanupPowerHistoryForDate(null as unknown as Firestore, "2026-02-30"),
    /Invalid current factory date/,
  )
})

test("formats factory date across Jakarta midnight", () => {
  assert.equal(getCurrentFactoryDate(new Date("2026-09-22T16:59:59.999Z")), "2026-09-22")
  assert.equal(getCurrentFactoryDate(new Date("2026-09-22T17:00:00.000Z")), "2026-09-23")
})

test("accepts only power monitoring history document paths", () => {
  assert.equal(isPowerHistoryDocumentPath("projects/power-monitoring/devices/UPA-PWR-001/history/20260922-2345"), true)
  assert.equal(isPowerHistoryDocumentPath("projects/power-monitoring/devices/UPA-PWR-001/dailyHistory/20260922"), false)
  assert.equal(isPowerHistoryDocumentPath("projects/power-monitoring/devices/UPA-PWR-001/resetHistory/reset-1"), false)
  assert.equal(isPowerHistoryDocumentPath("projects/power-monitoring/devices/UPA-PWR-001/crashLog/crash-1"), false)
})

test("paginates and deletes 451 expired documents while preserving excluded documents", async () => {
  const database = new FakeFirestore([
    ...createExpiredHistoryDocuments(451),
    { path: "projects/power-monitoring/devices/UPA-PWR-001/dailyHistory/20260922", data: { factoryDate: "2026-09-22" } },
    { path: "projects/power-monitoring/devices/UPA-PWR-001/resetHistory/reset-1", data: { factoryDate: "2026-09-22" } },
    { path: "projects/power-monitoring/devices/UPA-PWR-001/crashLog/crash-1", data: { factoryDate: "2026-09-22" } },
    { path: "projects/power-monitoring/devices/UPA-PWR-001/history/current", data: { factoryDate: CURRENT_FACTORY_DATE } },
  ])

  const deletedCount = await cleanupPowerHistoryForDate(database as unknown as Firestore, CURRENT_FACTORY_DATE)

  assert.equal(deletedCount, 451)
  assert.deepEqual(database.queryLimits, [450])
  assert.equal(database.queryCount, 2)
  assert.equal(database.cursorPaths.length, 1)
  assert.equal(database.commitCount, 2)
  assert.equal(database.documents.length, 4)
  assert.deepEqual(database.documents.map(({ path }) => path).sort(), [
    "projects/power-monitoring/devices/UPA-PWR-001/crashLog/crash-1",
    "projects/power-monitoring/devices/UPA-PWR-001/dailyHistory/20260922",
    "projects/power-monitoring/devices/UPA-PWR-001/history/current",
    "projects/power-monitoring/devices/UPA-PWR-001/resetHistory/reset-1",
  ].sort())
})

test("propagates history query errors", async () => {
  const database = new FakeFirestore(createExpiredHistoryDocuments(1))
  database.queryError = new Error("history query failed")

  await assert.rejects(
    cleanupPowerHistoryForDate(database as unknown as Firestore, CURRENT_FACTORY_DATE),
    /history query failed/,
  )
})

test("propagates batch commit errors", async () => {
  const database = new FakeFirestore(createExpiredHistoryDocuments(1))
  database.commitError = new Error("history delete failed")

  await assert.rejects(
    cleanupPowerHistoryForDate(database as unknown as Firestore, CURRENT_FACTORY_DATE),
    /history delete failed/,
  )
})

test("is safe to rerun after successful cleanup", async () => {
  const database = new FakeFirestore(createExpiredHistoryDocuments(451))

  assert.equal(await cleanupPowerHistoryForDate(database as unknown as Firestore, CURRENT_FACTORY_DATE), 451)
  assert.equal(await cleanupPowerHistoryForDate(database as unknown as Firestore, CURRENT_FACTORY_DATE), 0)
  assert.equal(database.documents.length, 0)
})
