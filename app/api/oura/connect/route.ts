import { NextRequest, NextResponse } from "next/server"
import { OURA_AUTH_URL } from "@/lib/oura"

export async function GET(request: NextRequest) {
  const clientId = process.env.OURA_CLIENT_ID
  if (!clientId) {
    return NextResponse.json({ error: "Missing OURA_CLIENT_ID" }, { status: 500 })
  }

  const origin = new URL(request.url).origin
  const redirectUri =
    process.env.OURA_REDIRECT_URI ?? `${origin}/api/oura/callback`
  const scope =
    process.env.OURA_SCOPE ?? "daily sleep readiness activity"

  const params = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: redirectUri,
    scope,
  })

  return NextResponse.redirect(`${OURA_AUTH_URL}?${params.toString()}`)
}
