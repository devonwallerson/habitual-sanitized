import { AppShell } from "@/components/ui/app-shell"
import { PageHeader } from "@/components/ui/page-header"
import { RoutineEditor } from "@/components/fitness/routine-editor"

type SearchParams = {
  routine?: string | string[]
}

export default function WorkoutRoutineEditorPage({ searchParams }: { searchParams?: SearchParams }) {
  const routineParam = searchParams?.routine
  const initialRoutineId = typeof routineParam === "string" ? routineParam : undefined

  return (
    <AppShell>
      <PageHeader title="Routine Builder" backHref="/workouts" />
      <RoutineEditor initialRoutineId={initialRoutineId} />
    </AppShell>
  )
}
