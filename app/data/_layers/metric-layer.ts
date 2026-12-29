import {
  MOOD_COMPOSITE_COMPONENT_CONFIG,
  computeMoodComposite,
  type MoodCategory,
  type MoodCompositeConfidenceBand,
} from "@/lib/mood-composite"
import type { FitnessSessionAnalyticsRow } from "@/app/actions/fitness-session-analytics"

type MinimalWorkoutEntry = {
  date: string
  program_day: string
  gym_id: string | null
  lifts: unknown[]
}

type MetricEntry = {
  date: string
  mind_tone_score?: number | null
  mind_descriptors?: string[] | null
  primary_mood_tag: string | null
  mood_intensity: number | null
  mood_tags: string[] | null
  thought_priorities: string[] | null
  energy_rating: number | null
  stress_rating: number | null
  focus_rating: number | null
  productivity_rating: number | null
  events?: Array<{ id: string }> | null
  oura_sleep_score: number | null
  oura_sleep_start_at: string | null
}

export function buildFallbackFitnessSessions(workoutEntries: MinimalWorkoutEntry[]): FitnessSessionAnalyticsRow[] {
  return workoutEntries.map((entry, index) => {
    const sessionType: FitnessSessionAnalyticsRow["sessionType"] =
      entry.program_day === "active_recovery"
        ? "active_recovery"
        : entry.program_day === "rest" || entry.program_day === "full_rest"
          ? "full_rest"
          : "training"
    const lifts = Array.isArray(entry.lifts) ? entry.lifts : []
    return {
      id: `workout-fallback-${entry.date}-${entry.program_day}-${index}`,
      logDate: entry.date,
      dayKey: entry.program_day,
      sessionType,
      gymId: entry.gym_id ?? null,
      quality: null,
      isLegacyTag: false,
      sourceWorkoutEntryId: null,
      exercises: lifts.map((lift) => ({
        exerciseKey:
          lift && typeof lift === "object" && "id" in lift && typeof (lift as { id?: unknown }).id === "string"
            ? (lift as { id: string }).id
            : "exercise",
        payload: lift && typeof lift === "object" ? (lift as Record<string, unknown>) : null,
        confirmedAt:
          lift && typeof lift === "object" && "confirmedAt" in lift && typeof (lift as { confirmedAt?: unknown }).confirmedAt === "string"
            ? (lift as { confirmedAt: string }).confirmedAt
            : null,
      })),
    }
  })
}

export function buildMoodCompositeBreakdown(
  entries: MetricEntry[],
  scoreDates: string[],
  resolveMoodCategory: (tagId: string) => MoodCategory | undefined
) {
  if (scoreDates.length === 0) return null
  const dateSet = new Set(scoreDates)
  const entryByDate = new Map(entries.filter((entry) => dateSet.has(entry.date)).map((entry) => [entry.date, entry]))

  let scoredDays = 0
  let scoreSum = 0
  let confidenceSum = 0
  const bandCounts = { good: 0, neutral: 0, poor: 0 }
  const confidenceCounts: Record<MoodCompositeConfidenceBand, number> = {
    high: 0,
    medium: 0,
    low: 0,
    none: 0,
  }
  const componentStats = new Map<string, { sum: number; count: number }>()

  scoreDates.forEach((date) => {
    const entry = entryByDate.get(date)
    if (!entry) return
    const composite = computeMoodComposite({
      mindToneScore: entry.mind_tone_score ?? null,
      mindDescriptors: entry.mind_descriptors ?? null,
      primaryMoodTag: entry.primary_mood_tag ?? null,
      moodIntensity: entry.mood_intensity ?? null,
      moodTags: entry.mood_tags ?? null,
      thoughtPriorities: entry.thought_priorities ?? null,
      energyRating: entry.energy_rating ?? null,
      stressRating: entry.stress_rating ?? null,
      focusRating: entry.focus_rating ?? null,
      productivityRating: entry.productivity_rating ?? null,
      resolveMoodCategory,
    })

    confidenceCounts[composite.confidenceBand] += 1
    if (typeof composite.score !== "number" || Number.isNaN(composite.score)) return
    scoredDays += 1
    scoreSum += composite.score
    confidenceSum += composite.confidence

    if (composite.band) {
      bandCounts[composite.band] += 1
    }

    MOOD_COMPOSITE_COMPONENT_CONFIG.forEach((component) => {
      const value = composite.components[component.key]
      if (typeof value !== "number" || Number.isNaN(value)) return
      const current = componentStats.get(component.key) ?? { sum: 0, count: 0 }
      current.sum += value
      current.count += 1
      componentStats.set(component.key, current)
    })
  })

  const components = MOOD_COMPOSITE_COMPONENT_CONFIG.map((component) => {
    const values = componentStats.get(component.key)
    const average = values && values.count > 0 ? values.sum / values.count : null
    return {
      ...component,
      average,
      coverage: scoredDays > 0 && values ? Math.round((values.count / scoredDays) * 100) : 0,
    }
  })

  return {
    totalDays: scoreDates.length,
    scoredDays,
    averageScore: scoredDays > 0 ? scoreSum / scoredDays : null,
    averageConfidence: scoredDays > 0 ? confidenceSum / scoredDays : 0,
    bandCounts,
    confidenceCounts,
    components,
  }
}

