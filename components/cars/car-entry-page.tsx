"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, Check, Pencil, Save, Scale, Trash2, X } from "lucide-react"
import { createCar, createCarBrand, deleteCar, updateCar } from "@/app/actions/cars"
import { generateCarAiSuggestions } from "@/app/actions/cars-ai"
import CarAiAssistant from "@/components/cars/car-ai-assistant"
import { StarRating } from "@/components/star-rating"
import { AppShell } from "@/components/ui/app-shell"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { StickyActionBar } from "@/components/ui/sticky-action-bar"
import { Textarea } from "@/components/ui/textarea"
import {
  buildCarAiCurrentValues,
  CAR_AI_FACT_FIELDS,
  CAR_AI_LIVABILITY_OPTIONS,
  CAR_AI_SCORE_FIELDS,
  mergeCarAiValuesIntoCar,
  type CarAiCurrentValues,
  type CarAiFactKey,
  type CarAiFieldKey,
  type CarAiScoreKey,
  type CarAiSuggestionResult,
} from "@/lib/car-ai"
import { useCarsData } from "@/lib/use-cars-data"
import { useCompareCars } from "@/lib/use-compare-cars"
import { cn } from "@/lib/utils"
import {
  formatBodyStyle,
  formatDrivetrain,
  formatEngineCylinders,
  formatEngineDisplacement,
  formatEngineSummary,
  formatHorsepower,
  formatMpg,
  formatPowertrain,
  formatSegmentFromCar,
  formatSizeClass,
  formatTorque,
  getBrandById,
  getPersonalAverage,
  getPersonalScore,
  getPersonalTone,
  getLivabilityTone,
  getYearRangeLabel,
  type Car as CarType,
  type CarBodyStyle,
  type CarDrivetrain,
  type CarPowertrain,
  type CarSizeClass,
  type LivabilityGrade,
} from "@/lib/cars-mock"
import { readCarsDetailBackContext } from "@/lib/cars-navigation"

const BODY_STYLE_OPTIONS: CarBodyStyle[] = ["suv", "sedan", "coupe", "hatchback", "wagon", "truck", "convertible"]
const SIZE_CLASS_OPTIONS: CarSizeClass[] = ["subcompact", "compact", "midsize", "full_size"]
const POWERTRAIN_OPTIONS: CarPowertrain[] = ["gas", "hybrid", "phev", "ev"]
const DRIVETRAIN_OPTIONS: CarDrivetrain[] = ["fwd", "awd", "rwd", "4wd"]
const LIVABILITY_OPTIONS: LivabilityGrade[] = [...CAR_AI_LIVABILITY_OPTIONS]

const FACT_FIELD_KEY_SET = new Set<CarAiFactKey>(CAR_AI_FACT_FIELDS.map((field) => field.key))
const SCORE_FIELD_KEY_SET = new Set<CarAiScoreKey>(CAR_AI_SCORE_FIELDS.map((field) => field.key))
const ENTRY_PAGE_BACKGROUND_CLASS =
  "bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.035),_transparent_26%),linear-gradient(180deg,_#181b1f_0%,_#101214_18%,_#090b0d_42%,_#050505_100%)]"
const SURFACE_CLASS = "rounded-[18px] border border-white/6 bg-[#090b0d] shadow-[0_16px_36px_rgba(0,0,0,0.24)]"
const INPUT_CLASS = "h-10 sm:h-11 rounded-[12px] border-white/8 bg-[#050607] text-white placeholder:text-white/24"
const TEXTAREA_CLASS = "min-h-[132px] rounded-[14px] border-white/8 bg-[#050607] text-white placeholder:text-white/24"
const CHIP_CLASS = "rounded-[12px] border border-white/8 bg-white/[0.03] px-3 py-1.5 text-[10px] uppercase tracking-[0.18em] text-white/58"
const READONLY_VALUE_CLASS = "flex min-h-10 sm:min-h-11 items-center rounded-[12px] border border-white/8 bg-[#050607] px-3 text-sm text-white"
const FIELD_CARD_BASE_CLASS = "rounded-[16px] border border-white/6 bg-[#0c0e10] p-3"
const CONTROL_CLASS = "border-white/8 bg-[#050607] text-white/72"
const SUGGESTION_BUTTON_CLASS =
  "inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/8 bg-[#050607] text-white/58 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
const MOBILE_COMPACT_CARD_CLASS =
  "max-sm:rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:p-0 max-sm:shadow-none"

const valuesEqual = (left: unknown, right: unknown) => {
  if (left == null && right == null) return true
  return left === right
}

type CarEntryPageProps = {
  carId: string
}

function Section({
  title,
  children,
  className,
}: {
  title: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <section className={cn(SURFACE_CLASS, "min-w-0 px-3 py-3 sm:p-5", className)}>
      <div className="mb-4 text-[10px] font-medium uppercase tracking-[0.3em] text-muted-foreground">{title}</div>
      {children}
    </section>
  )
}

function TogglePill({
  active,
  label,
  onClick,
}: {
  active: boolean
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1 text-[11px] uppercase tracking-[0.22em] transition",
        active
          ? "border-[hsl(var(--magenta))] bg-white/5 text-[hsl(var(--magenta))]"
          : "border-white/10 bg-transparent text-muted-foreground hover:text-foreground"
      )}
    >
      {label}
    </button>
  )
}

function MetaChip({ children, tone }: { children: React.ReactNode; tone?: string }) {
  return <div className={cn(CHIP_CLASS, tone)}>{children}</div>
}

function FieldCard({
  label,
  action,
  children,
  footer,
  className,
  hasSuggestion = false,
}: {
  label: string
  action?: React.ReactNode
  children: React.ReactNode
  footer?: React.ReactNode
  className?: string
  hasSuggestion?: boolean
}) {
  return (
    <div className={cn("min-w-0", FIELD_CARD_BASE_CLASS, hasSuggestion && "border-[hsl(var(--magenta))]/25 bg-[linear-gradient(180deg,_rgba(255,255,255,0.1),_rgba(255,255,255,0.035))]", className)}>
      <div className="flex items-center justify-between gap-3">
        <div className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">{label}</div>
        {action}
      </div>
      <div className="mt-3">{children}</div>
      {footer ? <div className="mt-3">{footer}</div> : null}
    </div>
  )
}

