import Link from "next/link"
import { JetBrains_Mono } from "next/font/google"
import { ChevronLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DevlogPanel } from "@/components/devlog/devlog-panel"

const jetbrains = JetBrains_Mono({ subsets: ["latin"] })

export default function DevlogPage() {
  return (
    <main className={`min-h-[100svh] bg-[#030507] ${jetbrains.className}`}>
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 py-6 sm:py-10 pb-[calc(env(safe-area-inset-bottom)+2.5rem)]">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            asChild
            className="group h-10 w-10 rounded-full border border-violet-500/40 bg-black/80 text-violet-300 shadow-[0_0_12px_rgba(139,92,246,0.25)] hover:bg-black/90"
          >
            <Link href="/">
              <ChevronLeft className="h-5 w-5 drop-shadow-[0_0_6px_rgba(139,92,246,0.6)] transition-transform duration-200 group-hover:-translate-x-0.5" />
            </Link>
          </Button>
          <div className="space-y-1 text-violet-100">
            <p className="text-[10px] uppercase tracking-[0.35em] text-violet-300/60">Devlog</p>
            <h1 className="text-lg sm:text-2xl font-semibold">
              <span className="text-violet-400">devlog@lifehq</span>:~$ timeline
            </h1>
          </div>
        </div>

        <DevlogPanel />
      </div>
    </main>
  )
}