export function buildSexCadenceStats(args: {
  entries: MetricEntry[]
  rangeDates: string[]
  getWeekKey: (dateString: string) => string
  buildWeekSequence: (startKey: string, endKey: string) => string[]
  todayKey: string
  quantile: (sorted: number[], q: number) => number | null
  dateStringToDate: (dateString: string) => Date
}) {
  const { entries, rangeDates, getWeekKey, buildWeekSequence, todayKey, quantile, dateStringToDate } = args
  const rangeDateSet = new Set(rangeDates)
  const uniqueDates = new Set<string>()
  entries.forEach((entry) => {
    if (!rangeDateSet.has(entry.date)) return
    if (!entry.events?.some((event) => event.id === "sex")) return
    uniqueDates.add(entry.date)
  })
  const sexEventDates = Array.from(uniqueDates).sort()

  if (sexEventDates.length === 0) {
    return {
      sexEventDates,
      medianGapDays: null,
      averageGapDays: null,
      shortestGapDays: null,
      longestGapDays: null,
      daysSinceLast: null,
      lastLoggedDate: null as string | null,
      currentWeeklyStreak: 0,
      longestWeeklyStreak: 0,
    }
  }

  const gaps: number[] = []
  for (let index = 1; index < sexEventDates.length; index += 1) {
    const prev = dateStringToDate(sexEventDates[index - 1]).getTime()
    const next = dateStringToDate(sexEventDates[index]).getTime()
    const diffDays = Math.round((next - prev) / (1000 * 60 * 60 * 24))
    if (Number.isFinite(diffDays) && diffDays > 0) {
      gaps.push(diffDays)
    }
  }
  const sortedGaps = [...gaps].sort((a, b) => a - b)
  const medianGapDays = sortedGaps.length > 0 ? quantile(sortedGaps, 0.5) : null
  const averageGapDays = sortedGaps.length > 0 ? sortedGaps.reduce((sum, value) => sum + value, 0) / sortedGaps.length : null
  const shortestGapDays = sortedGaps.length > 0 ? sortedGaps[0] : null
  const longestGapDays = sortedGaps.length > 0 ? sortedGaps[sortedGaps.length - 1] : null
  const lastLoggedDate = sexEventDates[sexEventDates.length - 1] ?? null
  const daysSinceLast =
    lastLoggedDate !== null
      ? Math.max(
          0,
          Math.round((dateStringToDate(todayKey).getTime() - dateStringToDate(lastLoggedDate).getTime()) / (1000 * 60 * 60 * 24))
        )
      : null

  const sexWeeks = Array.from(new Set(sexEventDates.map((date) => getWeekKey(date)))).sort()
  let longestWeeklyStreak = 0
  let currentWeeklyStreak = 0
  if (sexWeeks.length > 0) {
    const weekSet = new Set(sexWeeks)
    const orderedWeeks = buildWeekSequence(sexWeeks[0], sexWeeks[sexWeeks.length - 1])
    let streak = 0
    orderedWeeks.forEach((week) => {
      if (weekSet.has(week)) {
        streak += 1
        longestWeeklyStreak = Math.max(longestWeeklyStreak, streak)
      } else {
        streak = 0
      }
    })
    for (let index = orderedWeeks.length - 1; index >= 0; index -= 1) {
      if (!weekSet.has(orderedWeeks[index])) break
      currentWeeklyStreak += 1
    }
  }

  return {
    sexEventDates,
    medianGapDays,
    averageGapDays,
    shortestGapDays,
    longestGapDays,
    daysSinceLast,
    lastLoggedDate,
    currentWeeklyStreak,
    longestWeeklyStreak,
  }
}