function CompactField({
  label,
  children,
  footer,
  className,
}: {
  label: string
  children: React.ReactNode
  footer?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("min-w-0 space-y-2", className)}>
      <div className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">{label}</div>
      {children}
      {footer ? <div>{footer}</div> : null}
    </div>
  )
}

function SuggestionConfidence({ confidence }: { confidence: CarAiSuggestionResult["confidence"] | null }) {
  if (!confidence) return null

  const tone =
    confidence === "high"
      ? "border-emerald-400/18 bg-emerald-500/10 text-emerald-100"
      : confidence === "medium"
        ? "border-amber-400/18 bg-amber-500/10 text-amber-100"
        : "border-orange-400/18 bg-orange-500/10 text-orange-100"

  return <div className={cn("rounded-[10px] border px-2 py-1 text-[9px] uppercase tracking-[0.22em]", tone)}>{confidence}</div>
}

function InlineAiSuggestion({
  children,
  confidence,
  onAccept,
  onDismiss,
}: {
  children: React.ReactNode
  confidence: CarAiSuggestionResult["confidence"] | null
  onAccept: () => void
  onDismiss: () => void
}) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-2 rounded-[12px] border px-3 py-2", CONTROL_CLASS)}>
      <div className="min-w-0 flex items-center gap-2">
        <div className="rounded-full border border-[hsl(var(--magenta))]/40 bg-white/5 px-2 py-1 text-[9px] uppercase tracking-[0.22em] text-[hsl(var(--magenta))]">
          AI
        </div>
        <div className="min-w-0 text-sm text-foreground">{children}</div>
      </div>
      <div className="flex items-center gap-2">
        <SuggestionConfidence confidence={confidence} />
        <button type="button" className={SUGGESTION_BUTTON_CLASS} onClick={onAccept} aria-label="Apply AI suggestion">
          <Check className="h-3.5 w-3.5" />
        </button>
        <button type="button" className={SUGGESTION_BUTTON_CLASS} onClick={onDismiss} aria-label="Dismiss AI suggestion">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}

