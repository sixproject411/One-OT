import type { ProjectFirestore } from "@/lib/types/project"

function serializeTimestamp(timestamp: ProjectFirestore["createdAt"] | null | undefined) {
  if (!timestamp) {
    return null
  }

  try {
    return timestamp.toDate().toISOString()
  } catch {
    return null
  }
}

export function prepareProjectForExport(project: ProjectFirestore) {
  return {
    id: project.id,
    name: project.name,
    description: project.description,
    iconName: project.iconName,
    category: project.category,
    accentColor: project.accentColor,
    status: project.status,
    statusReason: project.statusReason,
    order: project.order,
    createdAt: serializeTimestamp(project.createdAt),
    createdBy: project.createdBy,
    updatedAt: serializeTimestamp(project.updatedAt),
    updatedBy: project.updatedBy,
  }
}

export function prepareAllProjectsForExport(projects: ProjectFirestore[]) {
  return projects.map((project) => prepareProjectForExport(project))
}

export function toJSONString(data: unknown) {
  return JSON.stringify(data, null, 2)
}

export function downloadJSON(jsonString: string, filename: string) {
  const blob = new Blob([jsonString], { type: "application/json" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")

  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export async function copyToClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch (error) {
    console.error("Copy to clipboard failed:", error)
  }

  try {
    const textArea = document.createElement("textarea")
    textArea.value = text
    textArea.style.position = "fixed"
    textArea.style.left = "-9999px"
    textArea.style.top = "0"
    textArea.setAttribute("readonly", "")
    document.body.appendChild(textArea)
    textArea.focus()
    textArea.select()

    const success = document.execCommand("copy")
    document.body.removeChild(textArea)
    return success
  } catch (error) {
    console.error("Copy fallback failed:", error)
    return false
  }
}
