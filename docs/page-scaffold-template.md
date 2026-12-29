# Page Scaffold Template

```tsx
"use client"

import { AppShell } from "@/components/ui/app-shell"
import { PageHeader } from "@/components/ui/page-header"
import { SectionCard } from "@/components/ui/section-card"

export default function ExamplePage() {
  return (
    <AppShell>
      <PageHeader title="Page Title" backHref="/" />

      <SectionCard
        title="Section Title"
        description="Short section description."
      >
        <div>Feature content</div>
      </SectionCard>
    </AppShell>
  )
}
```

## Notes

- Keep route-level fetch/orchestration in the page.
- Keep domain behavior in `features/*`.
- Keep shared visual patterns in `components/ui/*`.
