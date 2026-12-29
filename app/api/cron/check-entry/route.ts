import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase-server'
import { createAdminClient } from '@/lib/supabase-admin'
import { dateStringToDate, formatDateLowercase, getTodayDateString } from '@/lib/date-utils'
import { buildDailyAssessment } from '@/lib/notifications/daily-assessment'
import { sendTelegramMessage, formatWeightReminder, formatIncompleteReminder, formatDailyAssessmentReport } from '@/lib/notifications/telegram'
import { normalizeSupplementDefinitions, normalizeSupplementLogs, type DailySupplementDefinition, type SupplementData } from '@/lib/daily-settings'

// Mark this route as dynamic (required for cron jobs and using request.headers)
export const dynamic = 'force-dynamic'

/**
 * Cron endpoint to check entry completion and send reminders
 * 
 * Schedule:
 * - Daily assessment reminder (adjust timezone offset in cron)
 * 
 * Example Vercel Cron config (vercel.json):
 * {
 *   "crons": [
 *     {
 *       "path": "/api/cron/check-entry?type=assessment",
 *       "schedule": "0 20 * * *"
 *     }
 *   ]
 * }
 */
export async function GET(request: NextRequest) {
  try {
    // Verify cron secret (optional but recommended)
    const authHeader = request.headers.get('authorization')
    const secretParam = request.nextUrl.searchParams.get('secret')
    const isAuthorized =
      authHeader === `Bearer ${process.env.CRON_SECRET}` ||
      secretParam === process.env.CRON_SECRET
    if (process.env.CRON_SECRET && !isAuthorized) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const telegramConfigured = Boolean(
      process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID
    )

    const searchParams = request.nextUrl.searchParams
    const checkType = searchParams.get('type') || 'assessment'

    const admin = createAdminClient()
    const supabase = admin ?? await createClient()
    const today = getTodayDateString()

    // For cron jobs, we need to get the user ID differently since there's no auth context
    // Option 1: Get from environment variable (recommended for single-user app)
    const userIdFromEnv = process.env.USER_ID
    
    // Option 2: Get first user from today's entries (fallback)
    let userId: string | null = null
    
    if (userIdFromEnv) {
      userId = userIdFromEnv
    } else {
      // Fallback: Get user from today's entry, or any recent entry
      const { data: entries, error: entriesError } = await supabase
        .from('daily_entries')
        .select('user_id')
        .order('date', { ascending: false })
        .limit(1)
      
      if (!entriesError && entries && entries.length > 0) {
        userId = entries[0].user_id
      } else {
        return NextResponse.json({ 
          error: 'No user found. Set USER_ID in environment variables or create an entry first.' 
        }, { status: 404 })
      }
    }
    
    if (!userId) {
      return NextResponse.json({ error: 'User ID not found' }, { status: 404 })
    }
    
    const { data: settings, error: settingsError } = await supabase
      .from("user_settings")
      .select("appetite_tracking_enabled, social_media_tracking_enabled")
      .eq("user_id", userId)
      .maybeSingle()

    if (settingsError) {
      console.error("Error fetching user settings:", settingsError)
    }

    // Get today's entry
    const { data: entry, error: entryError } = await supabase
      .from('daily_entries')
      .select('*')
      .eq('user_id', userId)
      .eq('date', today)
      .single()

    // PGRST116 = not found (entry doesn't exist yet) - this is fine, means entry is empty
    if (entryError && entryError.code !== 'PGRST116') {
      console.error('Error fetching entry:', entryError)
      return NextResponse.json({ error: 'Database error' }, { status: 500 })
    }

    let locationCount = 0
    let supplementDefinitions: DailySupplementDefinition[] | null = null
    let supplementLogs: Record<string, SupplementData> | null = null
    if (entry?.id) {
      const { count, error: locationsError } = await supabase
        .from("daily_entry_locations")
        .select("id", { count: "exact", head: true })
        .eq("entry_id", entry.id)
      if (locationsError) {
        console.error("Error fetching entry locations:", locationsError)
      } else if (typeof count === "number") {
        locationCount = count
      }
    }

    if (admin) {
      const { data: definitionRows, error: definitionError } = await admin
        .from("daily_supplement_definitions")
        .select("supplement_key, name, tracking_mode, default_slots, unit, active, required, sort_order")
        .eq("user_id", userId)
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true })

      if (definitionError) {
        console.error("Error fetching supplement definitions for assessment:", definitionError)
      } else {
        supplementDefinitions = normalizeSupplementDefinitions(
          (definitionRows ?? []).map((row, index) => ({
            id: row.supplement_key,
            name: row.name,
            trackingMode:
              row.tracking_mode === "scheduled" || row.tracking_mode === "dose" ? row.tracking_mode : "toggle",
            defaultSlots: Array.isArray(row.default_slots)
              ? row.default_slots.filter(
                  (slot): slot is "am" | "pm" | "as_needed" =>
                    slot === "am" || slot === "pm" || slot === "as_needed"
                )
              : [],
            unit: row.unit ?? null,
            active: row.active !== false,
            required: row.required === true,
            sortOrder: typeof row.sort_order === "number" ? row.sort_order : index,
            aliases: [],
          }))
        )
      }

      if (entry?.id) {
        const { data: supplementRows, error: supplementError } = await admin
          .from("daily_entry_supplements")
          .select("supplement_key, taken, amount, unit, slots, raw_data")
          .eq("entry_id", entry.id)

        if (supplementError) {
          console.error("Error fetching supplement logs for assessment:", supplementError)
        } else {
          supplementLogs = normalizeSupplementLogs(
            Object.fromEntries(
              (supplementRows ?? []).map((row) => [
                row.supplement_key,
                {
                  ...(row.raw_data ?? {}),
                  taken: row.taken === true,
                  amount:
                    typeof row.amount === "number"
                      ? row.amount
                      : typeof row.amount === "string" && row.amount.trim()
                        ? Number(row.amount)
                        : null,
                  unit: row.unit ?? null,
                  slots:
                    row.slots && typeof row.slots === "object" && !Array.isArray(row.slots)
                      ? row.slots
                      : undefined,
                },
              ])
            ),
            supplementDefinitions ?? undefined
          )
        }
      }
    }

    const assessment = buildDailyAssessment(entry || null, {
      locationCount,
      appetiteTrackingEnabled: settings?.appetite_tracking_enabled ?? false,
      socialMediaTrackingEnabled: settings?.social_media_tracking_enabled ?? false,
      supplementDefinitions,
      supplementLogs,
    })
    const dateLabel = formatDateLowercase(dateStringToDate(today))

    if (checkType === 'weight') {
      const message = formatWeightReminder()
      const sent = await sendTelegramMessage(message)
      return NextResponse.json({ 
        success: sent,
        message: sent ? 'Weight reminder sent' : 'Weight reminder failed',
        telegramConfigured,
      })
    }

    if (checkType === 'incomplete') {
      const message = formatIncompleteReminder(assessment.missingItems)
      const sent = await sendTelegramMessage(message)
      return NextResponse.json({ 
        success: sent,
        message: sent ? 'Incomplete reminder sent' : 'Incomplete reminder failed',
        missingFields: assessment.missingItems,
        telegramConfigured,
      })
    }

    if (checkType === 'assessment') {
      const message = formatDailyAssessmentReport(dateLabel, assessment.missingItems)
      const sent = await sendTelegramMessage(message)
      return NextResponse.json({
        success: sent,
        message: sent ? 'Assessment reminder sent' : 'Assessment reminder failed',
        missingFields: assessment.missingItems,
        telegramConfigured,
      })
    }

    return NextResponse.json({ 
      success: true,
      message: 'No reminder needed',
      missingFields: assessment.missingItems,
    })

  } catch (error) {
    console.error('Cron job error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
