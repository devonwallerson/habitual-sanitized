const [majorRaw] = process.versions.node.split(".")
const major = Number(majorRaw)

const MIN = 20
const MAX_EXCLUSIVE = 23

if (Number.isFinite(major) && major >= MIN && major < MAX_EXCLUSIVE) {
  process.exit(0)
}

console.error("")
console.error("Unsupported Node.js version for this project.")
console.error(`Detected: v${process.versions.node}`)
console.error("Required: >=20 and <23")
console.error("")
console.error("Quick fix (macOS/Homebrew):")
console.error("  brew install node@22")
console.error('  export PATH="/opt/homebrew/opt/node@22/bin:$PATH"')
console.error("  npm run build")
console.error("")

process.exit(1)
