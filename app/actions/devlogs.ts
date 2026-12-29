"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase-server"
import type { DevlogEntry, DevlogEntryInput } from "@/lib/devlog"

const requireUser = async () => {
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) {
    throw new Error("Not authenticated")
  }
  return { supabase, user }
}

const normalizeList = (values?: string[]) => (values && values.length > 0 ? values : null)

export async function getDevlogEntries({
  limit = 50,
  before,
  after,
}: {
  limit?: number
  before?: string
  after?: string
} = {}): Promise<DevlogEntry[]> {
  const { supabase, user } = await requireUser()

  let query = supabase
    .from("devlog_entries")
    .select("*")
    .eq("user_id", user.id)
    .order("occurred_at", { ascending: false })
    .limit(limit)

  if (before) query = query.lt("occurred_at", before)
  if (after) query = query.gt("occurred_at", after)

  const { data, error } = await query

  if (error) throw error
  return (data ?? []) as DevlogEntry[]
}

export async function createDevlogEntry(input: DevlogEntryInput): Promise<DevlogEntry> {
  const { supabase, user } = await requireUser()
  const title = input.title?.trim()

  if (!title) {
    throw new Error("Title is required.")
  }

  const occurredAt = input.occurredAt ? new Date(input.occurredAt) : new Date()
  if (Number.isNaN(occurredAt.getTime())) {
    throw new Error("Invalid date/time.")
  }

  const payload = {
    user_id: user.id,
    occurred_at: occurredAt.toISOString(),
    title,
    summary: input.summary?.trim() || null,
    details: input.details?.trim() || null,
    highlights: normalizeList(input.highlights),
    blockers: normalizeList(input.blockers),
    next_steps: normalizeList(input.nextSteps),
    tags: normalizeList(input.tags),
    commit_hashes: normalizeList(input.commitHashes),
    lines_added: Number.isFinite(input.linesAdded) ? input.linesAdded : null,
    lines_deleted: Number.isFinite(input.linesDeleted) ? input.linesDeleted : null,
    files_changed: Number.isFinite(input.filesChanged) ? input.filesChanged : null,
    source: input.source ?? "manual",
  }

  const { data, error } = await supabase
    .from("devlog_entries")
    .insert(payload)
    .select()
    .single()

  if (error) throw error

  revalidatePath("/")
  return data as DevlogEntry
}
