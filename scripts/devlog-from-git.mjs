#!/usr/bin/env node
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import process from "node:process"

const args = process.argv.slice(2)
const flags = new Set(args.filter((arg) => arg.startsWith("--") && !arg.includes("=")))
const getArgValue = (name) => {
  const prefix = `${name}=`
  const match = args.find((arg) => arg.startsWith(prefix))
  return match ? match.slice(prefix.length) : null
}

const perCommit = flags.has("--per-commit")
const stdout = flags.has("--stdout")
const insert = flags.has("--insert")
const since = getArgValue("--since")
const until = getArgValue("--until")
const outPath = getArgValue("--out") || "devlog-import.json"
const userId = getArgValue("--user-id")

const format = "%H%x1f%aI%x1f%s%x1f%b%x1e"
const gitArgs = ["log", "--reverse", `--pretty=format:${format}`]
if (since) gitArgs.push(`--since=${since}`)
if (until) gitArgs.push(`--until=${until}`)

const result = spawnSync("git", gitArgs, { encoding: "utf8" })
if (result.status !== 0) {
  console.error(result.stderr || "Failed to read git log.")
  process.exit(result.status ?? 1)
}

const raw = result.stdout.trim()
if (!raw) {
  console.log("No git history found for the provided range.")
  process.exit(0)
}

const commits = raw
  .split("\x1e")
  .filter(Boolean)
  .map((record) => {
    const [hash, date, subject, body = ""] = record.split("\x1f")
    return {
      hash,
      date,
      subject: subject?.trim() || "(no subject)",
      body: body.trim(),
    }
  })

const toDay = (iso) => iso.split("T")[0]

const grouped = commits.reduce((map, commit) => {
  const day = toDay(commit.date)
  if (!map.has(day)) {
    map.set(day, { day, commits: [] })
  }
  map.get(day).commits.push(commit)
  return map
}, new Map())

const entries = perCommit
  ? commits.map((commit) => ({
      occurredAt: commit.date,
      title: commit.subject,
      summary: commit.subject,
      details: commit.body || null,
      highlights: null,
      blockers: null,
      nextSteps: null,
      tags: null,
      commitHashes: [commit.hash],
      source: "commit",
    }))
  : Array.from(grouped.values()).map(({ day, commits: dayCommits }) => {
      const lastCommit = dayCommits[dayCommits.length - 1]
      return {
        occurredAt: lastCommit.date,
        title: `Devlog ${day}`,
        summary: `${dayCommits.length} commits imported.`,
        details: dayCommits
          .map((commit) => {
            const body = commit.body ? `\n${commit.body}` : ""
            return `${commit.hash.slice(0, 7)} ${commit.subject}${body}`
          })
          .join("\n\n"),
        highlights: dayCommits.map((commit) => commit.subject),
        blockers: null,
        nextSteps: null,
        tags: null,
        commitHashes: dayCommits.map((commit) => commit.hash),
        source: "import",
      }
    })

if (insert) {
  if (!userId) {
    console.error("Missing --user-id for insert mode.")
    process.exit(1)
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    console.error("Missing SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_URL for insert mode.")
    process.exit(1)
  }
  const { createClient } = await import("@supabase/supabase-js")
  const supabase = createClient(url, key)

  const payload = entries.map((entry) => ({
    user_id: userId,
    occurred_at: entry.occurredAt,
    title: entry.title,
    summary: entry.summary,
    details: entry.details,
    highlights: entry.highlights,
    blockers: entry.blockers,
    next_steps: entry.nextSteps,
    tags: entry.tags,
    commit_hashes: entry.commitHashes,
    source: entry.source,
  }))

  const { error } = await supabase.from("devlog_entries").insert(payload)
  if (error) {
    console.error("Supabase insert failed:", error.message)
    process.exit(1)
  }
  console.log(`Inserted ${payload.length} devlog entries into Supabase.`)
  process.exit(0)
}

if (stdout) {
  console.log(JSON.stringify(entries, null, 2))
  process.exit(0)
}

const absoluteOut = path.resolve(process.cwd(), outPath)
fs.writeFileSync(absoluteOut, JSON.stringify(entries, null, 2))
console.log(`Wrote ${entries.length} entries to ${absoluteOut}`)
