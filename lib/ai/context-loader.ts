import { readFile } from "node:fs/promises"
import path from "node:path"

const PROJECT_CONTEXT_FILES = {
  "cooler-monitor": "cooler-monitor.md",
  "energy-monitoring": "energy-monitoring.md",
  "tray-watcher": "tray-watcher.md",
  "mixer-automation": "mixer-automation.md",
} as const

export type ProjectId = keyof typeof PROJECT_CONTEXT_FILES

export interface ProjectContextEntry {
  id: ProjectId
  content: string
}

const PROJECT_CONTEXT_DIR = path.join(
  process.cwd(),
  "lib",
  "ai",
  "project-contexts"
)

export async function loadProjectContext(
  projectId: ProjectId
): Promise<string | null> {
  const fileName = PROJECT_CONTEXT_FILES[projectId]
  const filePath = path.join(PROJECT_CONTEXT_DIR, fileName)

  try {
    const content = await readFile(filePath, "utf8")
    return content.trim()
  } catch (error) {
    console.warn(
      `[AI Context] Failed to load project context: ${projectId}`,
      error
    )
    return null
  }
}

export async function loadAllProjectContexts(): Promise<ProjectContextEntry[]> {
  const projectIds = Object.keys(PROJECT_CONTEXT_FILES) as ProjectId[]
  const entries = await Promise.all(
    projectIds.map(async (projectId) => {
      const content = await loadProjectContext(projectId)
      if (!content) {
        return null
      }

      return { id: projectId, content }
    })
  )

  return entries.filter(
    (entry): entry is ProjectContextEntry => entry !== null
  )
}

export function formatProjectContextLibrary(
  entries: ProjectContextEntry[]
): string {
  return entries
    .map((entry) => `### Project: ${entry.id}\n${entry.content}`)
    .join("\n\n")
}

export async function getProjectContextLibrary(): Promise<string | null> {
  const entries = await loadAllProjectContexts()
  if (entries.length === 0) {
    return null
  }

  return formatProjectContextLibrary(entries)
}
