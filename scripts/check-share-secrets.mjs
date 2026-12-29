#!/usr/bin/env node
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { spawnSync } from "node:child_process"

// Report locations only: suspected values must never appear in diagnostics.
const root = fileURLToPath(new URL("../", import.meta.url))
const tracked = spawnSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], {
  cwd: root,
  encoding: "utf8",
})
if (tracked.status !== 0) {
  console.error("Run this check inside an initialized Git repository.")
  process.exit(2)
}

const rules = [
  ["private key", /-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----/],
  ["OpenAI-style key", /\bsk-[A-Za-z0-9_-]{20,}\b/],
  ["GitHub token", /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/],
  ["AWS access key", /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
  ["Telegram bot token", /\b\d{8,12}:[A-Za-z0-9_-]{30,}\b/],
  ["JWT", /\beyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\b/],
  ["Supabase secret", /\bsb_secret_[A-Za-z0-9_-]{16,}\b/],
  ["Slack token", /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/],
  ["credential in URL", /(?:https?|postgres(?:ql)?|mysql|mongodb(?:\+srv)?):\/\/[^\s/:]+:[^\s/@]+@/],
  ["literal credential", /\b(?:api[_-]?key|client[_-]?secret|service[_-]?role[_-]?key|password|bot[_-]?token)\b["']?\s*[:=]\s*["'][A-Za-z0-9_+/.=-]{20,}["']/i],
  ["local user path", /\/(?:Users|home)\/[^/\s"'`]+\//],
]
const privatePath = /(?:^|\/)(?:\.env(?:\..*)?|habitual\.private\.json|\.claude|\.codex|\.agents|\.aws|\.DS_Store)(?:\/|$)|\.(?:pem|key|p12|pfx|sqlite3?|db|zip)$/i
const paths = [...new Set(tracked.stdout.split("\0").filter(Boolean))].sort()
const issues = []
let checked = 0

function inspect(name, data, label = name) {
  if (name !== ".env.example" && privatePath.test(name)) issues.push(`${label}: private file`)
  if (data.includes(0)) return
  checked += 1
  data.toString("utf8").split(/\r?\n/).forEach((line, index) => {
    for (const [kind, pattern] of rules) {
      if (pattern.test(line)) issues.push(`${label}:${index + 1}: ${kind}`)
    }
  })
}

for (const name of paths) {
  const absolute = path.join(root, name)
  if (!fs.existsSync(absolute)) continue
  const stat = fs.lstatSync(absolute)
  if (stat.isSymbolicLink()) {
    issues.push(`${name}: symbolic link`)
    continue
  }
  if (stat.isFile()) inspect(name, fs.readFileSync(absolute))
}

// Also inspect staged bytes, so a secret cannot hide behind an edited worktree.
const staged = spawnSync("git", ["ls-files", "--stage", "-z"], { cwd: root, encoding: "utf8" })
for (const entry of staged.stdout.split("\0").filter(Boolean)) {
  const match = entry.match(/^\d+ ([a-f0-9]+) \d\t([\s\S]+)$/)
  if (!match) continue
  const [, object, name] = match
  const blob = spawnSync("git", ["cat-file", "blob", object], { cwd: root, maxBuffer: 20 * 1024 * 1024 })
  if (blob.status !== 0) {
    issues.push(`${name}: could not inspect staged content`)
    continue
  }
  inspect(name, blob.stdout, `${name} (index)`)
}

if (issues.length) {
  console.error([...new Set(issues)].join("\n"))
  process.exit(1)
}
console.log(`No suspected secrets found across ${paths.length} paths (${checked} text snapshots checked). Ignored local files and earlier commits are outside this check.`)
