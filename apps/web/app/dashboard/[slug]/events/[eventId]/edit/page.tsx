import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { redirect, notFound } from "next/navigation"
import { resolveMyVenue } from "@/lib/api/venue-access"
import { xvmPageReader } from "@/lib/api/xvm-page-read"
import { getEvent } from "@/lib/api/xvm-api"
import { EditEventForm } from "@/components/edit-event-form"

export default async function EditEventPage({ params }: { params: Promise<{ slug: string; eventId: string }> }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect("/auth/signin")

  const { slug, eventId } = await params

  const venue = await resolveMyVenue(session.user.id, slug)
  if (!venue) notFound()
  if (!/^\d+$/.test(eventId)) notFound()

  const readXvm = await xvmPageReader(session.user.id, venue.id)
  const archived = await readXvm("event-edit archived", false, async (token, xvmApiVenueId) => {
    const row = await getEvent(token, xvmApiVenueId, Number(eventId))
    return row.archived_at != null
  })
  if (archived) redirect(`/dashboard/${slug}/events/${eventId}`)

  return <EditEventForm slug={slug} venueId={venue.id} eventId={eventId} />
}
