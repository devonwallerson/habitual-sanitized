import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase-server"
import { sendTelegramMessage } from "@/lib/notifications/telegram"
import { APP_BRAND } from "@/lib/brand"

export const dynamic = "force-dynamic"

export async function POST() {
  const supabase = await createClient()

  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
  }

  const sent = await sendTelegramMessage(
    `✅ ${APP_BRAND.name} test message sent at ${new Date().toLocaleString()}`
  )

  if (!sent) {
    return NextResponse.json({ success: false, message: "Failed to send test message" }, { status: 500 })
  }

  return NextResponse.json({ success: true, message: "Test message sent" })
}