export default function CarEntryPage({ carId }: CarEntryPageProps) {
  const router = useRouter()
  const { cars, brands, isLoading, refresh } = useCarsData()
  const compare = useCompareCars()

  const isNew = carId === "new"
  const car = useMemo(() => (isNew ? null : cars.find((entry) => entry.id === carId) ?? null), [carId, cars, isNew])
  const brand = car ? getBrandById(car.brandId, brands) : null

  const [draft, setDraft] = useState<CarType | null>(car)
  const [isEditing, setIsEditing] = useState(isNew)
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [brandMode, setBrandMode] = useState<"existing" | "new">("existing")
  const [newBrandName, setNewBrandName] = useState("")
  const [newBrandLogoUrl, setNewBrandLogoUrl] = useState("")
  const [aiResult, setAiResult] = useState<CarAiSuggestionResult | null>(null)
  const [aiRunNote, setAiRunNote] = useState("")
  const [aiError, setAiError] = useState<string | null>(null)
  const [isAiRunning, setIsAiRunning] = useState(false)
  const [dismissedAiKeys, setDismissedAiKeys] = useState<CarAiFieldKey[]>([])

  const handleBack = () => {
    const backContext = readCarsDetailBackContext()
    if (backContext?.type === "list") {
      router.push(`/cars/lists/${backContext.listId}`)
      return
    }
    if (backContext?.type === "brand") {
      router.push(`/cars/brands/${backContext.brandId}`)
      return
    }
    router.push("/cars")
  }

  useEffect(() => {
    if (car) {
      setDraft(car)
      setIsEditing(false)
      setBrandMode("existing")
      setNewBrandName("")
      setNewBrandLogoUrl("")
      setAiResult(null)
      setAiError(null)
      setAiRunNote("")
      setDismissedAiKeys([])
    }
  }, [car])

  useEffect(() => {
    if (isNew) {
      const currentYear = new Date().getFullYear()
      setDraft((current) => {
        if (current?.id === "new") {
          if (!current.brandId && brands[0]?.id) {
            return { ...current, brandId: brands[0].id }
          }
          return current
        }

        return {
          id: "new",
          brandId: brands[0]?.id ?? "",
          model: "",
          trim: "",
          modelYearStart: currentYear,
          modelYearEnd: null,
          isCurrent: true,
          generation: "",
          bodyStyle: "sedan",
          sizeClass: "compact",
          luxuryFlag: false,
          premiumFlag: false,
          sportyFlag: false,
          refreshFlag: false,
          powertrain: "gas",
          drivetrain: "fwd",
          turbocharged: false,
          supercharged: false,
          engineDisplacement: undefined,
          engineCylinders: undefined,
          horsepower: undefined,
          torque: undefined,
          zeroToSixty: undefined,
          mpgCity: undefined,
          mpgHighway: undefined,
          mpgCombined: undefined,
          valueUnder40kUnder40kMiles: false,
          photoUrl: "",
          notes: "",
          ratings: {},
          livabilityGrade: undefined,
          favoriteFlag: false,
        }
      })
      setIsEditing(true)
      setBrandMode("existing")
      setNewBrandName("")
      setNewBrandLogoUrl("")
      setAiResult(null)
      setAiError(null)
      setAiRunNote("")
      setDismissedAiKeys([])
    }
  }, [isNew, brands])

  useEffect(() => {
    setDismissedAiKeys([])
  }, [aiResult])

  const displayCar = draft
  const displayBrand = displayCar ? getBrandById(displayCar.brandId, brands) : null
  const effectiveBrandName = brandMode === "new" ? newBrandName.trim() : displayBrand?.name ?? ""
  const canRunAi = Boolean(displayCar?.modelYearStart && effectiveBrandName && displayCar?.model.trim())
  const isCompared = displayCar ? compare.isSelected(displayCar.id) : false
  const currentAiValues = useMemo(() => (displayCar ? buildCarAiCurrentValues(displayCar) : null), [displayCar])
  const aiDraft = useMemo(
    () =>
      displayCar
        ? {
            carId: isNew ? null : displayCar.id,
            brandName: effectiveBrandName,
            model: displayCar.model,
            trim: displayCar.trim,
            modelYearStart: displayCar.modelYearStart,
            notes: displayCar.notes ?? null,
            current: currentAiValues ?? buildCarAiCurrentValues(displayCar),
          }
        : null,
    [currentAiValues, displayCar, effectiveBrandName, isNew]
  )

  const updateDraft = <K extends keyof CarType>(key: K, value: CarType[K]) => {
    setDraft((current) => (current ? { ...current, [key]: value } : current))
  }

  const updateRating = (key: keyof CarType["ratings"], value: number | null) => {
    setDraft((current) => {
      if (!current) return current
      const nextValue = value === null ? undefined : value
      return { ...current, ratings: { ...current.ratings, [key]: nextValue } }
    })
  }

  const applyAiPatch = (patch: Partial<CarAiCurrentValues>) => {
    setDraft((current) => (current ? mergeCarAiValuesIntoCar(current, patch) : current))
  }

  const getSuggestedAiValue = (key: CarAiFieldKey): CarAiCurrentValues[CarAiFieldKey] | null => {
    if (!aiResult) return null
    if (FACT_FIELD_KEY_SET.has(key as CarAiFactKey)) {
      return aiResult.facts[key as CarAiFactKey]
    }
    if (SCORE_FIELD_KEY_SET.has(key as CarAiScoreKey)) {
      return aiResult.scores[key as CarAiScoreKey]
    }
    return null
  }

  const hasVisibleSuggestion = (key: CarAiFieldKey) => {
    if (!currentAiValues) return false
    const suggestedValue = getSuggestedAiValue(key)
    return suggestedValue !== null && !valuesEqual(currentAiValues[key], suggestedValue) && !dismissedAiKeys.includes(key)
  }

  const visibleAiKeys = useMemo(() => {
    if (!currentAiValues || !aiResult) return []
    return [...CAR_AI_FACT_FIELDS, ...CAR_AI_SCORE_FIELDS]
      .map((field) => field.key)
      .filter((key) => {
        const suggestedValue = FACT_FIELD_KEY_SET.has(key as CarAiFactKey)
          ? aiResult.facts[key as CarAiFactKey]
          : SCORE_FIELD_KEY_SET.has(key as CarAiScoreKey)
            ? aiResult.scores[key as CarAiScoreKey]
            : null
        return suggestedValue !== null && !valuesEqual(currentAiValues[key], suggestedValue) && !dismissedAiKeys.includes(key)
      })
  }, [aiResult, currentAiValues, dismissedAiKeys])

  const dismissAiKey = (key: CarAiFieldKey) => {
    setDismissedAiKeys((currentKeys) => (currentKeys.includes(key) ? currentKeys : [...currentKeys, key]))
  }

  const dismissAiKeys = (keys: CarAiFieldKey[]) => {
    if (keys.length === 0) return
    setDismissedAiKeys((currentKeys) => [...new Set([...currentKeys, ...keys])])
  }

  const applyAiKeys = (keys: CarAiFieldKey[]) => {
    if (keys.length === 0) return

    const patchEntries = keys
      .map((key) => [key, getSuggestedAiValue(key)] as const)
      .filter((entry): entry is [CarAiFieldKey, CarAiCurrentValues[CarAiFieldKey]] => entry[1] !== null)

    if (patchEntries.length === 0) return
    applyAiPatch(Object.fromEntries(patchEntries) as Partial<CarAiCurrentValues>)
    dismissAiKeys(keys)
  }

  const resetReviewState = () => {
    setAiResult(null)
    setAiError(null)
    setAiRunNote("")
    setDismissedAiKeys([])
  }

  const handleRunAi = async () => {
    if (!displayCar || !canRunAi || !aiDraft) return
    if (!isEditing) setIsEditing(true)

    setAiError(null)
    setIsAiRunning(true)
    try {
      const next = await generateCarAiSuggestions({
        draft: aiDraft,
        runNote: aiRunNote.trim() || null,
      })
      setAiResult(next)
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to run Cars AI."
      setAiError(message)
    } finally {
      setIsAiRunning(false)
    }
  }

  const handleSave = async () => {
    if (!displayCar) return
    setIsSaving(true)
    setSaveError(null)
    try {
      let brandId = displayCar.brandId

      if (brandMode === "new") {
        if (!newBrandName.trim()) {
          throw new Error("Brand name is required.")
        }
        const normalizedName = newBrandName.trim()
        const existingBrand = brands.find((item) => item.name.trim().toLowerCase() === normalizedName.toLowerCase())
        if (existingBrand) {
          brandId = existingBrand.id
          updateDraft("brandId", brandId)
          setBrandMode("existing")
          setNewBrandName("")
          setNewBrandLogoUrl("")
        } else {
          const createdBrand = await createCarBrand({
            name: normalizedName,
            logoUrl: newBrandLogoUrl.trim() || null,
          })
          brandId = createdBrand.id
          updateDraft("brandId", brandId)
          setBrandMode("existing")
          setNewBrandName("")
          setNewBrandLogoUrl("")
        }
      } else if (!brandId) {
        throw new Error("Select a brand.")
      }

      if (!displayCar.model.trim()) {
        throw new Error("Model is required.")
      }

      const payload = { ...displayCar, brandId }
      if (isNew) {
        const created = await createCar(payload)
        await refresh()
        resetReviewState()
        router.replace(`/cars/${created.id}`)
        return
      }

      await updateCar(payload)
      await refresh()
      setIsEditing(false)
      setBrandMode("existing")
      setAiResult(null)
      setAiError(null)
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to save"
      setSaveError(message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleCancel = () => {
    if (isNew) {
      router.push("/cars")
      return
    }

    setDraft(car)
    setIsEditing(false)
    setBrandMode("existing")
    setNewBrandName("")
    setNewBrandLogoUrl("")
    resetReviewState()
  }

  const handleDelete = async () => {
    if (!car) return
    const confirmed = window.confirm(`Delete ${[brand?.name, car.model, car.trim].filter(Boolean).join(" ")}?`)
    if (!confirmed) return
    setIsSaving(true)
    try {
      await deleteCar(car.id)
      await refresh()
      handleBack()
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to delete"
      setSaveError(message)
    } finally {
      setIsSaving(false)
    }
  }

  if (!displayCar) {
    return (
      <AppShell backgroundClassName={ENTRY_PAGE_BACKGROUND_CLASS}>
        <div className={cn("flex items-center gap-3 px-4 py-5", SURFACE_CLASS)}>
          <button
            type="button"
            onClick={handleBack}
            className="group inline-flex h-10 w-10 items-center justify-center rounded-full border border-[hsl(var(--magenta))] bg-[#050607] text-[hsl(var(--magenta))] shadow-[0_0_10px_rgba(192,38,211,0.3)] hover:bg-[#0a0c0e]"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="text-white/70">{isLoading ? "Loading car..." : "Car not found"}</div>
        </div>
      </AppShell>
    )
  }

  const personalAverage = getPersonalAverage(displayCar.ratings)
  const personalScore = getPersonalScore(displayCar.ratings)
  const personalTone = getPersonalTone(personalAverage)
  const livabilityTone = getLivabilityTone(displayCar.livabilityGrade)
  const headerTitle = isNew ? "New car" : `${effectiveBrandName || displayBrand?.name || ""} ${displayCar.model} ${displayCar.trim}`.trim()
  const segmentLabel = formatSegmentFromCar(displayCar)
  const engineSummary = formatEngineSummary(displayCar)
  const ratingRows = [
    { key: "reliability", label: "Reliability", value: displayCar.ratings.reliability },
    { key: "looksPresence", label: "Looks + Presence", value: displayCar.ratings.looksPresence },
    { key: "performance", label: "Performance", value: displayCar.ratings.performance },
    { key: "fuelEconomy", label: "Fuel Economy", value: displayCar.ratings.fuelEconomy },
    { key: "interiorTech", label: "Interior + Tech", value: displayCar.ratings.interiorTech },
    { key: "drivingDynamics", label: "Driving Dynamics", value: displayCar.ratings.drivingDynamics },
    { key: "cityAdaptability", label: "City Adaptability", value: displayCar.ratings.cityAdaptability },
    { key: "practicality", label: "Practicality", value: displayCar.ratings.practicality },
  ] as const

  const formatAiValue = (key: CarAiFieldKey, value: CarAiCurrentValues[CarAiFieldKey]) => {
    if (value == null) return "Empty"
    switch (key) {
      case "bodyStyle":
        return formatBodyStyle(value as CarBodyStyle)
      case "sizeClass":
        return formatSizeClass(value as CarSizeClass)
      case "powertrain":
        return formatPowertrain(value as CarPowertrain)
      case "drivetrain":
        return formatDrivetrain(value as CarDrivetrain)
      case "engineDisplacement":
        return formatEngineDisplacement(value as number) || "—"
      case "engineCylinders":
        return formatEngineCylinders(value as number) || "—"
      case "horsepower":
        return formatHorsepower(value as number) || "—"
      case "torque":
        return formatTorque(value as number) || "—"
      case "mpgCity":
      case "mpgHighway":
      case "mpgCombined":
        return formatMpg(value as number)
      case "zeroToSixty":
        return `${value}s`
      case "isCurrent":
      case "refreshFlag":
      case "turbocharged":
      case "supercharged":
        return value ? "Yes" : "No"
      case "livabilityGrade":
        return String(value)
      default:
        return String(value)
    }
  }

  const renderAiSuggestion = (key: CarAiFieldKey, content?: React.ReactNode) => {
    if (!hasVisibleSuggestion(key)) return null
    const suggestedValue = getSuggestedAiValue(key)
    if (suggestedValue === null) return null

    return (
      <InlineAiSuggestion
        confidence={aiResult?.fieldConfidences[key] ?? null}
        onAccept={() => applyAiKeys([key])}
        onDismiss={() => dismissAiKey(key)}
      >
        {content ?? formatAiValue(key, suggestedValue)}
      </InlineAiSuggestion>
    )
  }

  return (
    <AppShell
      backgroundClassName={ENTRY_PAGE_BACKGROUND_CLASS}
      containerClassName="space-y-4 pb-[calc(env(safe-area-inset-bottom)+6rem)] sm:space-y-5 sm:pb-[calc(env(safe-area-inset-bottom)+1.5rem)]"
    >
      <header className={cn(SURFACE_CLASS, "px-4 py-4 sm:px-5 sm:py-5")}>
        <div className="flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={handleBack}
                className="group inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[hsl(var(--magenta))] bg-[#050607] text-[hsl(var(--magenta))] shadow-[0_0_10px_rgba(192,38,211,0.3)] transition hover:bg-[#0a0c0e]"
              >
                <ArrowLeft className="h-4 w-4 drop-shadow-[0_0_6px_hsl(var(--magenta))] transition-transform duration-200 group-hover:-translate-x-0.5" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-xl font-semibold text-white sm:text-2xl">{headerTitle || "Car"}</h1>
              </div>
            </div>
            <div className="hidden sm:flex items-center gap-2">
              {!isNew ? (
                <Button variant="ghost" size="sm" asChild className={cn("rounded-full border", CONTROL_CLASS)}>
                  <Link href={`/cars/diary/new?carId=${displayCar.id}`}>Diary</Link>
                </Button>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => compare.toggle(displayCar.id)}
                disabled={isNew}
              className={cn(
                  cn("rounded-full border text-white/58", CONTROL_CLASS),
                  isCompared ? "border-[hsl(var(--magenta))] bg-white/5 text-[hsl(var(--magenta))]" : "hover:text-foreground"
                )}
              >
                <Scale className="mr-1.5 h-4 w-4" />
                Compare
              </Button>
              {!isEditing ? (
                <Button type="button" variant="ghost" size="sm" onClick={() => setIsEditing(true)} className={cn("rounded-full border", CONTROL_CLASS)}>
                  <Pencil className="mr-1.5 h-4 w-4" />
                  Edit
                </Button>
              ) : (
                <>
                  <Button type="button" variant="ghost" size="sm" onClick={handleCancel} className={cn("rounded-full border", CONTROL_CLASS)}>
                    <X className="mr-1.5 h-4 w-4" />
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void handleSave()}
                    disabled={isSaving}
                    className="rounded-full bg-[hsl(var(--magenta))] text-black hover:bg-[hsl(var(--magenta))]/90"
                  >
                    <Save className="mr-1.5 h-4 w-4" />
                    {isSaving ? "Saving" : isNew ? "Create" : "Save"}
                  </Button>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <MetaChip>{segmentLabel}</MetaChip>
            <MetaChip>{formatPowertrain(displayCar.powertrain)}</MetaChip>
            <MetaChip>{formatDrivetrain(displayCar.drivetrain)}</MetaChip>
            {displayCar.turbocharged ? <MetaChip>Turbo</MetaChip> : null}
            {displayCar.supercharged ? <MetaChip>Supercharged</MetaChip> : null}
            <MetaChip tone={cn("text-white", livabilityTone)}>{displayCar.livabilityGrade ?? "No livability"}</MetaChip>
            <MetaChip tone={cn("text-white", personalTone)}>{personalScore ?? "No Personal"}</MetaChip>
          </div>

          <div className="flex sm:hidden flex-wrap gap-2">
            {!isNew ? (
              <Button variant="ghost" size="sm" asChild className={cn("rounded-full border", CONTROL_CLASS)}>
                <Link href={`/cars/diary/new?carId=${displayCar.id}`}>Diary</Link>
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => compare.toggle(displayCar.id)}
              disabled={isNew}
              className={cn(
                cn("rounded-full border text-white/58", CONTROL_CLASS),
                isCompared ? "border-[hsl(var(--magenta))] bg-white/5 text-[hsl(var(--magenta))]" : "hover:text-foreground"
              )}
            >
              Compare
            </Button>
          </div>
        </div>
      </header>

      {saveError ? (
        <div className="rounded-[16px] border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
          {saveError}
        </div>
      ) : null}

      <div className="space-y-4">
        <Section title="Scores" className="px-4 py-4 sm:px-5 sm:py-5">
          <div className="space-y-3 sm:space-y-4">
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <div className={cn(FIELD_CARD_BASE_CLASS, "px-4 py-3 sm:px-4 sm:py-3.5")}>
                <div className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">Personal</div>
                <div className={cn("mt-1.5 text-[2.15rem] font-semibold leading-none sm:text-[2.45rem]", personalTone)}>{personalScore ?? "—"}</div>
              </div>
              <FieldCard
                label="Livability"
                hasSuggestion={hasVisibleSuggestion("livabilityGrade")}
                className="px-4 py-3 sm:px-4 sm:py-3.5"
                footer={renderAiSuggestion("livabilityGrade")}
              >
                {isEditing ? (
                  <Select value={displayCar.livabilityGrade ?? "none"} onValueChange={(value) => updateDraft("livabilityGrade", value === "none" ? undefined : (value as LivabilityGrade))}>
                    <SelectTrigger className={INPUT_CLASS}>
                      <SelectValue placeholder="Grade" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem>
                      {LIVABILITY_OPTIONS.map((option) => (
                        <SelectItem key={option} value={option}>
                          {option}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <div className={cn("text-[2.15rem] font-semibold leading-none sm:text-[2.45rem]", livabilityTone)}>{displayCar.livabilityGrade ?? "—"}</div>
                )}
              </FieldCard>
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:gap-3 xl:grid-cols-4">
              {ratingRows.map((row) => (
                <div key={row.key} className={cn(FIELD_CARD_BASE_CLASS, MOBILE_COMPACT_CARD_CLASS, "px-3.5 py-2.5 sm:px-4 sm:py-3")}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 text-[12px] font-medium leading-snug text-white/88 sm:text-[13px]">
                      {row.label}
                    </div>
                    <div className="shrink-0 text-[11px] text-white/42">{row.value ?? "—"}</div>
                  </div>
                  <div className="mt-1 flex items-center">
                    <div className="origin-left scale-[0.88] sm:scale-[0.84] lg:scale-[0.8]">
                      <StarRating value={row.value ?? null} onChange={isEditing ? (next) => updateRating(row.key, next) : undefined} readOnly={!isEditing} size="sm" />
                    </div>
                  </div>
                  {hasVisibleSuggestion(row.key) ? (
                    <div className="mt-1.5 sm:mt-3">
                      {renderAiSuggestion(
                        row.key,
                        <div className="flex items-center gap-2">
                          <StarRating value={getSuggestedAiValue(row.key) as number | null} readOnly size="xs" tone="emerald" />
                          <span>{getSuggestedAiValue(row.key)}</span>
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </Section>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
          <Section title="Identity" className="min-w-0 max-sm:px-3 max-sm:pt-3 max-sm:overflow-hidden">
            <div className="space-y-4">
              <div className={cn("min-w-0 w-full", FIELD_CARD_BASE_CLASS, "overflow-hidden p-0 max-w-full")}>
                <div className="relative aspect-[16/9] w-full max-w-full min-h-[200px] overflow-hidden bg-black/70 sm:min-h-[280px]">
                  {displayCar.photoUrl ? (
                    <img src={displayCar.photoUrl} alt={headerTitle || "Car"} className="h-full w-full object-cover" loading="lazy" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-[10px] uppercase tracking-[0.3em] text-muted-foreground">Photo</div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4 sm:p-5">
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase tracking-[0.24em] text-white/58">
                        {effectiveBrandName || displayBrand?.name || "Car"}
                      </div>
                      <div className="truncate text-xl font-semibold text-white sm:text-2xl">
                        {[displayCar.model, displayCar.trim].filter(Boolean).join(" ") || "Untitled car"}
                      </div>
                    </div>
                    <div className="shrink-0 rounded-full border border-white/10 bg-black/60 px-3 py-1 text-[10px] uppercase tracking-[0.22em] text-white/70 backdrop-blur-sm">
                      {getYearRangeLabel(displayCar)}
                    </div>
                  </div>
                </div>
              </div>

              <div className={cn("min-w-0", FIELD_CARD_BASE_CLASS, MOBILE_COMPACT_CARD_CLASS, "max-sm:px-0 max-sm:pt-0")}>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  <CompactField label="Brand" className="md:col-span-2">
                    {isEditing ? (
                      <div className="space-y-3">
                        <Select
                          value={brandMode === "new" ? "__new__" : displayCar.brandId || "placeholder"}
                          onValueChange={(value) => {
                            if (value === "__new__") {
                              setBrandMode("new")
                              updateDraft("brandId", "")
                              return
                            }

                            setBrandMode("existing")
                            updateDraft("brandId", value)
                          }}
                        >
                          <SelectTrigger className={INPUT_CLASS}>
                            <SelectValue placeholder="Select brand" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="placeholder" disabled>
                              Select brand
                            </SelectItem>
                            {brands.map((brandOption) => (
                              <SelectItem key={brandOption.id} value={brandOption.id}>
                                {brandOption.name}
                              </SelectItem>
                            ))}
                            <SelectItem value="__new__">Add new brand</SelectItem>
                          </SelectContent>
                        </Select>
                        {brandMode === "new" ? (
                          <div className="grid gap-3 sm:grid-cols-2">
                            <Input value={newBrandName} onChange={(event) => setNewBrandName(event.target.value)} placeholder="Brand name" className={INPUT_CLASS} />
                            <Input value={newBrandLogoUrl} onChange={(event) => setNewBrandLogoUrl(event.target.value)} placeholder="Brand logo URL" className={INPUT_CLASS} />
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <div className={READONLY_VALUE_CLASS}>{effectiveBrandName || displayBrand?.name || "No brand"}</div>
                    )}
                  </CompactField>

                  <CompactField label="Model">
                    {isEditing ? (
                      <Input value={displayCar.model} onChange={(event) => updateDraft("model", event.target.value)} className={INPUT_CLASS} />
                    ) : (
                      <div className={READONLY_VALUE_CLASS}>{displayCar.model || "No model"}</div>
                    )}
                  </CompactField>

                  <CompactField label="Trim">
                    {isEditing ? (
                      <Input value={displayCar.trim} onChange={(event) => updateDraft("trim", event.target.value)} className={INPUT_CLASS} />
                    ) : (
                      <div className={READONLY_VALUE_CLASS}>{displayCar.trim || "No trim"}</div>
                    )}
                  </CompactField>

                  <CompactField label="Year start" footer={renderAiSuggestion("modelYearStart")}>
                    {isEditing ? (
                      <Input type="number" value={displayCar.modelYearStart} onChange={(event) => updateDraft("modelYearStart", Number(event.target.value))} className={INPUT_CLASS} />
                    ) : (
                      <div className={READONLY_VALUE_CLASS}>{displayCar.modelYearStart}</div>
                    )}
                  </CompactField>

                  <CompactField label="Year end" footer={renderAiSuggestion("modelYearEnd")}>
                    {isEditing ? (
                      <Input
                        type="number"
                        value={displayCar.modelYearEnd ?? ""}
                        onChange={(event) => updateDraft("modelYearEnd", event.target.value === "" ? null : Number(event.target.value))}
                        className={INPUT_CLASS}
                        disabled={displayCar.isCurrent}
                      />
                    ) : (
                      <div className={READONLY_VALUE_CLASS}>{displayCar.isCurrent ? "Current" : displayCar.modelYearEnd ?? "—"}</div>
                    )}
                  </CompactField>

                  <CompactField label="Generation" footer={renderAiSuggestion("generation")}>
                    {isEditing ? (
                      <Input value={displayCar.generation ?? ""} onChange={(event) => updateDraft("generation", event.target.value)} className={INPUT_CLASS} />
                    ) : (
                      <div className={READONLY_VALUE_CLASS}>{displayCar.generation || "No generation"}</div>
                    )}
                  </CompactField>

                  <CompactField label="Photo URL" className="md:col-span-2" footer={null}>
                    {isEditing ? (
                      <Input value={displayCar.photoUrl ?? ""} onChange={(event) => updateDraft("photoUrl", event.target.value)} className={INPUT_CLASS} />
                    ) : (
                      <div className={cn(READONLY_VALUE_CLASS, "truncate")}>{displayCar.photoUrl || "No photo URL"}</div>
                    )}
                  </CompactField>
                </div>

                {aiDraft ? (
                  <CarAiAssistant
                    className="mt-4"
                    draft={aiDraft}
                    result={aiResult}
                    visibleSuggestionCount={visibleAiKeys.length}
                    isRunning={isAiRunning}
                    error={aiError}
                    runNote={aiRunNote}
                    onRunNoteChange={setAiRunNote}
                    onRun={() => void handleRunAi()}
                    onAcceptAll={() => applyAiKeys(visibleAiKeys)}
                    onDismissAll={() => dismissAiKeys(visibleAiKeys)}
                  />
                ) : null}

                <div className={cn("mt-4", FIELD_CARD_BASE_CLASS)}>
                  <div className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">Classification</div>
                  <div className="mt-3">
                    {isEditing ? (
                      <div className="flex flex-wrap gap-2">
                        <TogglePill
                          active={displayCar.isCurrent}
                          label="Current"
                          onClick={() => {
                            const next = !displayCar.isCurrent
                            updateDraft("isCurrent", next)
                            if (next) updateDraft("modelYearEnd", null)
                          }}
                        />
                        <TogglePill active={displayCar.favoriteFlag ?? false} label="Favorite" onClick={() => updateDraft("favoriteFlag", !(displayCar.favoriteFlag ?? false))} />
                        <TogglePill active={displayCar.sportyFlag} label="Sporty" onClick={() => updateDraft("sportyFlag", !displayCar.sportyFlag)} />
                        <TogglePill active={displayCar.refreshFlag} label="Refresh" onClick={() => updateDraft("refreshFlag", !displayCar.refreshFlag)} />
                        <TogglePill
                          active={displayCar.premiumFlag}
                          label="Premium"
                          onClick={() => {
                            const next = !displayCar.premiumFlag
                            updateDraft("premiumFlag", next)
                            if (next) updateDraft("luxuryFlag", false)
                          }}
                        />
                        <TogglePill
                          active={displayCar.luxuryFlag}
                          label="Luxury"
                          onClick={() => {
                            const next = !displayCar.luxuryFlag
                            updateDraft("luxuryFlag", next)
                            if (next) updateDraft("premiumFlag", false)
                          }}
                        />
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        <MetaChip>{getYearRangeLabel(displayCar)}</MetaChip>
                        {displayCar.favoriteFlag ? <MetaChip>Favorite</MetaChip> : null}
                        {displayCar.sportyFlag ? <MetaChip>Sporty</MetaChip> : null}
                        {displayCar.refreshFlag ? <MetaChip>Refresh</MetaChip> : null}
                        {displayCar.premiumFlag ? <MetaChip>Premium</MetaChip> : null}
                        {displayCar.luxuryFlag ? <MetaChip>Luxury</MetaChip> : null}
                      </div>
                    )}
                  </div>
                {hasVisibleSuggestion("isCurrent") || hasVisibleSuggestion("refreshFlag") ? (
                  <div className="mt-3 space-y-2">
                    {renderAiSuggestion("isCurrent", (getSuggestedAiValue("isCurrent") as boolean | null) ? "Current" : "Ended")}
                    {renderAiSuggestion("refreshFlag", (getSuggestedAiValue("refreshFlag") as boolean | null) ? "Refresh" : "No refresh")}
                  </div>
                ) : null}
                </div>
              </div>
            </div>
          </Section>

          <Section title="Specs" className="min-w-0 max-sm:px-3 max-sm:py-3">
            <div className="space-y-3 sm:space-y-4">
              <div className="grid gap-2 sm:gap-4 sm:grid-cols-2">
                  <FieldCard
                    label="Body style"
                    hasSuggestion={hasVisibleSuggestion("bodyStyle")}
                    className={MOBILE_COMPACT_CARD_CLASS}
                    footer={renderAiSuggestion("bodyStyle")}
                  >
                    {isEditing ? (
                      <Select value={displayCar.bodyStyle} onValueChange={(value) => updateDraft("bodyStyle", value as CarBodyStyle)}>
                        <SelectTrigger className={INPUT_CLASS}>
                          <SelectValue placeholder="Body style" />
                        </SelectTrigger>
                        <SelectContent>
                          {BODY_STYLE_OPTIONS.map((option) => (
                            <SelectItem key={option} value={option}>
                              {formatBodyStyle(option)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <div className={READONLY_VALUE_CLASS}>{formatBodyStyle(displayCar.bodyStyle)}</div>
                    )}
                  </FieldCard>

                  <FieldCard
                    label="Size class"
                    hasSuggestion={hasVisibleSuggestion("sizeClass")}
                    className={MOBILE_COMPACT_CARD_CLASS}
                    footer={renderAiSuggestion("sizeClass")}
                  >
                    {isEditing ? (
                      <Select value={displayCar.sizeClass} onValueChange={(value) => updateDraft("sizeClass", value as CarSizeClass)}>
                        <SelectTrigger className={INPUT_CLASS}>
                          <SelectValue placeholder="Size class" />
                        </SelectTrigger>
                        <SelectContent>
                          {SIZE_CLASS_OPTIONS.map((option) => (
                            <SelectItem key={option} value={option}>
                              {formatSizeClass(option)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <div className={READONLY_VALUE_CLASS}>{formatSizeClass(displayCar.sizeClass)}</div>
                    )}
                  </FieldCard>

                  <FieldCard
                    label="Powertrain"
                    hasSuggestion={hasVisibleSuggestion("powertrain")}
                    className={MOBILE_COMPACT_CARD_CLASS}
                    footer={renderAiSuggestion("powertrain")}
                  >
                    {isEditing ? (
                      <Select value={displayCar.powertrain} onValueChange={(value) => updateDraft("powertrain", value as CarPowertrain)}>
                        <SelectTrigger className={INPUT_CLASS}>
                          <SelectValue placeholder="Powertrain" />
                        </SelectTrigger>
                        <SelectContent>
                          {POWERTRAIN_OPTIONS.map((option) => (
                            <SelectItem key={option} value={option}>
                              {formatPowertrain(option)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <div className={READONLY_VALUE_CLASS}>{formatPowertrain(displayCar.powertrain)}</div>
                    )}
                  </FieldCard>

                  <FieldCard
                    label="Drivetrain"
                    hasSuggestion={hasVisibleSuggestion("drivetrain")}
                    className={MOBILE_COMPACT_CARD_CLASS}
                    footer={renderAiSuggestion("drivetrain")}
                  >
                    {isEditing ? (
                      <Select value={displayCar.drivetrain} onValueChange={(value) => updateDraft("drivetrain", value as CarDrivetrain)}>
                        <SelectTrigger className={INPUT_CLASS}>
                          <SelectValue placeholder="Drivetrain" />
                        </SelectTrigger>
                        <SelectContent>
                          {DRIVETRAIN_OPTIONS.map((option) => (
                            <SelectItem key={option} value={option}>
                              {formatDrivetrain(option)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <div className={READONLY_VALUE_CLASS}>{formatDrivetrain(displayCar.drivetrain)}</div>
                    )}
                  </FieldCard>
                </div>

                <FieldCard
                  label="Engine"
                  action={<div className="text-xs text-white/38">{engineSummary || "—"}</div>}
                  hasSuggestion={hasVisibleSuggestion("turbocharged") || hasVisibleSuggestion("supercharged")}
                  className={MOBILE_COMPACT_CARD_CLASS}
                  footer={
                    hasVisibleSuggestion("turbocharged") || hasVisibleSuggestion("supercharged") ? (
                      <div className="space-y-2">
                        {renderAiSuggestion("turbocharged", (getSuggestedAiValue("turbocharged") as boolean | null) ? "Turbo" : "No turbo")}
                        {renderAiSuggestion("supercharged", (getSuggestedAiValue("supercharged") as boolean | null) ? "Supercharged" : "No supercharger")}
                      </div>
                    ) : null
                  }
                >
                  {isEditing ? (
                    <div className="flex flex-wrap gap-2">
                      <TogglePill active={displayCar.turbocharged ?? false} label="Turbo" onClick={() => updateDraft("turbocharged", !(displayCar.turbocharged ?? false))} />
                      <TogglePill active={displayCar.supercharged ?? false} label="Supercharged" onClick={() => updateDraft("supercharged", !(displayCar.supercharged ?? false))} />
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {displayCar.turbocharged ? <MetaChip>Turbo</MetaChip> : null}
                      {displayCar.supercharged ? <MetaChip>Supercharged</MetaChip> : null}
                      {!displayCar.turbocharged && !displayCar.supercharged ? <div className="text-sm text-white/48">Naturally aspirated</div> : null}
                    </div>
                  )}
                </FieldCard>

              <div className="grid gap-2 sm:gap-4 sm:grid-cols-2">
                {[
                  {
                    key: "engineDisplacement" as const,
                    label: "Displacement",
                    value: displayCar.engineDisplacement ?? "",
                    onChange: (value: string) => updateDraft("engineDisplacement", value === "" ? undefined : Number(value)),
                    readValue: formatEngineDisplacement(displayCar.engineDisplacement) || "—",
                    step: "0.1",
                  },
                  {
                    key: "engineCylinders" as const,
                    label: "Cylinders",
                    value: displayCar.engineCylinders ?? "",
                    onChange: (value: string) => updateDraft("engineCylinders", value === "" ? undefined : Number(value)),
                    readValue: formatEngineCylinders(displayCar.engineCylinders) || "—",
                  },
                  {
                    key: "horsepower" as const,
                    label: "Horsepower",
                    value: displayCar.horsepower ?? "",
                    onChange: (value: string) => updateDraft("horsepower", value === "" ? undefined : Number(value)),
                    readValue: formatHorsepower(displayCar.horsepower) || "—",
                  },
                  {
                    key: "torque" as const,
                    label: "Torque",
                    value: displayCar.torque ?? "",
                    onChange: (value: string) => updateDraft("torque", value === "" ? undefined : Number(value)),
                    readValue: formatTorque(displayCar.torque) || "—",
                  },
                ].map((field) => (
                  <FieldCard key={field.key} label={field.label} hasSuggestion={hasVisibleSuggestion(field.key)} className={MOBILE_COMPACT_CARD_CLASS} footer={renderAiSuggestion(field.key)}>
                    {isEditing ? (
                      <Input type="number" step={field.step} value={field.value} onChange={(event) => field.onChange(event.target.value)} className={INPUT_CLASS} />
                    ) : (
                      <div className={READONLY_VALUE_CLASS}>{field.readValue}</div>
                    )}
                  </FieldCard>
                ))}
              </div>

              <div className="grid gap-2 sm:gap-4 sm:grid-cols-2">
                {[
                  {
                    key: "zeroToSixty" as const,
                    label: "0-60",
                    value: displayCar.zeroToSixty ?? "",
                    onChange: (value: string) => updateDraft("zeroToSixty", value === "" ? undefined : Number(value)),
                    readValue: displayCar.zeroToSixty ? `${displayCar.zeroToSixty}s` : "—",
                  },
                  {
                    key: "mpgCity" as const,
                    label: "MPG city",
                    value: displayCar.mpgCity ?? "",
                    onChange: (value: string) => updateDraft("mpgCity", value === "" ? undefined : Number(value)),
                    readValue: formatMpg(displayCar.mpgCity),
                  },
                  {
                    key: "mpgHighway" as const,
                    label: "MPG highway",
                    value: displayCar.mpgHighway ?? "",
                    onChange: (value: string) => updateDraft("mpgHighway", value === "" ? undefined : Number(value)),
                    readValue: formatMpg(displayCar.mpgHighway),
                  },
                  {
                    key: "mpgCombined" as const,
                    label: "MPG combined",
                    value: displayCar.mpgCombined ?? "",
                    onChange: (value: string) => updateDraft("mpgCombined", value === "" ? undefined : Number(value)),
                    readValue: formatMpg(displayCar.mpgCombined),
                  },
                ].map((field) => (
                  <FieldCard key={field.key} label={field.label} hasSuggestion={hasVisibleSuggestion(field.key)} className={MOBILE_COMPACT_CARD_CLASS} footer={renderAiSuggestion(field.key)}>
                    {isEditing ? (
                      <Input type="number" value={field.value} onChange={(event) => field.onChange(event.target.value)} className={INPUT_CLASS} />
                    ) : (
                      <div className={READONLY_VALUE_CLASS}>{field.readValue || "—"}</div>
                    )}
                  </FieldCard>
                ))}
              </div>
            </div>
          </Section>
        </div>

          <Section title="Notes">
            {isEditing ? (
              <Textarea
                value={displayCar.notes ?? ""}
                onChange={(event) => updateDraft("notes", event.target.value)}
                placeholder="Notes"
                className={TEXTAREA_CLASS}
              />
            ) : (
              <div className="rounded-[14px] border border-white/8 bg-[#050607] px-4 py-4 text-sm text-white/74">
                {displayCar.notes?.trim() || "No notes"}
              </div>
            )}
          </Section>

          {isEditing && !isNew ? (
            <div className="flex justify-end">
              <Button type="button" variant="ghost" onClick={() => void handleDelete()} className="rounded-full border border-rose-400/18 bg-rose-500/10 text-rose-100 hover:bg-rose-500/16">
                <Trash2 className="mr-1.5 h-4 w-4" />
                Delete
              </Button>
            </div>
          ) : null}
      </div>

      {isEditing ? (
        <div className="sm:hidden">
          <StickyActionBar className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-30 px-3 py-3">
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" onClick={handleCancel} className={cn("flex-1 rounded-full border", CONTROL_CLASS)}>
                Cancel
              </Button>
              <Button type="button" onClick={() => void handleSave()} disabled={isSaving} className="flex-1 rounded-full bg-[hsl(var(--magenta))] text-black hover:bg-[hsl(var(--magenta))]/90">
                {isSaving ? "Saving" : isNew ? "Create" : "Save"}
              </Button>
            </div>
          </StickyActionBar>
        </div>
      ) : !isNew ? (
        <div className="sm:hidden">
          <StickyActionBar className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-30 px-3 py-3">
            <Button type="button" variant="ghost" onClick={() => setIsEditing(true)} className={cn("w-full rounded-full border", CONTROL_CLASS)}>
              <Pencil className="mr-1.5 h-4 w-4" />
              Edit
            </Button>
          </StickyActionBar>
        </div>
      ) : null}
    </AppShell>
  )
}
