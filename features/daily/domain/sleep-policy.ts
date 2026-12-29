export type SleepDurationSource = "manual" | "oura" | null | undefined

type OuraSleepApplyInput = {
  updateSleep: boolean
  sleepMinutes: number | null
  hasSleepData: boolean
  existingSleepDurationSource?: SleepDurationSource
}

export const shouldApplyOuraSleep = ({
  updateSleep,
  sleepMinutes,
  hasSleepData,
  existingSleepDurationSource,
}: OuraSleepApplyInput) =>
  updateSleep &&
  sleepMinutes !== null &&
  hasSleepData &&
  existingSleepDurationSource !== "manual"
