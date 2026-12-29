export type WorkoutDayId =
  | "upper_a"
  | "lower_a"
  | "upper_b"
  | "lower_b"
  | "active_recovery"
  | "rest"

export type LiftType =
  | "barbell"
  | "dumbbell"
  | "machine"
  | "plate_loaded_machine"
  | "bodyweight"
  | "duration"
  | "reps"
  | "check"

export interface LiftDefinition {
  id: string
  name: string
  type: LiftType
  prescription?: string
  notes?: string
  optional?: boolean
  baseLoadLbs?: number
  variantLabel?: string
  variantOptions?: { value: string; label: string; inputType?: "duration" | "distance" }[]
}

export interface ProgramDay {
  id: WorkoutDayId
  name: string
  goal: string
  feel: string
  time: string
  lifts: LiftDefinition[]
}

export interface PlateConfig {
  [plateWeight: string]: number
}

export interface LiftLog {
  id: string
  variant?: string
  loadLbs?: number
  dumbbellLbs?: {
    left?: number
    right?: number
  }
  plates?: PlateConfig
  durationMinutes?: number
  distanceMiles?: number
  recoveryIntensity?: "low" | "medium" | "high" | null
  recoveryLaps?: number | null
  recoveryQuality?: "good" | "mid" | "bad" | null
  reps?: number
  checked?: boolean
  confirmedAt?: string
}

export const PLATE_OPTIONS = [45, 35, 25, 10, 5, 2.5]
export const DEFAULT_BAR_WEIGHT = 45

export const PROGRAM_DAYS: ProgramDay[] = [
  {
    id: "upper_a",
    name: "Upper Body Workout A",
    goal: "Strength + tension",
    feel: "Focused, heavy, not pumped",
    time: "~65–75 min",
    lifts: [
      { id: "incline_barbell_bench", name: "Incline barbell bench", type: "barbell", prescription: "4×4–6 (3–4 min rest)" },
      {
        id: "chest_supported_row",
        name: "Row",
        type: "machine",
        prescription: "3×5–6 (2–3 min rest)",
        variantLabel: "Row type",
        variantOptions: [
          { value: "chest_supported", label: "Chest-supported row" },
          { value: "seated_cable", label: "Seated cable row" },
          { value: "one_arm_db", label: "One-arm DB row" },
          { value: "t_bar", label: "T-bar row" },
          { value: "machine_row", label: "Machine row" },
        ],
      },
      { id: "pullups", name: "Pullups", type: "reps", notes: "Log your first set max reps." },
      { id: "db_lateral_raises", name: "DB lateral raises", type: "dumbbell", prescription: "3×12–15" },
      { id: "triceps_pushdowns", name: "Optional triceps (pushdowns)", type: "check", prescription: "2×10–12", optional: true },
    ],
  },
  {
    id: "lower_a",
    name: "Lower Body Workout A",
    goal: "Quads + glutes",
    feel: "Legs heavy, CNS fine",
    time: "~60 min",
    lifts: [
      { id: "back_squat", name: "Back squat", type: "barbell", prescription: "4×4–6" },
      { id: "bulgarian_split_squat", name: "Bulgarian split squat", type: "dumbbell", prescription: "3×8/side" },
      { id: "leg_press", name: "Leg press", type: "machine", prescription: "2×10–12" },
      { id: "calf_raises", name: "Calf raises", type: "machine", optional: true },
    ],
  },
  {
    id: "active_recovery",
    name: "Active Recovery",
    goal: "Recover + move",
    feel: "Easy, restorative",
    time: "20–45 min",
    lifts: [
      {
        id: "active_recovery",
        name: "Recovery session",
        type: "duration",
        notes: "Pick one recovery activity and log the distance or minutes.",
        variantLabel: "Activity",
        variantOptions: [
          { value: "walking", label: "Walking", inputType: "distance" },
          { value: "running", label: "Running", inputType: "duration" },
          { value: "swimming", label: "Swimming", inputType: "duration" },
          { value: "hiking", label: "Hiking", inputType: "duration" },
        ],
      },
    ],
  },
  {
    id: "upper_b",
    name: "Upper Body Workout B",
    goal: "Chest size",
    feel: "Pumpy, controlled",
    time: "~70 min",
    lifts: [
      { id: "incline_db_press", name: "Incline DB press", type: "dumbbell", prescription: "3×8–12" },
      { id: "barbell_bench_press", name: "Barbell bench press", type: "barbell", prescription: "3×10–12" },
      {
        id: "seated_cable_row",
        name: "Row",
        type: "machine",
        prescription: "3×10–12",
        variantLabel: "Row type",
        variantOptions: [
          { value: "seated_cable", label: "Seated cable row" },
          { value: "chest_supported", label: "Chest-supported row" },
          { value: "one_arm_db", label: "One-arm DB row" },
          { value: "t_bar", label: "T-bar row" },
          { value: "machine_row", label: "Machine row" },
        ],
      },
      { id: "lat_pulldown", name: "Lat pulldown", type: "machine", prescription: "3×10–12" },
      { id: "lateral_raises", name: "Lateral raises", type: "dumbbell", prescription: "4×15–20" },
      { id: "curls", name: "Curls", type: "dumbbell", prescription: "2–3×10–12" },
    ],
  },
  {
    id: "lower_b",
    name: "Lower Body Workout B",
    goal: "Glutes + hamstrings",
    feel: "Posterior chain pump, not spinal fatigue",
    time: "~55–65 min",
    lifts: [
      { id: "rdl", name: "RDL", type: "barbell", prescription: "3×6–8" },
      {
        id: "hack_or_light_squat",
        name: "Hack squat or lighter back squat",
        type: "plate_loaded_machine",
        prescription: "3×8",
        baseLoadLbs: 80,
      },
      { id: "leg_press", name: "Leg press", type: "machine", prescription: "2–3×12" },
      { id: "calves_optional", name: "Optional calves", type: "machine", optional: true },
    ],
  },
  {
    id: "rest",
    name: "Full Rest",
    goal: "Recover",
    feel: "Rested",
    time: "All day",
    lifts: [],
  },
]
