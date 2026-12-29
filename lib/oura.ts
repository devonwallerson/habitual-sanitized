export const OURA_AUTH_URL = "https://cloud.ouraring.com/oauth/authorize"
export const OURA_TOKEN_URL = "https://api.ouraring.com/oauth/token"
export const OURA_API_BASE = "https://api.ouraring.com/v2/usercollection"

export type OuraTokenResponse = {
  access_token: string
  refresh_token: string
  expires_in: number
  token_type?: string
  scope?: string
}

export type OuraDailyReadiness = {
  day?: string
  date?: string
  score?: number | null
  updated_at?: string | null
}

export type OuraDailySleep = {
  day?: string
  date?: string
  score?: number | null
  total_sleep_duration?: number | null
  bedtime_start?: string | null
  bedtime_end?: string | null
  updated_at?: string | null
}

export type OuraSleep = {
  day?: string
  date?: string
  bedtime_start?: string | null
  bedtime_end?: string | null
  total_sleep_duration?: number | null
  type?: string | null
  updated_at?: string | null
}

export type OuraDailyActivity = {
  day?: string
  date?: string
  score?: number | null
  steps?: number | null
  updated_at?: string | null
}

const normalizeOuraDay = (value: string | null | undefined) => {
  if (!value) return null
  if (value.length >= 10) {
    return value.slice(0, 10)
  }
  return value
}

export const resolveOuraDay = (
  value: { day?: string; date?: string; timestamp?: string } | null | undefined
) => normalizeOuraDay(value?.day ?? value?.date ?? value?.timestamp ?? null)
