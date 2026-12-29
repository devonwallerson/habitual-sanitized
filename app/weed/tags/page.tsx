"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { ChevronLeft, Pencil, Save, Tag, Trash2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  createWeedContextTag,
  createWeedTerpene,
  deleteWeedContextTag,
  deleteWeedTerpene,
  updateWeedContextTag,
  updateWeedTerpene,
} from "@/app/actions/weed"
import { useWeedData } from "@/lib/use-weed-data"
import { APP_BRAND } from "@/lib/brand"

type EditState = {
  id: string | null
  value: string
}

export default function WeedTagsPage() {
  const { terpenes, tags, itemTerpenes, itemTags, refresh } = useWeedData()
  const [terpeneQuery, setTerpeneQuery] = useState("")
  const [tagQuery, setTagQuery] = useState("")
  const [newTerpeneName, setNewTerpeneName] = useState("")
  const [newTagName, setNewTagName] = useState("")
  const [terpeneEdit, setTerpeneEdit] = useState<EditState>({ id: null, value: "" })
  const [tagEdit, setTagEdit] = useState<EditState>({ id: null, value: "" })
  const [status, setStatus] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const terpeneCounts = useMemo(() => {
    const map = new Map<string, number>()
    itemTerpenes.forEach((join) => {
      map.set(join.terpeneId, (map.get(join.terpeneId) ?? 0) + 1)
    })
    return map
  }, [itemTerpenes])

  const tagCounts = useMemo(() => {
    const map = new Map<string, number>()
    itemTags.forEach((join) => {
      map.set(join.tagId, (map.get(join.tagId) ?? 0) + 1)
    })
    return map
  }, [itemTags])

  const filteredTerpenes = useMemo(() => {
    const needle = terpeneQuery.trim().toLowerCase()
    return terpenes.filter((terpene) => terpene.name.toLowerCase().includes(needle))
  }, [terpenes, terpeneQuery])

  const filteredTags = useMemo(() => {
    const needle = tagQuery.trim().toLowerCase()
    return tags.filter((tag) => tag.name.toLowerCase().includes(needle))
  }, [tags, tagQuery])

  const handleAddTerpene = async () => {
    const name = newTerpeneName.trim()
    if (!name) return
    setIsSaving(true)
    setStatus(null)
    try {
      await createWeedTerpene({ name })
      await refresh()
      setNewTerpeneName("")
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to add terpene."
      setStatus(message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleAddTag = async () => {
    const name = newTagName.trim()
    if (!name) return
    setIsSaving(true)
    setStatus(null)
    try {
      await createWeedContextTag({ name })
      await refresh()
      setNewTagName("")
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to add tag."
      setStatus(message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleDeleteTerpene = async (id: string) => {
    const usage = terpeneCounts.get(id) ?? 0
    const confirmDelete = window.confirm(`Delete this terpene? It will be removed from ${usage} entries.`)
    if (!confirmDelete) return
    setIsSaving(true)
    setStatus(null)
    try {
      await deleteWeedTerpene(id)
      await refresh()
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to delete terpene."
      setStatus(message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleDeleteTag = async (id: string) => {
    const usage = tagCounts.get(id) ?? 0
    const confirmDelete = window.confirm(`Delete this tag? It will be removed from ${usage} entries.`)
    if (!confirmDelete) return
    setIsSaving(true)
    setStatus(null)
    try {
      await deleteWeedContextTag(id)
      await refresh()
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to delete tag."
      setStatus(message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleSaveTerpene = async () => {
    if (!terpeneEdit.id) return
    const name = terpeneEdit.value.trim()
    if (!name) return
    setIsSaving(true)
    setStatus(null)
    try {
      await updateWeedTerpene(terpeneEdit.id, name)
      await refresh()
      setTerpeneEdit({ id: null, value: "" })
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to update terpene."
      setStatus(message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleSaveTag = async () => {
    if (!tagEdit.id) return
    const name = tagEdit.value.trim()
    if (!name) return
    setIsSaving(true)
    setStatus(null)
    try {
      await updateWeedContextTag(tagEdit.id, name)
      await refresh()
      setTagEdit({ id: null, value: "" })
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to update tag."
      setStatus(message)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <main className="min-h-[100svh] overscroll-none bg-[#050505]">
      <div className="container mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-[calc(env(safe-area-inset-bottom)+2.5rem)] space-y-6">
        <div className="flex items-center justify-between gap-3">
          <Button
            variant="ghost"
            size="icon"
            asChild
            className="group h-10 w-10 rounded-full border border-[hsl(var(--magenta))] bg-black/80 text-[hsl(var(--magenta))] shadow-[0_0_10px_rgba(192,38,211,0.3)] hover:bg-black/90"
          >
            <Link href="/weed">
              <ChevronLeft className="h-5 w-5 drop-shadow-[0_0_6px_hsl(var(--magenta))] transition-transform duration-200 group-hover:-translate-x-0.5" />
            </Link>
          </Button>
          <div>
            <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">{APP_BRAND.name}</div>
            <h1 className="text-xl sm:text-2xl font-semibold">Weed Tags</h1>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Tag className="h-4 w-4 text-[hsl(var(--magenta))]" />
            Manage
          </div>
        </div>

        {status && (
          <div className="rounded-xl border border-white/10 bg-black/70 px-4 py-3 text-sm text-muted-foreground">
            {status}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="border border-white/10 bg-black/60">
            <CardContent className="p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Library</div>
                  <div className="text-lg font-semibold">Terpenes</div>
                </div>
                <div className="text-xs text-muted-foreground">{filteredTerpenes.length} total</div>
              </div>
              <div className="space-y-2">
                <Label>Search terpenes</Label>
                <Input
                  value={terpeneQuery}
                  onChange={(event) => setTerpeneQuery(event.target.value)}
                  placeholder="Type to filter"
                  className="h-9 bg-black/80 border-white/10"
                />
              </div>
              <div className="space-y-2">
                {filteredTerpenes.length === 0 ? (
                  <div className="text-xs text-muted-foreground">No terpenes match your search.</div>
                ) : (
                  filteredTerpenes.map((terpene) => {
                    const usage = terpeneCounts.get(terpene.id) ?? 0
                    const isEditing = terpeneEdit.id === terpene.id
                    return (
                      <div key={terpene.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/70 px-3 py-2">
                        <div className="flex min-w-[180px] flex-1 items-center gap-3">
                          {isEditing ? (
                            <Input
                              value={terpeneEdit.value}
                              onChange={(event) => setTerpeneEdit({ id: terpene.id, value: event.target.value })}
                              className="h-8 bg-black/80 border-white/10"
                            />
                          ) : (
                            <span className="text-sm text-foreground">{terpene.name}</span>
                          )}
                          <span className="text-xs text-muted-foreground">Used in {usage}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {isEditing ? (
                            <>
                              <Button variant="ghost" size="sm" className="border border-white/10 bg-black/70" onClick={handleSaveTerpene}>
                                <Save className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="border border-white/10 bg-black/70"
                                onClick={() => setTerpeneEdit({ id: null, value: "" })}
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            </>
                          ) : (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="border border-white/10 bg-black/70"
                                onClick={() => setTerpeneEdit({ id: terpene.id, value: terpene.name })}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="border border-white/10 bg-black/70 text-red-200"
                                onClick={() => handleDeleteTerpene(terpene.id)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
              <div className="rounded-xl border border-white/10 bg-black/70 p-3 space-y-2">
                <Label>Add terpene</Label>
                <div className="flex items-center gap-2">
                  <Input
                    value={newTerpeneName}
                    onChange={(event) => setNewTerpeneName(event.target.value)}
                    placeholder="New terpene"
                    className="h-9 bg-black/80 border-white/10"
                  />
                  <Button variant="ghost" size="sm" className="border border-white/10 bg-black/70" onClick={handleAddTerpene} disabled={isSaving}>
                    Add
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border border-white/10 bg-black/60">
            <CardContent className="p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Library</div>
                  <div className="text-lg font-semibold">Context tags</div>
                </div>
                <div className="text-xs text-muted-foreground">{filteredTags.length} total</div>
              </div>
              <div className="space-y-2">
                <Label>Search tags</Label>
                <Input
                  value={tagQuery}
                  onChange={(event) => setTagQuery(event.target.value)}
                  placeholder="Type to filter"
                  className="h-9 bg-black/80 border-white/10"
                />
              </div>
              <div className="space-y-2">
                {filteredTags.length === 0 ? (
                  <div className="text-xs text-muted-foreground">No tags match your search.</div>
                ) : (
                  filteredTags.map((tag) => {
                    const usage = tagCounts.get(tag.id) ?? 0
                    const isEditing = tagEdit.id === tag.id
                    return (
                      <div key={tag.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/70 px-3 py-2">
                        <div className="flex min-w-[180px] flex-1 items-center gap-3">
                          {isEditing ? (
                            <Input
                              value={tagEdit.value}
                              onChange={(event) => setTagEdit({ id: tag.id, value: event.target.value })}
                              className="h-8 bg-black/80 border-white/10"
                            />
                          ) : (
                            <span className="text-sm text-foreground">{tag.name}</span>
                          )}
                          <span className="text-xs text-muted-foreground">Used in {usage}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {isEditing ? (
                            <>
                              <Button variant="ghost" size="sm" className="border border-white/10 bg-black/70" onClick={handleSaveTag}>
                                <Save className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="border border-white/10 bg-black/70"
                                onClick={() => setTagEdit({ id: null, value: "" })}
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            </>
                          ) : (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="border border-white/10 bg-black/70"
                                onClick={() => setTagEdit({ id: tag.id, value: tag.name })}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="border border-white/10 bg-black/70 text-red-200"
                                onClick={() => handleDeleteTag(tag.id)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
              <div className="rounded-xl border border-white/10 bg-black/70 p-3 space-y-2">
                <Label>Add tag</Label>
                <div className="flex items-center gap-2">
                  <Input
                    value={newTagName}
                    onChange={(event) => setNewTagName(event.target.value)}
                    placeholder="New tag"
                    className="h-9 bg-black/80 border-white/10"
                  />
                  <Button variant="ghost" size="sm" className="border border-white/10 bg-black/70" onClick={handleAddTag} disabled={isSaving}>
                    Add
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  )
}
