import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase-server"
import { OURA_TOKEN_URL, type OuraTokenResponse } from "@/lib/oura"

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams
  const error = searchParams.get("error")
  const code = searchParams.get("code")

  const origin = new URL(request.url).origin

  if (error) {
    return NextResponse.redirect(new URL(`/settings?oura=error`, origin))
  }

  if (!code) {
    return NextResponse.json({ error: "Missing authorization code." }, { status: 400 })
  }

  const clientId = process.env.OURA_CLIENT_ID
  const clientSecret = process.env.OURA_CLIENT_SECRET
  if (!clientId || !clientSecret) {
    return NextResponse.json({ error: "Missing Oura credentials." }, { status: 500 })
  }

  const redirectUri =
    process.env.OURA_REDIRECT_URI ?? `${origin}/api/oura/callback`

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
  })

  const response = await fetch(OURA_TOKEN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  })

  if (!response.ok) {
    const message = await response.text()
    return NextResponse.json(
      { error: `Oura token exchange failed: ${message}` },
      { status: 500 }
    )
  }

  const payload = (await response.json()) as OuraTokenResponse
  const expiresAt = new Date(Date.now() + payload.expires_in * 1000).toISOString()

  const supabase = await createClient()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError || !user) {
    return NextResponse.redirect(new URL("/login", origin))
  }

  const { error: upsertError } = await supabase
    .from("oura_tokens")
    .upsert({
      user_id: user.id,
      access_token: payload.access_token,
      refresh_token: payload.refresh_token,
      token_type: payload.token_type ?? null,
      scope: payload.scope ?? null,
      expires_at: expiresAt,
      last_sync_at: null,
    })

  if (upsertError) {
    return NextResponse.json({ error: upsertError.message }, { status: 500 })
  }

  return NextResponse.redirect(new URL(`/settings?oura=connected`, origin))
}
