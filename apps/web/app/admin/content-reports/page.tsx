"use client"

import { useCallback, useEffect, useState } from "react"
import { useSession } from "next-auth/react"
import { useRouter } from "next/navigation"
import { format } from "date-fns"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { PageLoading } from "@/components/ui/loading-spinner"
import type { ContentReportRow } from "@/lib/api/xvm-api"

const KIND_LABELS: Record<ContentReportRow["image_kind"], string> = {
  banner: "Banner",
  logo: "Logo",
  gallery: "Gallery image",
}

type Decision = "approve" | "decline"

export default function AdminContentReportsPage() {
  const { data: session, status } = useSession()
  const router = useRouter()
  const [reports, setReports] = useState<ContentReportRow[]>([])
  const [loading, setLoading] = useState(true)
  const [deciding, setDeciding] = useState<number | null>(null)
  const [shown, setShown] = useState<Set<number>>(new Set())

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/content-reports")
      if (!response.ok) {
        if (response.status === 403) {
          toast.error("You don't have admin access")
          router.push("/dashboard")
          return
        }
        throw new Error("Failed to fetch reports")
      }
      setReports(await response.json())
    } catch (error) {
      console.error("Error fetching content reports:", error)
      toast.error("Could not load the reports")
    } finally {
      setLoading(false)
    }
  }, [router])

  useEffect(() => {
    if (status === "unauthenticated") router.push("/auth/signin")
  }, [status, router])

  useEffect(() => {
    // Genuine data fetch (sets reports/loading state), not derivable from props/state during render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (session) load()
  }, [session, load])

  const decide = async (report: ContentReportRow, decision: Decision) => {
    setDeciding(report.id)
    try {
      const response = await fetch(`/api/admin/content-reports/${report.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      })
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        throw new Error(body?.error ?? "Could not save the decision")
      }
      const decided = (await response.json()) as ContentReportRow
      if (decided.status === "gone") toast.success("The image had been replaced, so the report is closed")
      else toast.success(decision === "approve" ? "Image kept and shown again" : "Image removed")
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the decision")
      load()
    } finally {
      setDeciding(null)
    }
  }

  if (status === "loading" || loading) return <PageLoading text="Loading reports..." />

  return (
    <div className="page-inner max-w-3xl mx-auto">
      <h1 className="page-h1">Image reports</h1>
      <p className="text-muted-foreground mt-1 mb-8 text-sm">
        Reported images stay hidden until you decide. Keep shows the image again. Remove deletes it.
      </p>

      {reports.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">No open reports.</CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {reports.map((report) => (
            <Card key={report.id} id={`report-${report.id}`}>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <CardTitle className="text-base">{report.venue_name}</CardTitle>
                  <Badge variant="secondary">{KIND_LABELS[report.image_kind]}</Badge>
                </div>
                <CardDescription>Reported {format(new Date(report.created_at), "d MMM yyyy, HH:mm")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {report.image_url ? (
                  <div className="space-y-2">
                    <img
                      src={report.image_url}
                      alt={`${KIND_LABELS[report.image_kind]} reported on ${report.venue_name}`}
                      className={`max-h-72 w-full rounded-lg object-contain bg-muted ${shown.has(report.id) ? "" : "blur-2xl"}`}
                    />
                    {!shown.has(report.id) && (
                      <Button variant="secondary" size="sm" onClick={() => setShown((current) => new Set(current).add(report.id))}>
                        Show image
                      </Button>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">The image is no longer there.</p>
                )}
                <p className="text-sm whitespace-pre-wrap">{report.reason}</p>
                <div className="flex gap-2">
                  <Button variant="outline" disabled={deciding === report.id} onClick={() => decide(report, "approve")}>
                    Keep image
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="destructive" disabled={deciding === report.id}>
                        Remove image
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Remove this image?</AlertDialogTitle>
                        <AlertDialogDescription>
                          This deletes the {KIND_LABELS[report.image_kind].toLowerCase()} from {report.venue_name} and
                          its stored file. It cannot be undone.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => decide(report, "decline")}>Remove</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