export function buildSleepScoreBedtimeModel(args: {
  entries: MetricEntry[]
  getTimeMinutes: (value: string | null) => number | null
  normalizeSleepMinutes: (minutes: number) => number
  preferredSleepStartMin: number
  preferredSleepEndMin: number
  minutesPerDay: number
  chartColors: {
    positive: string
    neutral: string
    negative: string
  }
  formatClockTime: (minutes: number) => string
  quantile: (sorted: number[], q: number) => number | null
}) {
  const {
    entries,
    getTimeMinutes,
    normalizeSleepMinutes,
    preferredSleepStartMin,
    preferredSleepEndMin,
    minutesPerDay,
    chartColors,
    formatClockTime,
    quantile,
  } = args

  const points = entries
    .map((entry) => {
      if (typeof entry.oura_sleep_score !== "number" || Number.isNaN(entry.oura_sleep_score)) return null
      const startMinutes = getTimeMinutes(entry.oura_sleep_start_at)
      if (typeof startMinutes !== "number" || Number.isNaN(startMinutes)) return null
      const bedtimeHour = normalizeSleepMinutes(startMinutes) / 60
      const startCompare =
        startMinutes < preferredSleepEndMin ? startMinutes + minutesPerDay : startMinutes
      const outsideWindow = startCompare > preferredSleepStartMin
      return {
        bedtimeHour,
        sleepScore: entry.oura_sleep_score,
        date: entry.date,
        outsideWindow,
        bedtimeLabel: formatClockTime(startMinutes),
      }
    })
    .filter((point): point is NonNullable<typeof point> => Boolean(point))
    .sort((a, b) => (a.date < b.date ? -1 : 1))

  if (points.length === 0) {
    return {
      series: [] as Array<{
        bedtimeHour: number
        sleepScore: number
        date: string
        outsideWindow: boolean
        bedtimeLabel: string
        isOutlier: boolean
        color: string
      }>,
      stats: {
        inWindowCount: 0,
        outlierCount: 0,
        medianBedtime: null as number | null,
        averageScoreInWindow: null as number | null,
        averageScoreOutsideWindow: null as number | null,
      },
    }
  }

  const bedtimes = points.map((point) => point.bedtimeHour).sort((a, b) => a - b)
  const q1 = quantile(bedtimes, 0.25)
  const q3 = quantile(bedtimes, 0.75)
  const iqr = typeof q1 === "number" && typeof q3 === "number" ? q3 - q1 : null
  const lowerFence = typeof iqr === "number" && typeof q1 === "number" ? q1 - 1.5 * iqr : null
  const upperFence = typeof iqr === "number" && typeof q3 === "number" ? q3 + 1.5 * iqr : null

  const series = points.map((point) => {
    const isOutlier =
      typeof lowerFence === "number" && typeof upperFence === "number"
        ? point.bedtimeHour < lowerFence || point.bedtimeHour > upperFence
        : false
    const color = isOutlier
      ? chartColors.negative
      : point.outsideWindow
        ? chartColors.neutral
        : chartColors.positive
    return {
      ...point,
      isOutlier,
      color,
    }
  })

  const inWindow = series.filter((point) => !point.outsideWindow)
  const outsideWindow = series.filter((point) => point.outsideWindow)
  const average = (values: number[]) => (values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : null)

  return {
    series,
    stats: {
      inWindowCount: inWindow.length,
      outlierCount: series.filter((point) => point.isOutlier).length,
      medianBedtime: quantile(bedtimes, 0.5),
      averageScoreInWindow: average(inWindow.map((point) => point.sleepScore)),
      averageScoreOutsideWindow: average(outsideWindow.map((point) => point.sleepScore)),
    },
  }
}
