"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SearchableSelect } from "@/components/searchable-select"
import { Alert, AlertDescription } from "@/components/ui/alert"
import type { Transaction } from "@/components/transactions-list"
import { format } from "date-fns"
import { toast } from "sonner"
import { pickSaleEvents, type SaleEventOption } from "@/lib/sale-events"
import { stockLabel } from "@/lib/stock-label"

interface Service {
  id: number
  name: string
  price: number
  stockCount: number | null
}

interface SalesLogDialogProps {
  venueId: string
  services: Service[]
  canPickEvent: boolean
  onLogged: (transaction: Transaction, type: string) => void
  onServed: (serviceId: number | null) => void
}

const eventLabel = (event: SaleEventOption) => `${event.title}, ${format(new Date(event.startTime), "d MMM")}`

export function SalesLogDialog({ venueId, services, canPickEvent, onLogged, onServed }: SalesLogDialogProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [formData, setFormData] = useState({
    serviceId: "",
    categoryId: "",
    type: "SALE" as "SALE" | "TIP" | "COVER_CHARGE" | "OTHER",
    amount: "",
    customerName: "",
    notes: "",
  })
  const [formError, setFormError] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [liveEvent, setLiveEvent] = useState<SaleEventOption | null>(null)
  const [recentEvents, setRecentEvents] = useState<SaleEventOption[]>([])
  const [eventsLoaded, setEventsLoaded] = useState(false)
  const [eventChoice, setEventChoice] = useState("auto")
  const [categories, setCategories] = useState<{ id: number; name: string }[]>([])

  const handleServiceSelect = (serviceId: string) => {
    if (serviceId === "manual") {
      setFormData({ ...formData, serviceId: "", amount: "" })
    } else {
      const service = services.find((s) => String(s.id) === serviceId)
      if (service) {
        setFormData({
          ...formData,
          serviceId,
          amount: service.price.toString(),
        })
      }
    }
  }

  const handleLogSale = async () => {
    if (!formData.amount || parseFloat(formData.amount) <= 0) {
      setFormError("Please enter a valid amount")
      return
    }

    setIsSubmitting(true)
    setFormError("")

    try {
      const response = await fetch(`/api/venues/${venueId}/transactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceId: formData.serviceId || undefined,
          categoryId: formData.categoryId || undefined,
          type: formData.type,
          amount: parseFloat(formData.amount),
          customerName: formData.customerName || undefined,
          notes: formData.notes || undefined,
          eventId: canPickEvent && eventChoice !== "auto" ? eventChoice : undefined,
        }),
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || "Failed to log sale")
      }

      const created:
        | {
            served: true
            serviceId: number | null
            service: { id: number; name: string | null } | null
          }
        | {
            served: false
            id: number
            amount: number
            customerName: string | null
            serviceId: number | null
            service: { id: number; name: string | null } | null
            notes: string | null
            createdAt: string
          } = await response.json()

      if (created.served) {
        onServed(created.serviceId)
        toast.success(`${created.service?.name ?? "The item"} was served under a buyout, not sold`)
        setIsOpen(false)
        setFormData({ serviceId: "", categoryId: "", type: "SALE", amount: "", customerName: "", notes: "" })
        return
      }

      onLogged({
        id: created.id,
        amount: created.amount,
        serviceId: created.serviceId,
        serviceName: created.service?.name ?? null,
        customerName: created.customerName,
        categoryName: categories.find((c) => String(c.id) === formData.categoryId)?.name ?? null,
        notes: created.notes,
        createdAt: created.createdAt,
      }, formData.type)

      setIsOpen(false)
      setFormData({ serviceId: "", categoryId: "", type: "SALE", amount: "", customerName: "", notes: "" })
    } catch (error: unknown) {
      setFormError(error instanceof Error ? error.message : "Failed to log sale")
    } finally {
      setIsSubmitting(false)
    }
  }

  const loadCategories = async () => {
    try {
      const response = await fetch(`/api/venues/${venueId}/finance-categories`)
      if (!response.ok) return
      const rows: { id: number; name: string; applies_to: string | null }[] = await response.json()
      setCategories(rows.filter((c) => c.applies_to === null || c.applies_to === "revenue"))
    } catch {
      setCategories([])
    }
  }

  const loadEvents = async () => {
    setEventsLoaded(false)
    setLiveEvent(null)
    setRecentEvents([])
    try {
      const now = Date.now()
      const from = new Date(now - 14 * 24 * 60 * 60 * 1000).toISOString()
      const to = new Date(now + 24 * 60 * 60 * 1000).toISOString()
      const response = await fetch(`/api/venues/${venueId}/events?startDate=${from}&endDate=${to}`)
      if (!response.ok) return
      const picked = pickSaleEvents(await response.json())
      setLiveEvent(picked.live)
      setRecentEvents(picked.recent)
    } catch {
      setLiveEvent(null)
    } finally {
      setEventsLoaded(true)
    }
  }

  const openDialog = () => {
    setFormData({ serviceId: "", categoryId: "", type: "SALE", amount: "", customerName: "", notes: "" })
    setFormError("")
    setEventChoice("auto")
    setIsOpen(true)
    void loadEvents()
    void loadCategories()
  }

  return (
    <>
      <Button onClick={openDialog} size="sm" className="sm:size-default self-start">
        <span className="hidden sm:inline">Log Sale</span>
        <span className="sm:hidden">Log</span>
      </Button>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Log Sale</DialogTitle>
            <DialogDescription>Record a new transaction</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {formError && (
              <Alert className="bg-destructive/10 border-destructive/20">
                <AlertDescription className="text-destructive">{formError}</AlertDescription>
              </Alert>
            )}
            {canPickEvent ? (
              <div className="space-y-2">
                <Label htmlFor="event">Event</Label>
                <SearchableSelect
                  id="event"
                  value={eventChoice}
                  onChange={setEventChoice}
                  disabled={isSubmitting || !eventsLoaded}
                  options={[
                    { value: "auto", label: liveEvent ? `${liveEvent.title} (running now)` : "No event running" },
                    ...recentEvents.map((event) => ({ value: event.id, label: eventLabel(event) })),
                  ]}
                />
              </div>
            ) : (
              eventsLoaded && (
                <p className="text-sm text-muted-foreground">
                  {liveEvent ? (
                    <>
                      Logging to <span className="font-medium text-foreground">{liveEvent.title}</span>
                    </>
                  ) : (
                    "No event is running, so this sale will not be tied to an event."
                  )}
                </p>
              )
            )}
            <div className="space-y-2">
              <Label htmlFor="service">Service (Optional)</Label>
              <SearchableSelect
                id="service"
                value={formData.serviceId || "manual"}
                onChange={handleServiceSelect}
                disabled={isSubmitting}
                options={[
                  { value: "manual", label: "Manual Entry" },
                  ...services.map((service) => ({
                    value: String(service.id),
                    label: `${service.name} - ${service.price} gil${
                      stockLabel(service.stockCount) ? ` (${stockLabel(service.stockCount)})` : ""
                    }`,
                    searchText: service.name,
                  })),
                ]}
              />
            </div>
            {categories.length > 0 && (
              <div className="space-y-2">
                <Label htmlFor="category">Category (Optional)</Label>
                <SearchableSelect
                  id="category"
                  value={formData.categoryId || "none"}
                  onChange={(value) => setFormData({ ...formData, categoryId: value === "none" ? "" : value })}
                  disabled={isSubmitting}
                  options={[
                    { value: "none", label: "No category" },
                    ...categories.map((c) => ({ value: String(c.id), label: c.name })),
                  ]}
                />
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="amount">Amount (gil) *</Label>
                <Input
                  id="amount"
                  type="number"
                  min="0"
                  step="1"
                  placeholder="1000"
                  value={formData.amount}
                  onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                  disabled={isSubmitting}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tx-type">Type</Label>
                <Select
                  value={formData.type}
                  onValueChange={(v) => setFormData({ ...formData, type: v as typeof formData.type })}
                  disabled={isSubmitting}
                >
                  <SelectTrigger id="tx-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="SALE">Sale</SelectItem>
                    <SelectItem value="TIP">Tip</SelectItem>
                    <SelectItem value="COVER_CHARGE">Cover charge</SelectItem>
                    <SelectItem value="OTHER">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="customer">Customer Name (Optional)</Label>
              <Input
                id="customer"
                placeholder="Customer name"
                value={formData.customerName}
                onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
                disabled={isSubmitting}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="notes">Notes (Optional)</Label>
              <Textarea
                id="notes"
                placeholder="Additional notes"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                disabled={isSubmitting}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsOpen(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button onClick={handleLogSale} disabled={isSubmitting}>
              {isSubmitting ? "Logging..." : "Log Sale"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
