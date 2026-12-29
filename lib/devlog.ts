export type DevlogSource = "manual" | "agent" | "commit" | "import"

export interface DevlogEntry {
  id: string
  user_id: string
  occurred_at: string
  title: string
  summary: string | null
  details: string | null
  highlights: string[] | null
  blockers: string[] | null
  next_steps: string[] | null
  tags: string[] | null
  commit_hashes: string[] | null
  lines_added?: number | null
  lines_deleted?: number | null
  files_changed?: number | null
  source: DevlogSource
  created_at: string
  updated_at: string
}

export type DevlogEntryInput = {
  occurredAt?: string
  title: string
  summary?: string
  details?: string
  highlights?: string[]
  blockers?: string[]
  nextSteps?: string[]
  tags?: string[]
  commitHashes?: string[]
  linesAdded?: number
  linesDeleted?: number
  filesChanged?: number
  source?: DevlogSource
}
