import { cache } from "react"
import { TEAM_CACHE_TAG } from "@/lib/team-groups"

const XVM_API_BASE_URL = process.env.XVM_API_BASE_URL
const XVM_API_DASHBOARD_SERVICE_TOKEN = process.env.XVM_API_DASHBOARD_SERVICE_TOKEN

// ── Types ──────────────────────────────────────────────────────

export interface Credential {
  id: number
  kind: string
  client: string
  name: string
  preview: string
  venue_id: string | null
  issued_at: string
  last_used_at: string | null
  expires_at: string | null
  revoked_at: string | null
}

export interface CredentialIssued {
  secret: string
  credential: Credential
}

export interface MePerson {
  id: number
  display_name: string
}

export interface MeMembership {
  venue_id: string
  tier: string
}

export interface Me {
  kind: string
  client: string
  name: string
  venue_narrow: string | null
  scopes: string[]
  person: MePerson | null
  memberships: MeMembership[]
}

type ReservationSource = string

export interface RoomImage {
  id: number
  image_url: string
  sort_order: number
}

export interface Reservation {
  id: number
  room_id: number
  reserved_person_id: number | null
  reserved_character_name: string | null
  reserved_world: string | null
  start_at: string
  end_at: string | null
  source: ReservationSource
  created_by_person_id: number | null
  created_at: string
  cancelled_at: string | null
  is_current: boolean
}

export interface Room {
  id: number
  venue_id: string
  owner_membership_id: number | null
  name: string | null
  notes: string | null
  room_number: number | null
  locked: boolean
  disabled: boolean
  updated_by_person_id: number | null
  created_at: string
  updated_at: string
  images: RoomImage[]
  current_reservation: Reservation | null
  status: string
}

export interface RoomCreate {
  name?: string | null
  notes?: string | null
  owner_membership_id?: number | null
  room_number?: number | null
  locked?: boolean
  disabled?: boolean
}

export interface RoomUpdate {
  name?: string | null
  notes?: string | null
  owner_membership_id?: number | null
  room_number?: number | null
  locked?: boolean | null
  disabled?: boolean | null
}

export interface ReservationCreate {
  reserved_person_id?: number | null
  reserved_character_name?: string | null
  reserved_world?: string | null
  start_at: string
  end_at?: string | null
  source: ReservationSource
}

export interface RuleRow {
  interval: string
  weekday: number | null
  day_of_month: number | null
  week_of_month: number | null
  start_minute_of_day: number
  duration_minutes: number
  timezone: string
  anchor_date: string
  ends_on: string | null
  ends_after_count: number | null
  enabled: boolean
}

export interface HoursRow {
  id: number
  label: string | null
  source: string
  rule: RuleRow
}

export interface HoursCreate {
  label?: string | null
  interval: string
  weekday?: number | null
  day_of_month?: number | null
  week_of_month?: number | null
  start_minute_of_day: number
  duration_minutes: number
  timezone?: string | null
  anchor_date: string
  ends_on?: string | null
  ends_after_count?: number | null
}

export interface HoursUpdate {
  label?: string | null
  enabled?: boolean | null
}

export interface OpeningRow {
  hours_id: number
  label: string | null
  starts_at: string
  ends_at: string
}

export interface OpenNow {
  open: boolean
  current: OpeningRow | null
  next: OpeningRow | null
}

// ── Venues API ─────────────────────────────────────────────────

export interface VenueCreate {
  name: string
  slug?: string | null
  data_center: string
  world: string
}

export interface VenueRow {
  id: string
  name: string
  slug: string
  data_center: string
  world: string
  timezone: string
  is_active: boolean
}

export interface VenueImageRow {
  id: number
  image_url: string
  sort_order: number
}

export interface VenueLinkRow {
  id: number
  provider: string
  external_id: string
  linked_at: string
  linked_by_person_id: number | null
  last_synced_at: string | null
  unlinked_at: string | null
}

export type TaskVisibility = "all" | "assigned" | "assigned_unassigned"
export type SalesVisibility = "all" | "own" | "none"
export type RevenueVisibility = "all" | "hide" | "own"
export type EventVisibility = "all" | "published"

export interface VenueDetail {
  id: string
  name: string
  slug: string
  description: string | null
  logo_url: string | null
  banner_url: string | null
  venue_type: string | null
  tagline: string | null
  tags: string[]
  is_adult: boolean
  data_center: string
  world: string
  district: string | null
  ward: number | null
  plot: number | null
  apartment: number | null
  room: number | null
  subdivision: boolean | null
  timezone: string
  currency_name: string
  task_visibility: TaskVisibility
  sales_visibility: SalesVisibility
  revenue_visibility: RevenueVisibility
  event_visibility: EventVisibility
  is_active: boolean
  created_at: string
  updated_at: string
  images: VenueImageRow[]
  external_links: VenueLinkRow[]
}

export interface VenueUpdate {
  name?: string
  description?: string | null
  logo_url?: string | null
  banner_url?: string | null
  venue_type?: string | null
  tagline?: string | null
  tags?: string[]
  is_adult?: boolean
  data_center?: string
  world?: string
  district?: string | null
  ward?: number | null
  plot?: number | null
  apartment?: number | null
  room?: number | null
  subdivision?: boolean | null
  timezone?: string
  currency_name?: string
  task_visibility?: TaskVisibility
  sales_visibility?: SalesVisibility
  revenue_visibility?: RevenueVisibility
  event_visibility?: EventVisibility
}

// ── Internal fetch helper ──────────────────────────────────────

// Carries the upstream HTTP status so callers can distinguish "xvm-api
// rejected this request" (4xx to forward as-is) from "our token is bad"
// (401, handled by invalidating the stored credential).
export class XvmApiError extends Error {
  constructor(public status: number, public body: string) {
    super(`xvm-api ${status}: ${body}`)
  }
}

// xvm-api's explicit ErrorDetail schema is {detail: string}, but FastAPI's own
// 422 validation responses (bad query/body shape, or a Pydantic model_validator
// raising ValueError) use {detail: [{msg: string, ...}, ...]} instead - err.body
// is the raw response text either way, so forwarding it as-is renders a JSON
// blob to the user instead of the message.
export function xvmErrorMessage(err: XvmApiError): string {
  try {
    const parsed = JSON.parse(err.body)
    if (typeof parsed?.detail === "string") return parsed.detail
    if (Array.isArray(parsed?.detail)) {
      const messages = parsed.detail
        .map((d: unknown) => (d && typeof d === "object" && "msg" in d ? String((d as { msg: unknown }).msg) : null))
        .filter((m: string | null): m is string => m !== null)
      if (messages.length > 0) return messages.join("; ")
    }
  } catch {
    // body wasn't JSON, fall through to the raw text below
  }
  return err.body || err.message
}

async function xvmFetch<T>(path: string, options: RequestInit = {}, bearerToken?: string): Promise<T> {
  const headers: Record<string, string> = {}
  // FormData bodies must NOT get an explicit Content-Type - fetch generates the
  // multipart boundary itself and only does so when it owns the header.
  if (!(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json"
  }
  if (bearerToken) {
    headers["Authorization"] = `Bearer ${bearerToken}`
  }
  const res = await fetch(`${XVM_API_BASE_URL}${path}`, {
    ...options,
    headers: { ...headers, ...options.headers },
  })
  if (!res.ok) {
    const body = await res.text()
    throw new XvmApiError(res.status, body)
  }
  // Keyed off actual body content, not status code: a 204 genuinely has no
  // body (res.json() throws on it), but FastAPI's `-> None` handlers - the
  // 202-accepted "bot does the work async" routes among them - still
  // serialize a JSON `null`, which res.json() parses fine on its own. Reading
  // text first and only parsing when non-empty is correct for both cases
  // without assuming a given status code will never carry a real payload.
  const text = await res.text()
  return text ? (JSON.parse(text) as T) : (null as T)
}

// ── Auth ───────────────────────────────────────────────────────

export async function exchangeToken(externalId: string, displayName: string, freshSignIn = false): Promise<CredentialIssued> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  if (!process.env.XVM_API_DASHBOARD_SERVICE_TOKEN) throw new Error("XVM_API_DASHBOARD_SERVICE_TOKEN is not set")
  return xvmFetch<CredentialIssued>(
    "/internal/tokens/exchange",
    {
      method: "POST",
      body: JSON.stringify({
        provider: "discord",
        external_id: externalId,
        display_name: displayName,
        ...(freshSignIn && { fresh_sign_in: true }),
      }),
    },
    XVM_API_DASHBOARD_SERVICE_TOKEN
  )
}

// ── Person API ─────────────────────────────────────────────────

export async function getMe(personToken: string): Promise<Me> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<Me>("/me", {}, personToken)
}

export async function updateMyDisplayName(personToken: string, displayName: string): Promise<MePerson> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<MePerson>("/me", { method: "PATCH", body: JSON.stringify({ display_name: displayName }) }, personToken)
}

export interface AccountDeletion {
  requested_at: string
  anonymises_at: string
}

export async function requestAccountDeletion(personToken: string): Promise<AccountDeletion> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<AccountDeletion>("/me", { method: "DELETE" }, personToken)
}

export interface MyVenueRow {
  venue: VenueRow
  tier: string
  effective_tier: string
}

export async function listMyVenues(personToken: string): Promise<MyVenueRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<MyVenueRow[]>("/me/venues", {}, personToken)
}

export async function listMyCredentials(personToken: string): Promise<Credential[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<Credential[]>("/me/credentials", {}, personToken)
}

export async function revokeCredential(personToken: string, credentialId: number): Promise<Credential> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<Credential>(`/me/credentials/${credentialId}/revoke`, { method: "POST" }, personToken)
}

export interface PairingCodeIssued {
  code: string
  client: "plugin"
  venue_id: string | null
  expires_at: string
}

export async function createPairingCode(personToken: string): Promise<PairingCodeIssued> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<PairingCodeIssued>(
    "/pairing/codes",
    { method: "POST", body: JSON.stringify({ client: "plugin", venue_id: null }) },
    personToken
  )
}

// ── Rooms API ──────────────────────────────────────────────────

export async function listRooms(personToken: string, venueId: string): Promise<Room[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<Room[]>(`/venues/${venueId}/rooms`, {}, personToken)
}

export async function getRoom(personToken: string, venueId: string, roomId: number): Promise<Room> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<Room>(`/venues/${venueId}/rooms/${roomId}`, {}, personToken)
}

export async function createRoom(personToken: string, venueId: string, data: RoomCreate): Promise<Room> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<Room>(`/venues/${venueId}/rooms`, { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function updateRoom(
  personToken: string,
  venueId: string,
  roomId: number,
  data: RoomUpdate
): Promise<Room> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<Room>(`/venues/${venueId}/rooms/${roomId}`, { method: "PATCH", body: JSON.stringify(data) }, personToken)
}

export async function deleteRoom(personToken: string, venueId: string, roomId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/rooms/${roomId}`, { method: "DELETE" }, personToken)
}

export async function listReservations(personToken: string, venueId: string, roomId: number): Promise<Reservation[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<Reservation[]>(`/venues/${venueId}/rooms/${roomId}/reservations`, {}, personToken)
}

export async function createReservation(
  personToken: string,
  venueId: string,
  roomId: number,
  data: ReservationCreate
): Promise<Reservation> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<Reservation>(
    `/venues/${venueId}/rooms/${roomId}/reservations`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function releaseRoom(personToken: string, venueId: string, roomId: number): Promise<Room> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<Room>(`/venues/${venueId}/rooms/${roomId}/release`, { method: "POST" }, personToken)
}

export async function cancelReservation(
  personToken: string,
  venueId: string,
  roomId: number,
  reservationId: number
): Promise<Reservation> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<Reservation>(
    `/venues/${venueId}/rooms/${roomId}/reservations/${reservationId}/cancel`,
    { method: "POST" },
    personToken
  )
}

// xvm-api's gallery POSTs take multipart bytes now (validated, re-encoded to WebP
// server-side), not a JSON {image_url} - `file` is whatever the browser's <input
// type="file"> or a drag-drop handler already hands you.
export async function uploadRoomImage(
  personToken: string,
  venueId: string,
  roomId: number,
  file: File | Blob
): Promise<RoomImage> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const form = new FormData()
  form.append("file", file)
  return xvmFetch<RoomImage>(
    `/venues/${venueId}/rooms/${roomId}/images`,
    { method: "POST", body: form },
    personToken
  )
}

// ── Reaction Role Panels API ─────────────────────────────────────

export interface ReactionRoleOptionRow {
  id: number
  role_id: string
  label: string | null
  emoji: string | null
  sort_order: number
}

export interface PanelRow {
  id: number
  title: string | null
  description: string | null
  thumbnail_url: string | null
  color: number | null
  message_type: "normal" | "unique" | "verify"
  options: ReactionRoleOptionRow[]
  created_at: string
  updated_at: string
}

export interface PanelPostRow {
  channel_id: string
  message_id: string | null
  posted_at: string | null
}

export type ReactionRoleMessageType = "normal" | "unique" | "verify"

export interface TemplateOptionRow {
  id: number
  name: string
  color: number
  emoji: string | null
  sort_order: number
}

export interface TemplateRow {
  id: number
  name: string
  title: string
  description: string | null
  message_type: ReactionRoleMessageType
  options: TemplateOptionRow[]
  created_at: string
  updated_at: string
}

export interface PanelCreateData {
  title: string
  description?: string | null
  color?: number | null
  message_type?: "normal" | "unique" | "verify"
}

export interface PanelUpdateData {
  title?: string
  description?: string | null
  color?: number | null
  message_type?: "normal" | "unique" | "verify"
}

export interface PanelOptionCreateData {
  role_id: string
  label?: string | null
  emoji?: string | null
}

export interface PanelOptionUpdateData {
  label?: string | null
  emoji?: string | null
}

export async function listPanels(personToken: string, venueId: string): Promise<PanelRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<PanelRow[]>(`/venues/${venueId}/reaction-role-panels`, {}, personToken)
}

export async function getPanel(personToken: string, venueId: string, panelId: number): Promise<PanelRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<PanelRow>(`/venues/${venueId}/reaction-role-panels/${panelId}`, {}, personToken)
}

export async function createPanel(personToken: string, venueId: string, data: PanelCreateData): Promise<PanelRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<PanelRow>(
    `/venues/${venueId}/reaction-role-panels`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function updatePanel(
  personToken: string,
  venueId: string,
  panelId: number,
  data: PanelUpdateData
): Promise<PanelRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<PanelRow>(
    `/venues/${venueId}/reaction-role-panels/${panelId}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function deletePanel(personToken: string, venueId: string, panelId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/reaction-role-panels/${panelId}`, { method: "DELETE" }, personToken)
}

export async function setPanelThumbnail(
  personToken: string,
  venueId: string,
  panelId: number,
  file: File | Blob
): Promise<PanelRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const form = new FormData()
  form.append("file", file)
  return xvmFetch<PanelRow>(
    `/venues/${venueId}/reaction-role-panels/${panelId}/thumbnail`,
    { method: "PUT", body: form },
    personToken
  )
}

export async function addPanelOption(
  personToken: string,
  venueId: string,
  panelId: number,
  data: PanelOptionCreateData
): Promise<ReactionRoleOptionRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ReactionRoleOptionRow>(
    `/venues/${venueId}/reaction-role-panels/${panelId}/options`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function updatePanelOption(
  personToken: string,
  venueId: string,
  panelId: number,
  optionId: number,
  data: PanelOptionUpdateData
): Promise<ReactionRoleOptionRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ReactionRoleOptionRow>(
    `/venues/${venueId}/reaction-role-panels/${panelId}/options/${optionId}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function deletePanelOption(
  personToken: string,
  venueId: string,
  panelId: number,
  optionId: number
): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(
    `/venues/${venueId}/reaction-role-panels/${panelId}/options/${optionId}`,
    { method: "DELETE" },
    personToken
  )
}

// Both endpoints below return 202 with no body - the bot does the work
// asynchronously. Callers poll listPanels/listPanelPosts to find out.

export async function applyPanelTemplate(
  personToken: string,
  venueId: string,
  data: { template_id: number; channel_id: string }
): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(
    `/venues/${venueId}/reaction-role-panels/from-template`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function postPanel(
  personToken: string,
  venueId: string,
  panelId: number,
  data: { channel_id: string }
): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(
    `/venues/${venueId}/reaction-role-panels/${panelId}/posts`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function listPanelPosts(personToken: string, venueId: string, panelId: number): Promise<PanelPostRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<PanelPostRow[]>(`/venues/${venueId}/reaction-role-panels/${panelId}/posts`, {}, personToken)
}

// Not venue-scoped in xvm-api - templates are a flat, platform-wide catalog
// (admin_router with no prefix). The reads below are open to any member; every
// write sits under /admin and needs the caller's platform_admin scope.
export async function listReactionRoleTemplates(personToken: string): Promise<TemplateRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TemplateRow[]>("/reaction-role-templates", {}, personToken)
}

export async function getReactionRoleTemplate(personToken: string, templateId: number): Promise<TemplateRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TemplateRow>(`/reaction-role-templates/${templateId}`, {}, personToken)
}

export interface TemplateOptionCreateData {
  name: string
  color: number
  emoji?: string | null
}

export interface TemplateCreateData {
  name: string
  title: string
  description?: string | null
  message_type?: ReactionRoleMessageType
  options?: TemplateOptionCreateData[]
}

export type TemplateUpdateData = Partial<Omit<TemplateCreateData, "options">>

export type TemplateOptionUpdateData = Partial<TemplateOptionCreateData>

export async function createReactionRoleTemplate(
  personToken: string,
  data: TemplateCreateData
): Promise<TemplateRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TemplateRow>(
    "/admin/reaction-role-templates",
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function updateReactionRoleTemplate(
  personToken: string,
  templateId: number,
  data: TemplateUpdateData
): Promise<TemplateRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TemplateRow>(
    `/admin/reaction-role-templates/${templateId}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function deleteReactionRoleTemplate(personToken: string, templateId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(
    `/admin/reaction-role-templates/${templateId}`,
    { method: "DELETE" },
    personToken
  )
}

export async function addReactionRoleTemplateOption(
  personToken: string,
  templateId: number,
  data: TemplateOptionCreateData
): Promise<TemplateOptionRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TemplateOptionRow>(
    `/admin/reaction-role-templates/${templateId}/options`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function updateReactionRoleTemplateOption(
  personToken: string,
  templateId: number,
  optionId: number,
  data: TemplateOptionUpdateData
): Promise<TemplateOptionRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TemplateOptionRow>(
    `/admin/reaction-role-templates/${templateId}/options/${optionId}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function deleteReactionRoleTemplateOption(
  personToken: string,
  templateId: number,
  optionId: number
): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(
    `/admin/reaction-role-templates/${templateId}/options/${optionId}`,
    { method: "DELETE" },
    personToken
  )
}

export async function deleteRoomImage(
  personToken: string,
  venueId: string,
  roomId: number,
  imageId: number
): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/rooms/${roomId}/images/${imageId}`, { method: "DELETE" }, personToken)
}

export interface VenueImage {
  id: number
  image_url: string
  sort_order: number
}

export async function uploadVenueImage(
  personToken: string,
  venueId: string,
  file: File | Blob
): Promise<VenueImage> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const form = new FormData()
  form.append("file", file)
  return xvmFetch<VenueImage>(`/venues/${venueId}/images`, { method: "POST", body: form }, personToken)
}

export async function deleteVenueImage(personToken: string, venueId: string, imageId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/images/${imageId}`, { method: "DELETE" }, personToken)
}

export async function createVenue(personToken: string, data: VenueCreate): Promise<VenueRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<VenueRow>("/venues", { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function deactivateVenue(personToken: string, venueId: string): Promise<VenueDetail> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<VenueDetail>(`/venues/${venueId}/deactivate`, { method: "POST" }, personToken)
}

export async function getVenue(personToken: string, venueId: string): Promise<VenueDetail> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<VenueDetail>(`/venues/${venueId}`, {}, personToken)
}

export async function updateVenue(personToken: string, venueId: string, data: VenueUpdate): Promise<VenueDetail> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<VenueDetail>(`/venues/${venueId}`, { method: "PATCH", body: JSON.stringify(data) }, personToken)
}

// ── Discord settings API ───────────────────────────────────────

export interface DiscordSettings {
  honeypot_channel_id: string | null
  events_channel_id: string | null
  rooms_channel_id: string | null
  verified_role_id: string | null
  verification_captcha: boolean
  verification_lodestone: "off" | "exists" | "code" | "xivauth"
  verification_nickname: boolean
}

export async function getDiscordSettings(personToken: string, venueId: string): Promise<DiscordSettings> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<DiscordSettings>(`/venues/${venueId}/discord/settings`, {}, personToken)
}

/** Only the fields given change, and null clears one. */
export async function updateDiscordSettings(
  personToken: string,
  venueId: string,
  data: Partial<DiscordSettings>
): Promise<DiscordSettings> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<DiscordSettings>(
    `/venues/${venueId}/discord/settings`,
    { method: "PUT", body: JSON.stringify(data) },
    personToken
  )
}

// ── Venue Hours API ────────────────────────────────────────────

export async function listHours(personToken: string, venueId: string): Promise<HoursRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<HoursRow[]>(`/venues/${venueId}/hours`, {}, personToken)
}

export async function createHours(personToken: string, venueId: string, data: HoursCreate): Promise<HoursRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<HoursRow>(`/venues/${venueId}/hours`, { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function updateHours(
  personToken: string,
  venueId: string,
  hoursId: number,
  data: HoursUpdate
): Promise<HoursRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<HoursRow>(`/venues/${venueId}/hours/${hoursId}`, { method: "PATCH", body: JSON.stringify(data) }, personToken)
}

export async function deleteHours(personToken: string, venueId: string, hoursId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/hours/${hoursId}`, { method: "DELETE" }, personToken)
}

// ── FFXIV Venues link API ──────────────────────────────────────

export interface ListingSummary {
  id: string
  name: string
  data_center: string | null
  world: string | null
}

export interface ListingLinkRow {
  ffxivvenues_id: string
  linked_at: string
  last_synced_at: string | null
  unlinked_at: string | null
}

export interface ListingSyncResult {
  hours_imported: number
  hours_skipped: number
  profile_updated: boolean
  unlinked: boolean
  synced_at: string | null
}

export async function listMyFfxivListings(personToken: string): Promise<ListingSummary[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ListingSummary[]>("/ffxivvenues/mine", {}, personToken)
}

export async function getFfxivLink(personToken: string, venueId: string): Promise<ListingLinkRow | null> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  try {
    return await xvmFetch<ListingLinkRow>(`/venues/${venueId}/ffxivvenues`, {}, personToken)
  } catch (err) {
    if (err instanceof XvmApiError && err.status === 404) return null
    throw err
  }
}

export async function linkFfxivListing(
  personToken: string,
  venueId: string,
  ffxivvenuesId: string
): Promise<ListingSyncResult> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ListingSyncResult>(
    `/venues/${venueId}/ffxivvenues/link`,
    { method: "POST", body: JSON.stringify({ ffxivvenues_id: ffxivvenuesId }) },
    personToken
  )
}

export async function syncFfxivListing(personToken: string, venueId: string): Promise<ListingSyncResult> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ListingSyncResult>(`/venues/${venueId}/ffxivvenues/sync`, { method: "POST" }, personToken)
}

export async function unlinkFfxivListing(personToken: string, venueId: string): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/ffxivvenues/link`, { method: "DELETE" }, personToken)
}

// from/to are ISO instants; the API caps the window at 60 days and 400s on an
// inverted or oversized range.
export async function listOpenings(
  personToken: string,
  venueId: string,
  from: string,
  to: string
): Promise<OpeningRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const params = new URLSearchParams({ from, to })
  return xvmFetch<OpeningRow[]>(`/venues/${venueId}/hours/openings?${params}`, {}, personToken)
}

export async function getOpenNow(personToken: string, venueId: string, at?: string): Promise<OpenNow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const params = at ? `?${new URLSearchParams({ at })}` : ""
  return xvmFetch<OpenNow>(`/venues/${venueId}/hours/now${params}`, {}, personToken)
}

// Unauthenticated - no bearerToken param, matching the endpoint's own
// unauthenticated public/venues/{id}/hours contract for anonymous page renders.
export interface PublicHours {
  open_now: OpenNow
  rules: HoursRow[]
  upcoming: OpeningRow[]
}

export async function getPublicHours(venueId: string, days?: number): Promise<PublicHours> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const params = days !== undefined ? `?${new URLSearchParams({ days: String(days) })}` : ""
  // Cached and revalidated rather than fetched fresh on every render - this
  // endpoint's 30 req/min/IP budget is shared across every public venue page
  // view site-wide via the dashboard server's one outbound IP, and hours data
  // changes rarely enough that a short revalidation window is unnoticeable.
  return xvmFetch<PublicHours>(`/public/venues/${venueId}/hours${params}`, { next: { revalidate: 60 } })
}

export interface PublicPlatformStats {
  venues_total: number
  venues_active_last_30d: number
  venues_created_last_7d: number
  venues_by_data_center: Record<string, number>
  venues_by_type: Record<string, number>
  first_venue_at: string | null
  events_total: number
  events_last_7d: number
  events_partake_linked: number
  events_by_weekday_hour_last_90d: number[][]
  plugin_installs: number
  patron_entries_total: number
  shifts_total: number
  shifts_created_last_7d: number
  tasks_completed: number
  transactions_by_kind: Record<string, { count: number; amount_sum: number }>
  last_activity_at: string | null
  generated_at: string
}

export async function getPublicPlatformStats(): Promise<PublicPlatformStats> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<PublicPlatformStats>("/public/stats")
}

export interface PublicVenue {
  id: string
  slug: string
  name: string
  description: string | null
  logo_url: string | null
  banner_url: string | null
  venue_type: string | null
  data_center: string
  world: string
  district: string | null
  ward: number | null
  plot: number | null
  apartment: number | null
  room: number | null
  subdivision: boolean | null
  timezone: string
  follower_count: number
  tags: string[]
  is_adult: boolean
  images: VenueImageRow[]
}

// React's per-request cache() on top of the fetch-level revalidate: 60 below -
// generateMetadata and the page component both call this for the same venue
// in one render pass, and against a shared 60 req/min public rate limiter
// (see xvm-api#77) a duplicate call within a single request is pure waste.
export const getPublicVenue = cache(async (venueId: string): Promise<PublicVenue> => {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  // Same shared public rate limiter as getPublicHours - cached for the same reason.
  return xvmFetch<PublicVenue>(`/public/venues/${venueId}`, { next: { revalidate: 60 } })
})

export const getPublicVenueBySlug = cache(async (slug: string): Promise<PublicVenue> => {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<PublicVenue>(`/public/venues/by-slug/${encodeURIComponent(slug)}`, { next: { revalidate: 60 } })
})

export async function getPublicEvents(venueId: string): Promise<PublicEvents> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<PublicEvents>(`/public/venues/${venueId}/events`, { next: { revalidate: 60 } })
}

export interface PublicHoursBatch {
  venues: Record<string, PublicHours>
}

export async function getPublicHoursBatch(venueIds: string[], days?: number): Promise<PublicHoursBatch> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  if (venueIds.length === 0) return { venues: {} }
  const params = new URLSearchParams({ ids: venueIds.join(",") })
  if (days !== undefined) params.set("days", String(days))
  return xvmFetch<PublicHoursBatch>(`/public/venues/hours?${params}`, { next: { revalidate: 60 } })
}

// xvm-api caps one batch read at PUBLIC_HOURS_BATCH_MAX ids - this wraps
// getPublicHoursBatch with chunking and merging so callers with more ids
// (Following is unbounded) don't silently lose venues past the first batch.
export const PUBLIC_HOURS_BATCH_MAX = 50

export async function getPublicHoursForVenues(
  venueIds: string[],
  days?: number
): Promise<Record<string, PublicHours>> {
  const merged: Record<string, PublicHours> = {}
  for (let i = 0; i < venueIds.length; i += PUBLIC_HOURS_BATCH_MAX) {
    const batch = await getPublicHoursBatch(venueIds.slice(i, i + PUBLIC_HOURS_BATCH_MAX), days)
    Object.assign(merged, batch.venues)
  }
  return merged
}

export interface PublicVenueBatch {
  venues: Record<string, PublicVenue>
}

export async function getPublicVenueBatch(venueIds: string[]): Promise<PublicVenueBatch> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  if (venueIds.length === 0) return { venues: {} }
  const params = new URLSearchParams({ ids: venueIds.join(",") })
  return xvmFetch<PublicVenueBatch>(`/public/venues?${params}`, { next: { revalidate: 60 } })
}

// Shares xvm-api's PUBLIC_HOURS_BATCH_MAX cap (xvm-api#78) - chunking and
// merging so callers with more ids (Following is unbounded) don't silently
// lose venues past the first batch. A venue that fails, doesn't exist, or is
// deactivated is simply absent from the result, matching the no-Prisma-
// fallback pattern every caller of this already applies for hours.
export async function getPublicVenuesForIds(venueIds: string[]): Promise<Record<string, PublicVenue>> {
  const merged: Record<string, PublicVenue> = {}
  for (let i = 0; i < venueIds.length; i += PUBLIC_HOURS_BATCH_MAX) {
    try {
      const batch = await getPublicVenueBatch(venueIds.slice(i, i + PUBLIC_HOURS_BATCH_MAX))
      Object.assign(merged, batch.venues)
    } catch {
      // whole chunk failed - those venues are simply absent, no partial retry
    }
  }
  return merged
}

export interface PublicEvent {
  title: string
  event_type: string | null
  starts_at: string
  ends_at: string
}

export interface PublicEvents {
  live: PublicEvent | null
  upcoming: PublicEvent[]
}

export async function getPublicEventsBatch(venueIds: string[]): Promise<{ venues: Record<string, PublicEvents> }> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  if (venueIds.length === 0) return { venues: {} }
  const params = new URLSearchParams({ ids: venueIds.join(",") })
  return xvmFetch<{ venues: Record<string, PublicEvents> }>(`/public/venues/events?${params}`, {
    next: { revalidate: 60 },
  })
}

// Same chunking and failure rule as getPublicVenuesForIds: a chunk that fails
// leaves its venues without events rather than failing the page.
export async function getPublicEventsForIds(venueIds: string[]): Promise<Record<string, PublicEvents>> {
  const merged: Record<string, PublicEvents> = {}
  for (let i = 0; i < venueIds.length; i += PUBLIC_HOURS_BATCH_MAX) {
    try {
      const batch = await getPublicEventsBatch(venueIds.slice(i, i + PUBLIC_HOURS_BATCH_MAX))
      Object.assign(merged, batch.venues)
    } catch {
      // whole chunk failed - those venues show no events
    }
  }
  return merged
}

export const PUBLIC_DIRECTORY_PAGE = 50
const PUBLIC_DIRECTORY_MAX_PAGES = 10

// Every active venue, newest first, optionally on one data centre. Pages by
// before_id until a short page, up to PUBLIC_DIRECTORY_MAX_PAGES (500 venues).
export async function listPublicDirectory(options: { dataCenter?: string; limit?: number } = {}): Promise<PublicVenue[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const limit = options.limit ?? Infinity
  const venues: PublicVenue[] = []
  let beforeId: string | undefined
  for (let page = 0; page < PUBLIC_DIRECTORY_MAX_PAGES && venues.length < limit; page++) {
    const params = new URLSearchParams({ limit: String(Math.min(PUBLIC_DIRECTORY_PAGE, limit - venues.length)) })
    if (options.dataCenter) params.set("data_center", options.dataCenter)
    if (beforeId) params.set("before_id", beforeId)
    const rows = await xvmFetch<PublicVenue[]>(`/public/venues/directory?${params}`, { next: { revalidate: 60 } })
    venues.push(...rows)
    if (rows.length < PUBLIC_DIRECTORY_PAGE) break
    beforeId = rows[rows.length - 1].id
  }
  return venues
}

// ── Positions API ──────────────────────────────────────────────

export interface PositionCreate {
  name: string
  pot_payout_mode?: "standard" | "pot" | "contractor"
  contractor_shares_pot?: boolean
  color?: number | null
  responsibilities?: string | null
  hourly_rate_minor?: number | null
  discord_role_id?: string | null
}

export interface PositionUpdate {
  name?: string | null
  pot_payout_mode?: "standard" | "pot" | "contractor"
  contractor_shares_pot?: boolean
  color?: number | null
  responsibilities?: string | null
  hourly_rate_minor?: number | null
  discord_role_id?: string | null
}

export interface PositionRow {
  id: number
  name: string
  color: number | null
  responsibilities: string | null
  hourly_rate_minor: number | null
  pot_payout_mode: string
  contractor_shares_pot: boolean
  discord_role_id: string | null
  member_ids: number[]
}

export async function listPositions(personToken: string, venueId: string): Promise<PositionRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<PositionRow[]>(`/venues/${venueId}/positions`, {}, personToken)
}

export async function createPosition(
  personToken: string,
  venueId: string,
  data: PositionCreate
): Promise<PositionRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<PositionRow>(
    `/venues/${venueId}/positions`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function updatePosition(
  personToken: string,
  venueId: string,
  positionId: number,
  data: PositionUpdate
): Promise<PositionRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<PositionRow>(
    `/venues/${venueId}/positions/${positionId}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function assignPositionMember(
  personToken: string,
  venueId: string,
  positionId: number,
  membershipId: number
): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(
    `/venues/${venueId}/positions/${positionId}/members`,
    { method: "POST", body: JSON.stringify({ membership_id: membershipId }) },
    personToken
  )
}

export async function deletePosition(personToken: string, venueId: string, positionId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/positions/${positionId}`, { method: "DELETE" }, personToken)
}

// ── Memberships API ────────────────────────────────────────────

export interface MembershipPerson {
  id: number
  display_name: string
  discord_id: string | null
}

export interface MembershipRow {
  id: number
  venue_id: string
  person: MembershipPerson
  nickname: string | null
  tier: string
  effective_tier: string
  is_employed: boolean
  position_ids: number[]
}

export async function listMemberships(personToken: string, venueId: string): Promise<MembershipRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<MembershipRow[]>(`/venues/${venueId}/memberships`, {}, personToken)
}

export interface InviteRow {
  id: number
  person: MembershipPerson
  tier: string
  expires_at: string
  invited_by_person_id: number | null
  declined_at?: string | null
  decline_reason?: string | null
  dm_failed_at?: string | null
  dm_failure?: string | null
}

export interface InviteIssued extends InviteRow {
  token: string
}

export async function setNickname(
  personToken: string,
  venueId: string,
  membershipId: number,
  nickname: string | null
): Promise<MembershipRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<MembershipRow>(
    `/venues/${venueId}/memberships/${membershipId}/nickname`,
    { method: "PATCH", body: JSON.stringify({ nickname }) },
    personToken
  )
}

export async function setTier(
  personToken: string,
  venueId: string,
  membershipId: number,
  tier: "owner" | "manager" | "staff"
): Promise<MembershipRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<MembershipRow>(
    `/venues/${venueId}/memberships/${membershipId}/tier`,
    { method: "PUT", body: JSON.stringify({ tier }) },
    personToken
  )
}

export interface TierGrantRow {
  id: number
  tier: string
  granted_at: string
  expires_at: string | null
  granted_by_person_id: number | null
  revoked_at: string | null
  is_live: boolean
}

// Deputise a member to manager until a stated moment. xvm-api hard-codes the
// grantable tier to "manager" (Literal["manager"] server-side) and requires
// expires_at - there is no untimed grant, that's just PUT tier.
export async function grantTier(
  personToken: string,
  venueId: string,
  membershipId: number,
  expiresAt: string
): Promise<TierGrantRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TierGrantRow>(
    `/venues/${venueId}/memberships/${membershipId}/tier-grants`,
    { method: "POST", body: JSON.stringify({ tier: "manager", expires_at: expiresAt }) },
    personToken
  )
}

export async function listTierGrants(
  personToken: string,
  venueId: string,
  membershipId: number
): Promise<TierGrantRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TierGrantRow[]>(`/venues/${venueId}/memberships/${membershipId}/tier-grants`, {}, personToken)
}

export async function revokeTierGrant(
  personToken: string,
  venueId: string,
  membershipId: number,
  grantId: number
): Promise<TierGrantRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TierGrantRow>(
    `/venues/${venueId}/memberships/${membershipId}/tier-grants/${grantId}/revoke`,
    { method: "POST" },
    personToken
  )
}

export async function terminateMembership(
  personToken: string,
  venueId: string,
  membershipId: number,
  reason?: string | null
): Promise<MembershipRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<MembershipRow>(
    `/venues/${venueId}/memberships/${membershipId}/terminate`,
    { method: "POST", body: JSON.stringify({ reason: reason ?? null }) },
    personToken
  )
}

export async function rehireMembership(
  personToken: string,
  venueId: string,
  membershipId: number
): Promise<MembershipRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<MembershipRow>(
    `/venues/${venueId}/memberships/${membershipId}/rehire`,
    { method: "POST" },
    personToken
  )
}

export async function createInvite(
  personToken: string,
  venueId: string,
  data: { display_name: string; tier: "owner" | "manager" | "staff"; external_id?: string | null }
): Promise<InviteIssued> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<InviteIssued>(
    `/venues/${venueId}/invites`,
    { method: "POST", body: JSON.stringify({ provider: "discord", ...data }) },
    personToken
  )
}

export async function listInvites(personToken: string, venueId: string): Promise<InviteRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<InviteRow[]>(`/venues/${venueId}/invites`, {}, personToken)
}

export async function sendInviteByDm(personToken: string, venueId: string, inviteId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/invites/${inviteId}/send`, { method: "POST" }, personToken)
}

export async function rescindInvite(personToken: string, venueId: string, inviteId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/invites/${inviteId}`, { method: "DELETE" }, personToken)
}

export async function reissueInvite(personToken: string, venueId: string, inviteId: number): Promise<InviteIssued> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<InviteIssued>(`/venues/${venueId}/invites/${inviteId}/reissue`, { method: "POST" }, personToken)
}

export interface InvitePreview {
  venue: { name: string; slug: string }
  tier: string
  invited_name: string
  invited_by_name: string | null
  expires_at: string
}

// Public, unauthenticated - no bearer token, matches xvm-api's unlocked
// preview lookup for the pre-signin invite screen.
export async function getInvitePreview(token: string): Promise<InvitePreview> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<InvitePreview>(`/public/invites/${encodeURIComponent(token)}`)
}

// Not venue-scoped - the invitee isn't a member yet, so this takes a bare
// person token rather than the venue-narrowed one other membership calls use.
export async function acceptInvite(personToken: string, token: string): Promise<MembershipRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<MembershipRow>("/invites/accept", { method: "POST", body: JSON.stringify({ token }) }, personToken)
}

// setMembershipPositions wraps the atomic PUT (xvm-api PR #56, merged 2026-09-01):
// venues/{id}/memberships/{id}/positions, {position_ids: [...]} -> MembershipRow.
// Reconciles server-side under the membership's row lock (add+remove in one
// transaction, idempotent re-save, all-or-nothing on a bad set). Use this for
// Task 4/9. For single-toggle call sites, use the existing assignPositionMember
// (above) and removePositionMemberFromMembership (below) instead.
export async function setMembershipPositions(
  personToken: string,
  venueId: string,
  membershipId: number,
  positionIds: number[]
): Promise<MembershipRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<MembershipRow>(
    `/venues/${venueId}/memberships/${membershipId}/positions`,
    { method: "PUT", body: JSON.stringify({ position_ids: positionIds }) },
    personToken
  )
}

export async function removePositionMemberFromMembership(
  personToken: string,
  venueId: string,
  positionId: number,
  membershipId: number
): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(
    `/venues/${venueId}/positions/${positionId}/members/${membershipId}`,
    { method: "DELETE" },
    personToken
  )
}

export interface ShiftStaffOption {
  // A membership id, not a person id - assigning a seat validates against
  // the venue's memberships, and person/membership ids can collide (both are
  // separate autoincrement sequences).
  id: number
  name: string
  image: string | null
}

// ── Shifts API ─────────────────────────────────────────────────
// Recurrence (recurrence_rule_id) is schema-only on xvm-api right now - no series/pattern
// endpoints exist yet, so this client only covers one-off shifts.

export interface ShiftSettingsRow {
  approval_required: boolean
  lockout_minutes: number | null
  qualification_required: boolean
  start_reminder_minutes: number | null
}

export async function getShiftSettings(personToken: string, venueId: string): Promise<ShiftSettingsRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ShiftSettingsRow>(`/venues/${venueId}/shifts/settings`, {}, personToken)
}

export async function updateShiftSettings(
  personToken: string,
  venueId: string,
  data: Partial<ShiftSettingsRow>,
  opts: { approvePending?: boolean } = {}
): Promise<ShiftSettingsRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const query = opts.approvePending ? "?approve_pending=true" : ""
  return xvmFetch<ShiftSettingsRow>(
    `/venues/${venueId}/shifts/settings${query}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export type ShiftApiStatus = "pending_approval" | "scheduled" | "active" | "completed" | "cancelled" | "missed"

export interface ShiftRow {
  id: number
  membership_id: number
  position_id: number | null
  event_id: number | null
  event_shift_id: number | null
  scheduled_start: string | null
  scheduled_end: string | null
  actual_start: string | null
  actual_end: string | null
  auto_closed_at: string | null
  claimed_at: string | null
  approved_at: string | null
  approved_by_person_id: number | null
  cancelled_at: string | null
  cancel_reason: string | null
  notes: string | null
  payroll_entry_id: number | null
  worked_minutes: number | null
  status: ShiftApiStatus
  created_at: string
  updated_at: string
}

export interface ShiftAuditRow {
  id: number
  action: string
  actor_person_id: number | null
  source: string
  note: string | null
  created_at: string
}

export async function listShifts(
  personToken: string,
  venueId: string,
  opts: { from: string; to: string; mine?: boolean; includeCancelled?: boolean }
): Promise<ShiftRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const params = new URLSearchParams({ from: opts.from, to: opts.to })
  if (opts.mine) params.set("mine", "true")
  if (opts.includeCancelled) params.set("include_cancelled", "true")
  return xvmFetch<ShiftRow[]>(`/venues/${venueId}/shifts?${params}`, {}, personToken)
}

export async function listShiftsOnNow(personToken: string, venueId: string): Promise<ShiftRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ShiftRow[]>(`/venues/${venueId}/shifts/now`, {}, personToken)
}

// xvm-api rejects a from/to window over 60 days (400, "Windows are capped at
// 60 days"). Callers wanting a wider range (the shifts calendar's 6-month
// rolling window) chunk through this instead of listShifts directly.
export const LIST_SHIFTS_MAX_WINDOW_DAYS = 60

function windowChunks(from: string, to: string): { from: string; to: string }[] {
  const end = new Date(to)
  const chunks: { from: string; to: string }[] = []
  let chunkStart = new Date(from)
  while (chunkStart < end) {
    const chunkEnd = new Date(
      Math.min(chunkStart.getTime() + (LIST_SHIFTS_MAX_WINDOW_DAYS - 1) * 24 * 60 * 60 * 1000, end.getTime())
    )
    chunks.push({ from: chunkStart.toISOString(), to: chunkEnd.toISOString() })
    chunkStart = chunkEnd
  }
  return chunks
}

export async function listShiftsChunked(
  personToken: string,
  venueId: string,
  opts: { from: string; to: string; mine?: boolean; includeCancelled?: boolean }
): Promise<ShiftRow[]> {
  const results = await Promise.all(
    windowChunks(opts.from, opts.to).map((c) => listShifts(personToken, venueId, { ...opts, from: c.from, to: c.to }))
  )
  const byId = new Map<number, ShiftRow>()
  for (const shift of results.flat()) byId.set(shift.id, shift)
  return [...byId.values()]
}

export interface BoardShift {
  id: number
  event_position_id: number
  starts_at: string
  ends_at: string
  capacity: number
  cancelled_at: string | null
  cancel_reason: string | null
  taken: number
  pending: number
  event_id: number
  event_title: string
  position_id: number
  position_name: string
}

export async function listShiftBoard(
  personToken: string,
  venueId: string,
  opts: { from: string; to: string; openOnly?: boolean }
): Promise<BoardShift[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const params = new URLSearchParams({ from: opts.from, to: opts.to })
  if (opts.openOnly) params.set("open_only", "true")
  return xvmFetch<BoardShift[]>(`/venues/${venueId}/event-shifts?${params}`, {}, personToken)
}

export async function listShiftBoardChunked(
  personToken: string,
  venueId: string,
  opts: { from: string; to: string; openOnly?: boolean }
): Promise<BoardShift[]> {
  const results = await Promise.all(
    windowChunks(opts.from, opts.to).map((c) => listShiftBoard(personToken, venueId, { ...opts, from: c.from, to: c.to }))
  )
  const byId = new Map<number, BoardShift>()
  for (const shift of results.flat()) byId.set(shift.id, shift)
  return [...byId.values()]
}

export async function getShift(personToken: string, venueId: string, shiftId: number): Promise<ShiftRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ShiftRow>(`/venues/${venueId}/shifts/${shiftId}`, {}, personToken)
}

export async function approveShift(personToken: string, venueId: string, shiftId: number): Promise<ShiftRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ShiftRow>(`/venues/${venueId}/shifts/${shiftId}/approve`, { method: "POST" }, personToken)
}

export async function rejectShift(
  personToken: string,
  venueId: string,
  shiftId: number,
  note?: string | null
): Promise<ShiftRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ShiftRow>(
    `/venues/${venueId}/shifts/${shiftId}/reject`,
    { method: "POST", body: JSON.stringify({ note: note ?? null }) },
    personToken
  )
}

export async function withdrawShift(personToken: string, venueId: string, shiftId: number): Promise<ShiftRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ShiftRow>(`/venues/${venueId}/shifts/${shiftId}/withdraw`, { method: "POST" }, personToken)
}

export async function joinEventShift(personToken: string, venueId: string, eventShiftId: number): Promise<ShiftRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ShiftRow>(`/venues/${venueId}/event-shifts/${eventShiftId}/join`, { method: "POST" }, personToken)
}

export interface RosterSeat {
  shift_id: number
  membership_id: number
  name: string
  approved_at: string | null
  status: ShiftApiStatus
}

export interface RosterShift {
  id: number
  event_position_id: number
  starts_at: string
  ends_at: string
  capacity: number
  cancelled_at: string | null
  cancel_reason: string | null
  taken: number
  pending: number
  people: RosterSeat[]
}

export interface RosterPosition {
  id: number
  position_id: number
  name: string
  archived_at: string | null
  sort_order: number
  shifts: RosterShift[]
}

export async function getEventRoster(personToken: string, venueId: string, eventId: number): Promise<RosterPosition[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<RosterPosition[]>(`/venues/${venueId}/events/${eventId}/roster`, {}, personToken)
}

export interface RosterApplyResult {
  copied: number
  skipped: number
}

export async function applyEventRosterToFuture(
  personToken: string,
  venueId: string,
  eventId: number
): Promise<RosterApplyResult> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<RosterApplyResult>(
    `/venues/${venueId}/events/${eventId}/roster/apply-to-future`,
    { method: "POST" },
    personToken
  )
}

export async function addEventPosition(
  personToken: string,
  venueId: string,
  eventId: number,
  positionId: number
): Promise<{ id: number }> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<{ id: number }>(
    `/venues/${venueId}/events/${eventId}/positions`,
    { method: "POST", body: JSON.stringify({ position_id: positionId }) },
    personToken
  )
}

export async function removeEventPosition(
  personToken: string,
  venueId: string,
  eventId: number,
  eventPositionId: number
): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  await xvmFetch(`/venues/${venueId}/events/${eventId}/positions/${eventPositionId}`, { method: "DELETE" }, personToken)
}

export async function addEventShift(
  personToken: string,
  venueId: string,
  eventId: number,
  eventPositionId: number,
  data: { starts_at: string; ends_at: string; capacity: number }
): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  await xvmFetch(
    `/venues/${venueId}/events/${eventId}/positions/${eventPositionId}/shifts`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function cancelEventShift(
  personToken: string,
  venueId: string,
  eventShiftId: number,
  reason?: string | null
): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  await xvmFetch(
    `/venues/${venueId}/event-shifts/${eventShiftId}/cancel`,
    { method: "POST", body: JSON.stringify({ reason: reason ?? null }) },
    personToken
  )
}

export async function deleteEventShift(personToken: string, venueId: string, eventShiftId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  await xvmFetch(`/venues/${venueId}/event-shifts/${eventShiftId}`, { method: "DELETE" }, personToken)
}

export async function assignEventShift(
  personToken: string,
  venueId: string,
  eventShiftId: number,
  membershipId: number
): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  await xvmFetch(
    `/venues/${venueId}/event-shifts/${eventShiftId}/assign`,
    { method: "POST", body: JSON.stringify({ membership_id: membershipId }) },
    personToken
  )
}

export async function clockInShift(personToken: string, venueId: string, shiftId: number): Promise<ShiftRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ShiftRow>(`/venues/${venueId}/shifts/${shiftId}/clock-in`, { method: "POST" }, personToken)
}

export async function clockOutShift(personToken: string, venueId: string, shiftId: number): Promise<ShiftRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ShiftRow>(`/venues/${venueId}/shifts/${shiftId}/clock-out`, { method: "POST" }, personToken)
}

export async function correctShiftEnd(
  personToken: string,
  venueId: string,
  shiftId: number,
  endedAt: string,
  note?: string | null
): Promise<ShiftRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ShiftRow>(
    `/venues/${venueId}/shifts/${shiftId}/correct-end`,
    { method: "POST", body: JSON.stringify({ ended_at: endedAt, note: note ?? null }) },
    personToken
  )
}

export async function creditScheduledShift(personToken: string, venueId: string, shiftId: number): Promise<ShiftRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ShiftRow>(`/venues/${venueId}/shifts/${shiftId}/credit-scheduled`, { method: "POST" }, personToken)
}

export async function getShiftAudit(
  personToken: string,
  venueId: string,
  shiftId: number
): Promise<ShiftAuditRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ShiftAuditRow[]>(`/venues/${venueId}/shifts/${shiftId}/audit`, {}, personToken)
}

// ── Tasks API ──────────────────────────────────────────────────

export interface CategoryRow {
  id: number
  name: string
  sort_order: number
}

export async function listTaskCategories(personToken: string, venueId: string): Promise<CategoryRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<CategoryRow[]>(`/venues/${venueId}/tasks/categories`, {}, personToken)
}

export async function createTaskCategory(personToken: string, venueId: string, name: string): Promise<CategoryRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<CategoryRow>(
    `/venues/${venueId}/tasks/categories`,
    { method: "POST", body: JSON.stringify({ name, sort_order: 0 }) },
    personToken
  )
}

export interface TaskRow {
  id: number
  title: string
  description: string | null
  priority: number
  due_at: string | null
  category_id: number | null
  assigned_membership_id: number | null
  assigned_position_id: number | null
  started_at: string | null
  completed_at: string | null
  completed_by_person_id: number | null
  cancelled_at: string | null
  cancel_reason: string | null
  created_by_person_id: number | null
  created_at: string
  updated_at: string
}

export interface TaskCreateData {
  title: string
  description?: string | null
  priority?: number
  due_at?: string | null
  category_id?: number | null
  assigned_membership_id?: number | null
  assigned_position_id?: number | null
}

export interface TaskUpdateData {
  title?: string
  description?: string | null
  priority?: number
  due_at?: string | null
  category_id?: number | null
}

export interface TaskAssignData {
  membership_id?: number | null
  position_id?: number | null
}

export async function listTasks(
  personToken: string,
  venueId: string,
  options: { includeCompleted?: boolean; includeCancelled?: boolean; categoryId?: number } = {}
): Promise<TaskRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const params = new URLSearchParams()
  if (options.includeCompleted) params.set("include_completed", "true")
  if (options.includeCancelled) params.set("include_cancelled", "true")
  if (options.categoryId !== undefined) params.set("category_id", String(options.categoryId))
  const query = params.toString() ? `?${params}` : ""
  return xvmFetch<TaskRow[]>(`/venues/${venueId}/tasks${query}`, {}, personToken)
}

export async function createTask(personToken: string, venueId: string, data: TaskCreateData): Promise<TaskRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TaskRow>(`/venues/${venueId}/tasks`, { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function updateTask(personToken: string, venueId: string, taskId: number, data: TaskUpdateData): Promise<TaskRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TaskRow>(`/venues/${venueId}/tasks/${taskId}`, { method: "PATCH", body: JSON.stringify(data) }, personToken)
}

export async function assignTask(personToken: string, venueId: string, taskId: number, data: TaskAssignData): Promise<TaskRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TaskRow>(`/venues/${venueId}/tasks/${taskId}/assign`, { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function startTask(personToken: string, venueId: string, taskId: number): Promise<TaskRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TaskRow>(`/venues/${venueId}/tasks/${taskId}/start`, { method: "POST" }, personToken)
}

export async function completeTask(personToken: string, venueId: string, taskId: number): Promise<TaskRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TaskRow>(`/venues/${venueId}/tasks/${taskId}/complete`, { method: "POST" }, personToken)
}

export async function reopenTask(personToken: string, venueId: string, taskId: number): Promise<TaskRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TaskRow>(`/venues/${venueId}/tasks/${taskId}/reopen`, { method: "POST" }, personToken)
}

export async function cancelTask(personToken: string, venueId: string, taskId: number, reason?: string | null): Promise<TaskRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TaskRow>(
    `/venues/${venueId}/tasks/${taskId}/cancel`,
    { method: "POST", body: JSON.stringify({ reason: reason ?? null }) },
    personToken
  )
}

// ── Event Templates API ───────────────────────────────────────────

export interface EventTemplateRow {
  id: number
  name: string
  title: string
  description: string | null
  event_type: string | null
  default_start_minute_of_day: number
  default_duration_minutes: number
}

export interface EventTemplateCreateData {
  name: string
  title: string
  description?: string | null
  event_type?: string | null
  default_start_minute_of_day: number
  default_duration_minutes: number
}

export interface EventTemplateUpdateData {
  name?: string
  title?: string
  description?: string | null
  event_type?: string | null
  default_start_minute_of_day?: number
  default_duration_minutes?: number
}

export async function listEventTemplates(personToken: string, venueId: string): Promise<EventTemplateRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<EventTemplateRow[]>(`/venues/${venueId}/events/templates`, {}, personToken)
}

export async function createEventTemplate(
  personToken: string,
  venueId: string,
  data: EventTemplateCreateData
): Promise<EventTemplateRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<EventTemplateRow>(
    `/venues/${venueId}/events/templates`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function updateEventTemplate(
  personToken: string,
  venueId: string,
  templateId: number,
  data: EventTemplateUpdateData
): Promise<EventTemplateRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<EventTemplateRow>(
    `/venues/${venueId}/events/templates/${templateId}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function deleteEventTemplate(personToken: string, venueId: string, templateId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/events/templates/${templateId}`, { method: "DELETE" }, personToken)
}

// ── Events API ────────────────────────────────────────────────────

export interface EventRow {
  id: number
  title: string
  description: string | null
  event_type: string | null
  location: string | null
  image_url: string | null
  starts_at: string
  ends_at: string
  scheduled_at: string | null
  published_at: string | null
  cancelled_at: string | null
  cancel_reason: string | null
  archived_at: string | null
  recurrence_rule_id: number | null
  partake_event_id: number | null
  created_by_person_id: number | null
  created_at: string
  updated_at: string
}

export interface EventItem {
  materialized: boolean
  id: number | null
  recurrence_rule_id: number | null
  scheduled_at: string | null
  title: string
  description: string | null
  event_type: string | null
  location: string | null
  image_url: string | null
  starts_at: string
  ends_at: string
  published_at: string | null
  cancelled_at: string | null
  cancel_reason: string | null
}

// Total from-to span, split in half on each side of "now" - not per-side like the two
// independent LIST_WINDOW_DAYS constants this replaces. 59 days keeps that under xvm-api's
// 60-day list-window cap with a day of margin, instead of landing on it exactly.
export const EVENT_LIST_WINDOW_MS = 59 * 24 * 60 * 60 * 1000

export async function listEvents(
  personToken: string,
  venueId: string,
  opts: { from: string; to: string; includeCancelled?: boolean }
): Promise<EventItem[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const params = new URLSearchParams({ from: opts.from, to: opts.to })
  if (opts.includeCancelled) params.set("include_cancelled", "true")
  return xvmFetch<EventItem[]>(`/venues/${venueId}/events?${params}`, {}, personToken)
}

export async function getEvent(personToken: string, venueId: string, eventId: number): Promise<EventRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<EventRow>(`/venues/${venueId}/events/${eventId}`, {}, personToken)
}

export interface EventCreateData {
  title: string
  description?: string | null
  event_type?: string | null
  location?: string | null
  publish?: boolean
  starts_at: string
  ends_at: string
}

export interface EventSeriesCreateData {
  title: string
  description?: string | null
  event_type?: string | null
  location?: string | null
  publish?: boolean
  interval: string
  weekday?: number | null
  day_of_month?: number | null
  week_of_month?: number | null
  start_minute_of_day: number
  duration_minutes: number
  timezone?: string | null
  anchor_date: string
  ends_on?: string | null
  ends_after_count?: number | null
}

export interface EventSeriesRow {
  rule: RuleRow
  seed: EventRow
}

export interface EventUpdateData {
  title?: string
  description?: string | null
  event_type?: string | null
  location?: string | null
  starts_at?: string
  ends_at?: string
}

export interface EventSeriesEndData {
  cancel_future?: boolean
  reason?: string | null
}

export interface EventSeriesEnded {
  cancelled: number
}

export async function createEvent(personToken: string, venueId: string, data: EventCreateData): Promise<EventRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<EventRow>(`/venues/${venueId}/events`, { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function createEventSeries(
  personToken: string,
  venueId: string,
  data: EventSeriesCreateData
): Promise<EventSeriesRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<EventSeriesRow>(
    `/venues/${venueId}/events/series`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function materializeEvent(
  personToken: string,
  venueId: string,
  data: { recurrence_rule_id: number; scheduled_at: string }
): Promise<EventRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<EventRow>(
    `/venues/${venueId}/events/materialize`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function endEventSeries(
  personToken: string,
  venueId: string,
  ruleId: number,
  data: EventSeriesEndData
): Promise<EventSeriesEnded> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<EventSeriesEnded>(
    `/venues/${venueId}/events/series/${ruleId}/end`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function updateEvent(
  personToken: string,
  venueId: string,
  eventId: number,
  data: EventUpdateData
): Promise<EventRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<EventRow>(
    `/venues/${venueId}/events/${eventId}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function publishEvent(personToken: string, venueId: string, eventId: number): Promise<EventRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<EventRow>(`/venues/${venueId}/events/${eventId}/publish`, { method: "POST" }, personToken)
}

export async function cancelEvent(
  personToken: string,
  venueId: string,
  eventId: number,
  data: { reason?: string | null }
): Promise<EventRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<EventRow>(
    `/venues/${venueId}/events/${eventId}/cancel`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function deleteEvent(personToken: string, venueId: string, eventId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/events/${eventId}`, { method: "DELETE" }, personToken)
}

// ── Patrons API ────────────────────────────────────────────────

export interface PatronRow {
  id: number
  character_name: string
  world: string
  is_banned: boolean
  ban_reason: string | null
  banned_at: string | null
  banned_by_person_id: number | null
  created_at: string
}

export interface PatronSummary extends PatronRow {
  visits: number
  last_seen: string | null
}

export async function listPatrons(personToken: string, venueId: string): Promise<PatronSummary[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<PatronSummary[]>(`/venues/${venueId}/patrons`, {}, personToken)
}

export async function banPatron(
  personToken: string,
  venueId: string,
  patronId: number,
  reason: string
): Promise<PatronRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<PatronRow>(
    `/venues/${venueId}/patrons/${patronId}/ban`,
    { method: "PATCH", body: JSON.stringify({ reason }) },
    personToken
  )
}

export async function unbanPatron(personToken: string, venueId: string, patronId: number): Promise<PatronRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<PatronRow>(`/venues/${venueId}/patrons/${patronId}/ban`, { method: "DELETE" }, personToken)
}

export type PatronAction = "enter" | "leave" | "present"

export interface VisitLogData {
  character_name: string
  world: string
  action: PatronAction
  ts: string
}

export interface VisitLogged {
  id: number
  deduped: boolean
  action: PatronAction
  was_working: boolean
  event_id: number | null
}

export interface PatronLogRow {
  id: number
  character_name: string | null
  world: string | null
  action: PatronAction | "headcount"
  count_change: number | null
  event_id: number | null
  ts: string
  logged_at: string
  logged_by_person_id: number | null
  was_working: boolean
  working_person_id: number | null
  reclassified_at: string | null
  reclassified_by_person_id: number | null
  reclassify_reason: string | null
}

export interface PatronPresence {
  count: number
  present: { character_name: string; world: string; was_working: boolean; since: string }[]
}

export async function logPatronVisit(personToken: string, venueId: string, data: VisitLogData): Promise<VisitLogged> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<VisitLogged>(
    `/venues/${venueId}/patrons/visits`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function listPatronLogs(
  personToken: string,
  venueId: string,
  opts: {
    from?: string
    to?: string
    eventId?: number
    character?: string
    classification?: "staff" | "patron"
    before?: number
    limit?: number
  }
): Promise<PatronLogRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const params = new URLSearchParams()
  if (opts.from !== undefined) params.set("from", opts.from)
  if (opts.to !== undefined) params.set("to", opts.to)
  if (opts.eventId !== undefined) params.set("event_id", String(opts.eventId))
  if (opts.character !== undefined) params.set("character", opts.character)
  if (opts.classification !== undefined) params.set("classification", opts.classification)
  if (opts.before !== undefined) params.set("before", String(opts.before))
  if (opts.limit !== undefined) params.set("limit", String(opts.limit))
  return xvmFetch<PatronLogRow[]>(`/venues/${venueId}/patrons/logs?${params}`, {}, personToken)
}

export interface PatronLogSummary {
  event_id: number | null
  attendance: number
  entries: number
  exits: number
  peak_occupancy: number
}

export async function getPatronLogSummary(
  personToken: string,
  venueId: string,
  eventId: number
): Promise<PatronLogSummary> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<PatronLogSummary>(`/venues/${venueId}/patrons/logs/summary?event_id=${eventId}`, {}, personToken)
}

export interface VenueFollowers {
  count: number
  followers: { person_id: number; display_name: string; followed_at: string }[]
}

export async function getVenueFollowers(personToken: string, venueId: string, limit = 1): Promise<VenueFollowers> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<VenueFollowers>(`/venues/${venueId}/followers?limit=${limit}`, {}, personToken)
}

export interface FollowRow {
  venue_id: string
  slug: string
  name: string
  logo_url: string | null
  visible_to_operators: boolean
  created_at: string
}

// Newest first, 200 at most, deactivated venues already dropped.
export async function listMyFollows(personToken: string, limit = 200): Promise<FollowRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<FollowRow[]>(`/me/follows?limit=${limit}`, {}, personToken)
}

// An empty body leaves visible_to_operators as it was; the first follow is what rings the owners' bell.
export async function followVenue(personToken: string, venueId: string): Promise<FollowRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<FollowRow>(`/me/follows/${venueId}`, { method: "PUT", body: JSON.stringify({}) }, personToken)
}

export async function unfollowVenue(personToken: string, venueId: string): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/me/follows/${venueId}`, { method: "DELETE" }, personToken)
}

export type NotificationKind =
  | "follower.new"
  | "staff.joined"
  | "task.assigned"
  | "task.completed"
  | "shift.reminder"
  | "shift.claim_submitted"
  | "shift.claim_approved"
  | "shift.claim_rejected"
  | "venue.opened"
  | "venue.suspended"
  | "venue.suspension_lifted"
  | "support.session_opened"
  | "event.reminder"

// link is null for the kinds xvm-api emits on its own; the dashboard builds links from kind and venue_slug.
export interface NotificationRow {
  id: number
  kind: NotificationKind
  title: string
  body: string
  link: string | null
  read_at: string | null
  created_at: string
  venue_id: string | null
  venue_slug: string | null
  target_type: string | null
  target_id: number | null
}

export interface NotificationInbox {
  notifications: NotificationRow[]
  unread_count: number
}

// Newest first, 100 at most; unread_count covers the whole inbox, not just this page.
export async function listMyNotifications(personToken: string, limit = 30): Promise<NotificationInbox> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<NotificationInbox>(`/me/notifications?limit=${limit}`, {}, personToken)
}

// Without ids the whole inbox is marked read.
export async function markNotificationsRead(personToken: string, ids?: number[]): Promise<{ updated: number }> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<{ updated: number }>(
    "/me/notifications/read",
    { method: "PATCH", body: JSON.stringify({ ids: ids ?? null }) },
    personToken
  )
}

export interface ReclassifyData {
  log_ids: number[]
  was_working: boolean
  working_person_id: number | null
  reason?: string | null
}

export async function reclassifyPatronLogs(
  personToken: string,
  venueId: string,
  data: ReclassifyData
): Promise<{ updated: number }> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<{ updated: number }>(
    `/venues/${venueId}/patrons/logs/reclassify`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function getPatronPresence(personToken: string, venueId: string): Promise<PatronPresence> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<PatronPresence>(`/venues/${venueId}/patrons/present`, {}, personToken)
}

export interface BannedRow {
  character_name: string
  world: string
  ban_reason: string | null
}

export async function listBannedPatrons(personToken: string, venueId: string): Promise<BannedRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<BannedRow[]>(`/venues/${venueId}/patrons/banned`, {}, personToken)
}

export async function banPatronByName(
  personToken: string,
  venueId: string,
  characterName: string,
  world: string,
  reason: string
): Promise<PatronRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<PatronRow>(
    `/venues/${venueId}/patrons/bans`,
    { method: "POST", body: JSON.stringify({ character_name: characterName, world, reason }) },
    personToken
  )
}

// ── Contests API ───────────────────────────────────────────────
//
// discord_user_id is xvm-api's Snowflake type, serialized as a JSON string -
// never parse it to a JS number, real Discord ids exceed Number.MAX_SAFE_INTEGER.

export interface GiveawayRow {
  id: number
  name: string | null
  description: string | null
  prize: string | null
  thumbnail_url: string | null
  color: number | null
  emoji: string | null
  end_at: string | null
  num_winners: number
  auto_notify: boolean
  entry_count: number
  rolled_at: string | null
  rolled_by_person_id: number | null
  created_at: string
}

export interface GiveawayCreate {
  name?: string | null
  description?: string | null
  prize?: string | null
  color?: number | null
  emoji?: string | null
  end_at?: string | null
  num_winners?: number
  auto_notify?: boolean
}

export interface GiveawayUpdate {
  name?: string | null
  description?: string | null
  prize?: string | null
  color?: number | null
  emoji?: string | null
  end_at?: string | null
  num_winners?: number | null
  auto_notify?: boolean | null
}

export interface EntryRow {
  discord_user_id: string
  quantity: number
  entered_at: string
  won_at: string | null
  winner_rank: number | null
}

export interface Winner {
  discord_user_id: string
  winner_rank: number
}

export interface GiveawayRoll {
  winners: Winner[]
}

export async function listGiveaways(
  personToken: string,
  venueId: string,
  options: { includeRolled?: boolean; limit?: number } = {}
): Promise<GiveawayRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const params = new URLSearchParams()
  if (options.includeRolled) params.set("include_rolled", "true")
  if (options.limit !== undefined) params.set("limit", String(options.limit))
  const query = params.toString() ? `?${params}` : ""
  return xvmFetch<GiveawayRow[]>(`/venues/${venueId}/giveaways${query}`, {}, personToken)
}

export async function createGiveaway(personToken: string, venueId: string, data: GiveawayCreate): Promise<GiveawayRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<GiveawayRow>(`/venues/${venueId}/giveaways`, { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function updateGiveaway(
  personToken: string,
  venueId: string,
  giveawayId: number,
  data: GiveawayUpdate
): Promise<GiveawayRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<GiveawayRow>(
    `/venues/${venueId}/giveaways/${giveawayId}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function deleteGiveaway(personToken: string, venueId: string, giveawayId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/giveaways/${giveawayId}`, { method: "DELETE" }, personToken)
}

export async function listGiveawayEntries(personToken: string, venueId: string, giveawayId: number): Promise<EntryRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<EntryRow[]>(`/venues/${venueId}/giveaways/${giveawayId}/entries`, {}, personToken)
}

export async function rollGiveaway(
  personToken: string,
  venueId: string,
  giveawayId: number,
  options: { reroll?: boolean } = {}
): Promise<GiveawayRoll> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const query = options.reroll ? "?reroll=true" : ""
  return xvmFetch<GiveawayRoll>(`/venues/${venueId}/giveaways/${giveawayId}/roll${query}`, { method: "POST" }, personToken)
}

export async function postGiveaway(
  personToken: string,
  venueId: string,
  giveawayId: number,
  data: { channel_id: string }
): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(
    `/venues/${venueId}/giveaways/${giveawayId}/posts`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export interface RaffleRow {
  id: number
  name: string | null
  cost_per_ticket: number
  winner_basis_points: number
  num_winners: number
  auto_notify: boolean
  entry_count: number
  ticket_count: number
  pot: number
  rolled_at: string | null
  rolled_by_person_id: number | null
  created_at: string
}

export interface RaffleCreate {
  name?: string | null
  cost_per_ticket?: number
  winner_basis_points?: number
  num_winners?: number
  auto_notify?: boolean
}

export interface RaffleUpdate {
  name?: string | null
  cost_per_ticket?: number | null
  winner_basis_points?: number | null
  num_winners?: number | null
  auto_notify?: boolean | null
}

export interface TicketCredit {
  quantity?: number
}

export interface RaffleRoll {
  winners: Winner[]
  ticket_count: number
  pot: number
  winners_take: number
  venue_take: number
}

export async function listRaffles(
  personToken: string,
  venueId: string,
  options: { includeRolled?: boolean; limit?: number } = {}
): Promise<RaffleRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const params = new URLSearchParams()
  if (options.includeRolled) params.set("include_rolled", "true")
  if (options.limit !== undefined) params.set("limit", String(options.limit))
  const query = params.toString() ? `?${params}` : ""
  return xvmFetch<RaffleRow[]>(`/venues/${venueId}/raffles${query}`, {}, personToken)
}

export async function createRaffle(personToken: string, venueId: string, data: RaffleCreate): Promise<RaffleRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<RaffleRow>(`/venues/${venueId}/raffles`, { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function updateRaffle(
  personToken: string,
  venueId: string,
  raffleId: number,
  data: RaffleUpdate
): Promise<RaffleRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<RaffleRow>(
    `/venues/${venueId}/raffles/${raffleId}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function deleteRaffle(personToken: string, venueId: string, raffleId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/raffles/${raffleId}`, { method: "DELETE" }, personToken)
}

export async function listRaffleEntries(personToken: string, venueId: string, raffleId: number): Promise<EntryRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<EntryRow[]>(`/venues/${venueId}/raffles/${raffleId}/entries`, {}, personToken)
}

export async function creditTickets(
  personToken: string,
  venueId: string,
  raffleId: number,
  discordUserId: string,
  data: TicketCredit
): Promise<EntryRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<EntryRow>(
    `/venues/${venueId}/raffles/${raffleId}/entries/${discordUserId}`,
    { method: "PUT", body: JSON.stringify(data) },
    personToken
  )
}

export async function refundTickets(
  personToken: string,
  venueId: string,
  raffleId: number,
  discordUserId: string
): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(
    `/venues/${venueId}/raffles/${raffleId}/entries/${discordUserId}`,
    { method: "DELETE" },
    personToken
  )
}

export async function rollRaffle(
  personToken: string,
  venueId: string,
  raffleId: number,
  options: { reroll?: boolean } = {}
): Promise<RaffleRoll> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const query = options.reroll ? "?reroll=true" : ""
  return xvmFetch<RaffleRoll>(`/venues/${venueId}/raffles/${raffleId}/roll${query}`, { method: "POST" }, personToken)
}

export async function postRaffle(
  personToken: string,
  venueId: string,
  raffleId: number,
  data: { channel_id: string }
): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(
    `/venues/${venueId}/raffles/${raffleId}/posts`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

// ── Auto-reactor ───────────────────────────────────────────────

export interface AutoReactorRuleRow {
  id: number
  channel_id: string | null
  keyword: string | null
  role_id: string | null
  emoji: string
  created_at: string
}

export interface AutoReactorRuleCreate {
  channel_id?: string | null
  keyword?: string | null
  role_id?: string | null
  emoji: string
}

export interface AutoReactorRuleUpdate {
  channel_id?: string | null
  keyword?: string | null
  role_id?: string | null
  emoji?: string
}

export interface ModuleRow {
  module: string
  enabled: boolean
}

export async function listAutoReactorRules(personToken: string, venueId: string): Promise<AutoReactorRuleRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<AutoReactorRuleRow[]>(`/venues/${venueId}/auto-reactor-rules`, {}, personToken)
}

export async function createAutoReactorRule(
  personToken: string,
  venueId: string,
  data: AutoReactorRuleCreate
): Promise<AutoReactorRuleRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<AutoReactorRuleRow>(
    `/venues/${venueId}/auto-reactor-rules`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function updateAutoReactorRule(
  personToken: string,
  venueId: string,
  ruleId: number,
  data: AutoReactorRuleUpdate
): Promise<AutoReactorRuleRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<AutoReactorRuleRow>(
    `/venues/${venueId}/auto-reactor-rules/${ruleId}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function deleteAutoReactorRule(personToken: string, venueId: string, ruleId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/auto-reactor-rules/${ruleId}`, { method: "DELETE" }, personToken)
}

export interface TrackedStreamRow {
  id: number
  twitch_username: string
  twitch_user_id: string | null
  channel_id: string
  role_id: string | null
  live_since: string | null
  resolution_failed_at: string | null
  is_live: boolean
  created_at: string
  updated_at: string
}

export interface TrackedStreamCreate {
  twitch_username: string
  channel_id: string
  role_id?: string | null
}

export interface TrackedStreamUpdate {
  channel_id?: string
  role_id?: string | null
}

export async function listTrackedStreams(personToken: string, venueId: string): Promise<TrackedStreamRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TrackedStreamRow[]>(`/venues/${venueId}/tracked-streams`, {}, personToken)
}

export async function createTrackedStream(
  personToken: string,
  venueId: string,
  data: TrackedStreamCreate
): Promise<TrackedStreamRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TrackedStreamRow>(
    `/venues/${venueId}/tracked-streams`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function updateTrackedStream(
  personToken: string,
  venueId: string,
  streamId: number,
  data: TrackedStreamUpdate
): Promise<TrackedStreamRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TrackedStreamRow>(
    `/venues/${venueId}/tracked-streams/${streamId}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function deleteTrackedStream(personToken: string, venueId: string, streamId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/tracked-streams/${streamId}`, { method: "DELETE" }, personToken)
}

export interface AuditLogSettingsRow {
  channel_id: string | null
}

export interface AuditLogEventRow {
  event_key: string
  enabled: boolean
  color: number | null
}

export async function getAuditLogSettings(personToken: string, venueId: string): Promise<AuditLogSettingsRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<AuditLogSettingsRow>(`/venues/${venueId}/audit-log/settings`, {}, personToken)
}

export async function setAuditLogChannel(
  personToken: string,
  venueId: string,
  channelId: string | null
): Promise<AuditLogSettingsRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<AuditLogSettingsRow>(
    `/venues/${venueId}/audit-log/settings`,
    { method: "PUT", body: JSON.stringify({ channel_id: channelId }) },
    personToken
  )
}

export async function listAuditLogEvents(personToken: string, venueId: string): Promise<AuditLogEventRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<AuditLogEventRow[]>(`/venues/${venueId}/audit-log/events`, {}, personToken)
}

export async function configureAuditLogEvent(
  personToken: string,
  venueId: string,
  eventKey: string,
  color: number | null
): Promise<AuditLogEventRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<AuditLogEventRow>(
    `/venues/${venueId}/audit-log/events/${eventKey}`,
    { method: "PUT", body: JSON.stringify({ enabled: true, color }) },
    personToken
  )
}

export async function stopAuditLogEvent(personToken: string, venueId: string, eventKey: string): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/audit-log/events/${eventKey}`, { method: "DELETE" }, personToken)
}

export interface QuoteBoardSettingsRow {
  board_channel_id: string | null
  emoji: string
  reaction_threshold: number
  allow_nsfw_sources: boolean
  blacklisted_channel_ids: string[]
}

export interface QuoteBoardSettingsUpdate {
  board_channel_id?: string | null
  emoji?: string
  reaction_threshold?: number
  allow_nsfw_sources?: boolean
  blacklisted_channel_ids?: string[]
}

export interface QuoteRow {
  id: number
  source_channel_id: string
  source_message_id: string
  author_id: string
  quoted_by: string
  content: string
  attachment_url: string | null
  attachment_spoiler: boolean
  created_at: string
}

export async function getQuoteBoardSettings(personToken: string, venueId: string): Promise<QuoteBoardSettingsRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<QuoteBoardSettingsRow>(`/venues/${venueId}/quote-board/settings`, {}, personToken)
}

export async function updateQuoteBoardSettings(
  personToken: string,
  venueId: string,
  data: QuoteBoardSettingsUpdate
): Promise<QuoteBoardSettingsRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<QuoteBoardSettingsRow>(
    `/venues/${venueId}/quote-board/settings`,
    { method: "PUT", body: JSON.stringify(data) },
    personToken
  )
}

export async function listQuotes(
  personToken: string,
  venueId: string,
  options: { limit?: number; beforeId?: number } = {}
): Promise<QuoteRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const query = new URLSearchParams()
  if (options.limit !== undefined) query.set("limit", String(options.limit))
  if (options.beforeId !== undefined) query.set("before_id", String(options.beforeId))
  const qs = query.toString()
  return xvmFetch<QuoteRow[]>(`/venues/${venueId}/quote-board/quotes${qs ? `?${qs}` : ""}`, {}, personToken)
}

export async function deleteQuote(personToken: string, venueId: string, quoteId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/quote-board/quotes/${quoteId}`, { method: "DELETE" }, personToken)
}

export interface ActivityRow {
  id: number
  actor_person_id: number | null
  actor_name: string | null
  module: string
  action: string
  target_type: string | null
  target_id: number | null
  target_label: string | null
  summary: string | null
  source: string
  created_at: string
}

export interface ActivityQuery {
  module?: string
  actorPersonId?: number
  from?: string
  to?: string
  limit?: number
}

export async function listActivity(personToken: string, venueId: string, query: ActivityQuery = {}): Promise<ActivityRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const search = new URLSearchParams()
  if (query.module !== undefined) search.set("module", query.module)
  if (query.actorPersonId !== undefined) search.set("actor_person_id", String(query.actorPersonId))
  if (query.from !== undefined) search.set("from", query.from)
  if (query.to !== undefined) search.set("to", query.to)
  if (query.limit !== undefined) search.set("limit", String(query.limit))
  const qs = search.toString()
  return xvmFetch<ActivityRow[]>(`/venues/${venueId}/activity${qs ? `?${qs}` : ""}`, {}, personToken)
}

export interface EmbedFieldRow {
  id: number
  name: string
  value: string
  inline: boolean
  sort_order: number
}

export interface EmbedRow {
  id: number
  name: string
  title: string | null
  description: string | null
  color: number | null
  url: string | null
  timestamp_at: string | null
  header_text: string | null
  header_icon_url: string | null
  header_url: string | null
  footer_text: string | null
  footer_icon_url: string | null
  thumbnail_url: string | null
  image_url: string | null
  fields: EmbedFieldRow[]
  created_at: string
  updated_at: string
}

export interface EmbedWrite {
  name: string
  title: string | null
  description: string | null
  color: number | null
  url: string | null
  timestamp_at: string | null
  header_text: string | null
  header_icon_url: string | null
  header_url: string | null
  footer_text: string | null
  footer_icon_url: string | null
  thumbnail_url: string | null
  image_url: string | null
  fields: { name: string; value: string; inline: boolean }[]
}

export interface EmbedPostRow {
  channel_id: string
  message_id: string | null
  posted_at: string | null
}

export async function createEmbed(personToken: string, venueId: string, data: EmbedWrite): Promise<EmbedRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<EmbedRow>(`/venues/${venueId}/embeds`, { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function updateEmbed(
  personToken: string,
  venueId: string,
  embedId: number,
  data: EmbedWrite
): Promise<EmbedRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<EmbedRow>(
    `/venues/${venueId}/embeds/${embedId}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function deleteEmbed(personToken: string, venueId: string, embedId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/embeds/${embedId}`, { method: "DELETE" }, personToken)
}

export async function listEmbeds(personToken: string, venueId: string): Promise<EmbedRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<EmbedRow[]>(`/venues/${venueId}/embeds`, {}, personToken)
}

export async function listEmbedPosts(personToken: string, venueId: string, embedId: number): Promise<EmbedPostRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<EmbedPostRow[]>(`/venues/${venueId}/embeds/${embedId}/posts`, {}, personToken)
}

export async function postEmbed(personToken: string, venueId: string, embedId: number, channelId: string): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(
    `/venues/${venueId}/embeds/${embedId}/posts`,
    { method: "POST", body: JSON.stringify({ channel_id: channelId }) },
    personToken
  )
}

export type StickyImageSlot = "header_icon" | "footer_icon" | "thumbnail" | "image"

export interface StickyRow {
  id: number
  channel_id: string
  enabled: boolean
  title: string | null
  description: string | null
  color: number | null
  url: string | null
  timestamp_at: string | null
  header_text: string | null
  header_url: string | null
  footer_text: string | null
  header_icon_url: string | null
  footer_icon_url: string | null
  thumbnail_url: string | null
  image_url: string | null
  created_at: string
  updated_at: string
}

export interface StickyCreateData {
  channel_id: string
  enabled?: boolean
  title?: string | null
  description?: string | null
  color?: number | null
  url?: string | null
  timestamp_at?: string | null
  header_text?: string | null
  header_url?: string | null
  footer_text?: string | null
}

export interface StickyUpdateData {
  channel_id?: string | null
  enabled?: boolean | null
  title?: string | null
  description?: string | null
  color?: number | null
  url?: string | null
  timestamp_at?: string | null
  header_text?: string | null
  header_url?: string | null
  footer_text?: string | null
}

export async function listStickies(personToken: string, venueId: string): Promise<StickyRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<StickyRow[]>(`/venues/${venueId}/sticky-messages`, {}, personToken)
}

export async function createSticky(personToken: string, venueId: string, data: StickyCreateData): Promise<StickyRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<StickyRow>(`/venues/${venueId}/sticky-messages`, { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function updateSticky(
  personToken: string,
  venueId: string,
  stickyId: number,
  data: StickyUpdateData
): Promise<StickyRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<StickyRow>(
    `/venues/${venueId}/sticky-messages/${stickyId}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function deleteSticky(personToken: string, venueId: string, stickyId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/sticky-messages/${stickyId}`, { method: "DELETE" }, personToken)
}

export async function setStickyImage(
  personToken: string,
  venueId: string,
  stickyId: number,
  image: StickyImageSlot,
  file: File | Blob
): Promise<StickyRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const form = new FormData()
  form.append("file", file)
  return xvmFetch<StickyRow>(`/venues/${venueId}/sticky-messages/${stickyId}/images/${image}`, { method: "PUT", body: form }, personToken)
}

export async function clearStickyImage(
  personToken: string,
  venueId: string,
  stickyId: number,
  image: StickyImageSlot
): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/sticky-messages/${stickyId}/images/${image}`, { method: "DELETE" }, personToken)
}

export type LevelingSource =
  | "patron.visit"
  | "shift.completed"
  | "transaction.logged"
  | "event.attended"
  | "discord.message"
  | "discord.voice"
  | "manual"

export interface LevelingSettings {
  xp_name: string
  curve_quadratic: number
  curve_linear: number
  announcement_channel_id: string | null
  excluded_channel_ids: string[]
  excluded_role_ids: string[]
  voice_needs_company: boolean
}

export type LevelingSettingsUpdate = Partial<LevelingSettings>

export interface LevelingRuleRow {
  id: number
  source_key: LevelingSource
  xp_amount: number
  cooldown_seconds: number
  enabled: boolean
}

export interface LevelingRuleCreate {
  source_key: LevelingSource
  xp_amount: number
  cooldown_seconds?: number
  enabled?: boolean
}

export interface LevelingRuleUpdate {
  xp_amount?: number
  cooldown_seconds?: number
  enabled?: boolean
}

export interface LevelingTierRow {
  id: number
  name: string
  min_level: number
  color: number | null
  icon: string | null
  discord_role_id: string | null
}

export interface LevelingTierCreate {
  name: string
  min_level: number
  color?: number | null
  icon?: string | null
  discord_role_id?: string | null
}

export type LevelingTierUpdate = Partial<LevelingTierCreate>

export interface LevelingStanding {
  person_id: number
  name: string
  discord_user_id: string | null
  total_xp: number
  level: number
  xp_into_level: number
  xp_for_next_level: number
  tier: LevelingTierRow | null
  updated_at: string
}

export interface LevelingAwardRow {
  id: number
  source_key: LevelingSource
  xp_amount: number
  note: string | null
  awarded_at: string
}

export interface LevelingManualAward {
  person_id: number
  amount: number
  note?: string | null
}

export interface LevelingAwardResult {
  granted: boolean
  leveled_up: boolean
  previous_level: number
  xp_amount: number
  standing: LevelingStanding
}

export async function grantLevelingXp(personToken: string, venueId: string, data: LevelingManualAward): Promise<LevelingAwardResult> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<LevelingAwardResult>(`/venues/${venueId}/leveling/awards`, { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function getLevelingSettings(personToken: string, venueId: string): Promise<LevelingSettings> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<LevelingSettings>(`/venues/${venueId}/leveling/settings`, {}, personToken)
}

export async function updateLevelingSettings(
  personToken: string,
  venueId: string,
  data: LevelingSettingsUpdate
): Promise<LevelingSettings> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<LevelingSettings>(
    `/venues/${venueId}/leveling/settings`,
    { method: "PUT", body: JSON.stringify(data) },
    personToken
  )
}

export async function listLevelingRules(personToken: string, venueId: string): Promise<LevelingRuleRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<LevelingRuleRow[]>(`/venues/${venueId}/leveling/rules`, {}, personToken)
}

export async function createLevelingRule(
  personToken: string,
  venueId: string,
  data: LevelingRuleCreate
): Promise<LevelingRuleRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<LevelingRuleRow>(
    `/venues/${venueId}/leveling/rules`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function updateLevelingRule(
  personToken: string,
  venueId: string,
  ruleId: number,
  data: LevelingRuleUpdate
): Promise<LevelingRuleRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<LevelingRuleRow>(
    `/venues/${venueId}/leveling/rules/${ruleId}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function deleteLevelingRule(personToken: string, venueId: string, ruleId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/leveling/rules/${ruleId}`, { method: "DELETE" }, personToken)
}

export async function listLevelingTiers(personToken: string, venueId: string): Promise<LevelingTierRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<LevelingTierRow[]>(`/venues/${venueId}/leveling/tiers`, {}, personToken)
}

export async function createLevelingTier(
  personToken: string,
  venueId: string,
  data: LevelingTierCreate
): Promise<LevelingTierRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<LevelingTierRow>(
    `/venues/${venueId}/leveling/tiers`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function updateLevelingTier(
  personToken: string,
  venueId: string,
  tierId: number,
  data: LevelingTierUpdate
): Promise<LevelingTierRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<LevelingTierRow>(
    `/venues/${venueId}/leveling/tiers/${tierId}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function deleteLevelingTier(personToken: string, venueId: string, tierId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/leveling/tiers/${tierId}`, { method: "DELETE" }, personToken)
}

export async function getLevelingLeaderboard(
  personToken: string,
  venueId: string,
  limit = 200
): Promise<LevelingStanding[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<LevelingStanding[]>(`/venues/${venueId}/leveling/leaderboard?limit=${limit}`, {}, personToken)
}

export async function listLevelingAwards(
  personToken: string,
  venueId: string,
  personId: number,
  limit = 50
): Promise<LevelingAwardRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<LevelingAwardRow[]>(
    `/venues/${venueId}/leveling/members/${personId}/awards?limit=${limit}`,
    {},
    personToken
  )
}

export type FormQuestionType = "short_text" | "long_text" | "single_select" | "multi_select"

export interface FormQuestionRow {
  id: number
  prompt: string
  question_type: FormQuestionType
  required: boolean
  sort_order: number
  options: string[]
}

export interface FormRow {
  id: number
  name: string
  description: string | null
  pre_prompt: string | null
  post_prompt: string | null
  color: number | null
  button_label: string
  button_emoji: string | null
  allow_multiple_responses: boolean
  response_channel_id: string | null
  thumbnail_url?: string | null
  questions: FormQuestionRow[]
  created_at: string
  updated_at: string
}

export interface FormCreate {
  name: string
}

export interface FormUpdate {
  name?: string | null
  description?: string | null
  pre_prompt?: string | null
  post_prompt?: string | null
  color?: number | null
  button_label?: string | null
  button_emoji?: string | null
  allow_multiple_responses?: boolean | null
  response_channel_id?: string | null
}

export interface QuestionCreate {
  prompt: string
  question_type?: FormQuestionType
  required?: boolean
}

export interface QuestionUpdate {
  prompt?: string | null
  question_type?: FormQuestionType | null
  required?: boolean | null
  sort_order?: number | null
  options?: string[] | null
}

export interface FormPostRow {
  channel_id: string
  message_id: string | null
  posted_at: string | null
}

export interface FormResponseRow {
  id: number
  form_id: number
  discord_user_id: string
  submitted_at: string | null
  answers: Array<Record<string, unknown>>
  created_at: string
  updated_at: string
}

export async function listForms(personToken: string, venueId: string): Promise<FormRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<FormRow[]>(`/venues/${venueId}/forms`, {}, personToken)
}

export async function createForm(personToken: string, venueId: string, data: FormCreate): Promise<FormRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<FormRow>(`/venues/${venueId}/forms`, { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function updateForm(personToken: string, venueId: string, formId: number, data: FormUpdate): Promise<FormRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<FormRow>(`/venues/${venueId}/forms/${formId}`, { method: "PATCH", body: JSON.stringify(data) }, personToken)
}

export async function deleteForm(personToken: string, venueId: string, formId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/forms/${formId}`, { method: "DELETE" }, personToken)
}

export async function setFormThumbnail(personToken: string, venueId: string, formId: number, file: File | Blob): Promise<FormRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const form = new FormData()
  form.append("file", file)
  return xvmFetch<FormRow>(`/venues/${venueId}/forms/${formId}/thumbnail`, { method: "PUT", body: form }, personToken)
}

export async function clearFormThumbnail(personToken: string, venueId: string, formId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/forms/${formId}/thumbnail`, { method: "DELETE" }, personToken)
}

export async function createFormQuestion(
  personToken: string,
  venueId: string,
  formId: number,
  data: QuestionCreate
): Promise<FormQuestionRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<FormQuestionRow>(
    `/venues/${venueId}/forms/${formId}/questions`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function updateFormQuestion(
  personToken: string,
  venueId: string,
  formId: number,
  questionId: number,
  data: QuestionUpdate
): Promise<FormQuestionRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<FormQuestionRow>(
    `/venues/${venueId}/forms/${formId}/questions/${questionId}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function deleteFormQuestion(personToken: string, venueId: string, formId: number, questionId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/forms/${formId}/questions/${questionId}`, { method: "DELETE" }, personToken)
}

export async function listFormPosts(personToken: string, venueId: string, formId: number): Promise<FormPostRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<FormPostRow[]>(`/venues/${venueId}/forms/${formId}/posts`, {}, personToken)
}

export async function postForm(personToken: string, venueId: string, formId: number, data: { channel_id: string }): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/forms/${formId}/posts`, { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function listFormResponses(
  personToken: string,
  venueId: string,
  formId: number,
  options: { limit?: number; beforeId?: number } = {}
): Promise<FormResponseRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const query = new URLSearchParams()
  if (options.limit !== undefined) query.set("limit", String(options.limit))
  if (options.beforeId !== undefined) query.set("before_id", String(options.beforeId))
  const qs = query.size > 0 ? `?${query}` : ""
  return xvmFetch<FormResponseRow[]>(`/venues/${venueId}/forms/${formId}/responses${qs}`, {}, personToken)
}

export type ProfileStatus = "draft" | "pending" | "approved" | "rejected"

export interface ProfileImageRow {
  id: number
  image_url: string
  caption: string | null
  sort_order: number
}

export interface ProfileRow {
  id: number
  person_id: number
  owner_discord_id?: string | null
  character_name: string
  status: ProfileStatus
  is_primary: boolean
  color: number | null
  jobs: string | null
  rates: string | null
  data_center: string | null
  world: string | null
  gender: string | null
  gender_custom: string | null
  pronouns: string | null
  pronouns_custom: string | null
  race: string | null
  race_custom: string | null
  clan: string | null
  clan_custom: string | null
  orientation: string | null
  orientation_custom: string | null
  height: string | null
  age: string | null
  pairing_code: string | null
  pairing_code_type: string | null
  pairing_code_type_custom: string | null
  likes: string | null
  dislikes: string | null
  personality: string | null
  about_me: string | null
  thumbnail_url: string | null
  main_image_url: string | null
  images: ProfileImageRow[]
  submitted_at: string | null
  reviewed_at: string | null
  reviewed_by_person_id: number | null
  rejection_reason: string | null
  created_at: string
  updated_at: string
}

export interface ProfileCreate {
  character_name: string
}

export type ProfileUpdate = Partial<Omit<ProfileRow, "id" | "person_id" | "owner_discord_id" | "status" | "is_primary" | "thumbnail_url" | "main_image_url" | "images" | "submitted_at" | "reviewed_at" | "reviewed_by_person_id" | "rejection_reason" | "created_at" | "updated_at">>

export interface ProfileReject {
  reason: string
}

export interface ProfileImageUpdate {
  caption?: string | null
  sort_order?: number | null
}

export interface ProfilePostRow {
  channel_id: string
  message_id: string | null
  posted_at: string | null
}

export interface ProfileSettings {
  approval_required: boolean
}

export async function listProfiles(
  personToken: string,
  venueId: string,
  filter: { mine?: boolean; pending?: boolean } = {}
): Promise<ProfileRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const query = new URLSearchParams()
  if (filter.mine) query.set("mine", "true")
  if (filter.pending) query.set("pending", "true")
  const qs = query.size > 0 ? `?${query}` : ""
  return xvmFetch<ProfileRow[]>(`/venues/${venueId}/profiles${qs}`, {}, personToken)
}

export async function createProfile(personToken: string, venueId: string, data: ProfileCreate): Promise<ProfileRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ProfileRow>(`/venues/${venueId}/profiles`, { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function updateProfile(personToken: string, venueId: string, profileId: number, data: ProfileUpdate): Promise<ProfileRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ProfileRow>(`/venues/${venueId}/profiles/${profileId}`, { method: "PATCH", body: JSON.stringify(data) }, personToken)
}

export async function deleteProfile(personToken: string, venueId: string, profileId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/profiles/${profileId}`, { method: "DELETE" }, personToken)
}

export type ProfileAction = "primary" | "submit" | "approve"

export async function profileAction(personToken: string, venueId: string, profileId: number, action: ProfileAction): Promise<ProfileRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ProfileRow>(
    `/venues/${venueId}/profiles/${profileId}/${action}`,
    { method: action === "primary" ? "PUT" : "POST" },
    personToken
  )
}

export async function rejectProfile(personToken: string, venueId: string, profileId: number, data: ProfileReject): Promise<ProfileRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ProfileRow>(`/venues/${venueId}/profiles/${profileId}/reject`, { method: "POST", body: JSON.stringify(data) }, personToken)
}

export type ProfileImageSlot = "thumbnail" | "main-image"

export async function setProfileImage(
  personToken: string,
  venueId: string,
  profileId: number,
  slot: ProfileImageSlot,
  file: File | Blob
): Promise<ProfileRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const form = new FormData()
  form.append("file", file)
  return xvmFetch<ProfileRow>(`/venues/${venueId}/profiles/${profileId}/${slot}`, { method: "PUT", body: form }, personToken)
}

export async function clearProfileImage(personToken: string, venueId: string, profileId: number, slot: ProfileImageSlot): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/profiles/${profileId}/${slot}`, { method: "DELETE" }, personToken)
}

export async function addProfileGalleryImage(personToken: string, venueId: string, profileId: number, file: File | Blob): Promise<ProfileImageRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const form = new FormData()
  form.append("file", file)
  return xvmFetch<ProfileImageRow>(`/venues/${venueId}/profiles/${profileId}/images`, { method: "POST", body: form }, personToken)
}

export async function updateProfileGalleryImage(
  personToken: string,
  venueId: string,
  profileId: number,
  imageId: number,
  data: ProfileImageUpdate
): Promise<ProfileImageRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ProfileImageRow>(
    `/venues/${venueId}/profiles/${profileId}/images/${imageId}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function deleteProfileGalleryImage(personToken: string, venueId: string, profileId: number, imageId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/profiles/${profileId}/images/${imageId}`, { method: "DELETE" }, personToken)
}

export async function listProfilePosts(personToken: string, venueId: string, profileId: number): Promise<ProfilePostRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ProfilePostRow[]>(`/venues/${venueId}/profiles/${profileId}/posts`, {}, personToken)
}

export async function postProfile(personToken: string, venueId: string, profileId: number, data: { channel_id: string }): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/profiles/${profileId}/posts`, { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function takeDownProfile(personToken: string, venueId: string, profileId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/profiles/${profileId}/posts`, { method: "DELETE" }, personToken)
}

export async function getProfileSettings(personToken: string, venueId: string): Promise<ProfileSettings> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ProfileSettings>(`/venues/${venueId}/profile-settings`, {}, personToken)
}

export async function updateProfileSettings(personToken: string, venueId: string, data: ProfileSettings): Promise<ProfileSettings> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ProfileSettings>(`/venues/${venueId}/profile-settings`, { method: "PUT", body: JSON.stringify(data) }, personToken)
}

export type PerkRepeatability = "once" | "weekly" | "monthly" | "unlimited"
export type VipPostKind = "perks" | "roster"

export interface PersonRow {
  id: number
  display_name: string
}

export interface DiscordPersonResolve {
  discord_user_id: string
  display_name: string
}

export interface VipPerkRow {
  id: number
  tier_id: number
  name: string
  description: string | null
  repeatability: PerkRepeatability
  sort_order: number
}

export interface VipTierRow {
  id: number
  name: string
  description: string | null
  cost: number
  color: number | null
  discord_role_id: string | null
  sort_order: number
  perks: VipPerkRow[]
}

export interface VipTierCreate {
  name: string
  description?: string | null
  cost?: number
  color?: number | null
  discord_role_id?: string | null
  sort_order?: number
}

export type VipTierUpdate = Partial<VipTierCreate>

export interface VipPerkCreate {
  name: string
  description?: string | null
  repeatability?: PerkRepeatability
  sort_order?: number
}

export type VipPerkUpdate = Partial<VipPerkCreate>

export interface VipRow {
  id: number
  person_id: number
  person_name: string
  tier_id: number | null
  tier_name: string
  started_at: string
  expires_at: string | null
  ended_at: string | null
  ended_reason: string | null
  granted_by_person_id: number | null
  notes: string | null
  is_active: boolean
}

export interface VipGrant {
  person_id: number
  tier_id: number
  expires_at?: string | null
  notes?: string | null
}

export interface VipUpdate {
  expires_at?: string | null
  notes?: string | null
}

export interface VipReassign {
  tier_id: number
}

export interface VipPerkStanding {
  perk: VipPerkRow
  redeemable: boolean
  free_at: string | null
}

export interface VipRedemptionRow {
  id: number
  membership_id: number
  perk_id: number | null
  perk_name: string
  note: string | null
  redeemed_at: string
  fulfilled_at: string | null
  fulfilled_by_person_id: number | null
}

export interface VipRedeemCreate {
  perk_id: number
  note?: string | null
}

export interface VipSettings {
  warning_days?: number | null
}

export interface VipSettingsUpdate {
  warning_days?: number | null
}

export interface VipPostRow {
  kind: VipPostKind
  channel_id: string
  message_id: string | null
  posted_at: string | null
}

export interface VipPostCreate {
  kind: VipPostKind
  channel_id: string
}

export async function resolveDiscordPerson(personToken: string, venueId: string, data: DiscordPersonResolve): Promise<PersonRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<PersonRow>(`/venues/${venueId}/people/resolve`, { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function listVipTiers(personToken: string, venueId: string): Promise<VipTierRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<VipTierRow[]>(`/venues/${venueId}/vips/tiers`, {}, personToken)
}

export async function createVipTier(personToken: string, venueId: string, data: VipTierCreate): Promise<VipTierRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<VipTierRow>(`/venues/${venueId}/vips/tiers`, { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function updateVipTier(personToken: string, venueId: string, tierId: number, data: VipTierUpdate): Promise<VipTierRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<VipTierRow>(`/venues/${venueId}/vips/tiers/${tierId}`, { method: "PATCH", body: JSON.stringify(data) }, personToken)
}

export async function deleteVipTier(personToken: string, venueId: string, tierId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/vips/tiers/${tierId}`, { method: "DELETE" }, personToken)
}

export async function createVipPerk(personToken: string, venueId: string, tierId: number, data: VipPerkCreate): Promise<VipPerkRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<VipPerkRow>(`/venues/${venueId}/vips/tiers/${tierId}/perks`, { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function updateVipPerk(personToken: string, venueId: string, perkId: number, data: VipPerkUpdate): Promise<VipPerkRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<VipPerkRow>(`/venues/${venueId}/vips/perks/${perkId}`, { method: "PATCH", body: JSON.stringify(data) }, personToken)
}

export async function deleteVipPerk(personToken: string, venueId: string, perkId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/vips/perks/${perkId}`, { method: "DELETE" }, personToken)
}

export async function listVips(personToken: string, venueId: string, options: { includeEnded?: boolean } = {}): Promise<VipRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const qs = options.includeEnded ? "?include_ended=true" : ""
  return xvmFetch<VipRow[]>(`/venues/${venueId}/vips${qs}`, {}, personToken)
}

export async function grantVip(personToken: string, venueId: string, data: VipGrant): Promise<VipRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<VipRow>(`/venues/${venueId}/vips`, { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function updateVip(personToken: string, venueId: string, vipId: number, data: VipUpdate): Promise<VipRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<VipRow>(`/venues/${venueId}/vips/${vipId}`, { method: "PATCH", body: JSON.stringify(data) }, personToken)
}

export async function reassignVip(personToken: string, venueId: string, vipId: number, data: VipReassign): Promise<VipRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<VipRow>(`/venues/${venueId}/vips/${vipId}/reassign`, { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function endVip(personToken: string, venueId: string, vipId: number): Promise<VipRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<VipRow>(`/venues/${venueId}/vips/${vipId}/end`, { method: "POST" }, personToken)
}

export async function listVipPerks(personToken: string, venueId: string, vipId: number): Promise<VipPerkStanding[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<VipPerkStanding[]>(`/venues/${venueId}/vips/${vipId}/perks`, {}, personToken)
}

export async function listVipRedemptions(personToken: string, venueId: string, vipId: number): Promise<VipRedemptionRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<VipRedemptionRow[]>(`/venues/${venueId}/vips/${vipId}/redemptions`, {}, personToken)
}

export async function redeemVipPerk(personToken: string, venueId: string, vipId: number, data: VipRedeemCreate): Promise<VipRedemptionRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<VipRedemptionRow>(`/venues/${venueId}/vips/${vipId}/redeem`, { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function fulfillVipRedemption(personToken: string, venueId: string, redemptionId: number): Promise<VipRedemptionRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<VipRedemptionRow>(`/venues/${venueId}/vips/redemptions/${redemptionId}/fulfill`, { method: "POST" }, personToken)
}

export async function getVipSettings(personToken: string, venueId: string): Promise<VipSettings> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<VipSettings>(`/venues/${venueId}/vips/settings`, {}, personToken)
}

export async function updateVipSettings(personToken: string, venueId: string, data: VipSettingsUpdate): Promise<VipSettings> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<VipSettings>(`/venues/${venueId}/vips/settings`, { method: "PUT", body: JSON.stringify(data) }, personToken)
}

export async function listVipPosts(personToken: string, venueId: string): Promise<VipPostRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<VipPostRow[]>(`/venues/${venueId}/vips/posts`, {}, personToken)
}

export async function createVipPost(personToken: string, venueId: string, data: VipPostCreate): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/vips/posts`, { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function deleteVipPost(personToken: string, venueId: string, kind: VipPostKind, channelId: string): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/vips/posts/${kind}/${channelId}`, { method: "DELETE" }, personToken)
}

export async function listModules(personToken: string, venueId: string): Promise<ModuleRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ModuleRow[]>(`/venues/${venueId}/modules`, {}, personToken)
}

export async function setModule(
  personToken: string,
  venueId: string,
  module: string,
  enabled: boolean
): Promise<ModuleRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ModuleRow>(
    `/venues/${venueId}/modules/${module}`,
    { method: "PUT", body: JSON.stringify({ enabled }) },
    personToken
  )
}

// ── Payroll API ────────────────────────────────────────────────

export type PaymentType = "fixed_salary" | "hourly" | "pot_share"

export interface PayrollEntryRow {
  id: number
  membership_id: number | null
  person_id: number
  payment_type: PaymentType
  base_rate_minor: number
  minutes_worked: number | null
  bonus_amount_minor: number | null
  total_amount_minor: number
  period_start: string
  period_end: string
  is_paid: boolean
  paid_at: string | null
  paid_by_person_id: number | null
  pot_distribution_id: number | null
  notes: string | null
  created_at: string
}

export interface PayrollEntryCreate {
  membership_id: number
  payment_type: "fixed_salary" | "hourly"
  base_rate_minor: number
  minutes_worked?: number | null
  bonus_amount_minor?: number | null
  period_start: string
  period_end: string
  notes?: string | null
}

export interface PayrollEntryUpdate {
  is_paid?: boolean
  notes?: string | null
}

export async function listPayroll(
  personToken: string,
  venueId: string,
  opts: { from: string; to: string; isPaid?: boolean; membershipId?: number }
): Promise<PayrollEntryRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const params = new URLSearchParams({ from: opts.from, to: opts.to })
  if (opts.isPaid !== undefined) params.set("is_paid", String(opts.isPaid))
  if (opts.membershipId !== undefined) params.set("membership_id", String(opts.membershipId))
  return xvmFetch<PayrollEntryRow[]>(`/venues/${venueId}/finance/payroll?${params}`, {}, personToken)
}

// xvm-api rejects a from/to window over 60 days (400, "Windows are capped at
// 60 days"), same cap listShiftsChunked already works around. Callers wanting a
// wider range (the payroll page's 12-month default) chunk through this instead
// of listPayroll directly.
export async function listPayrollChunked(
  personToken: string,
  venueId: string,
  opts: { from: string; to: string; isPaid?: boolean; membershipId?: number }
): Promise<PayrollEntryRow[]> {
  const from = new Date(opts.from)
  const to = new Date(opts.to)
  const chunks: { from: string; to: string }[] = []
  let chunkStart = from
  while (chunkStart < to) {
    const chunkEnd = new Date(
      Math.min(chunkStart.getTime() + (LIST_SHIFTS_MAX_WINDOW_DAYS - 1) * 24 * 60 * 60 * 1000, to.getTime())
    )
    chunks.push({ from: chunkStart.toISOString(), to: chunkEnd.toISOString() })
    chunkStart = chunkEnd
  }
  const results = await Promise.all(
    chunks.map((c) => listPayroll(personToken, venueId, { ...opts, from: c.from, to: c.to }))
  )
  const byId = new Map<number, PayrollEntryRow>()
  for (const entry of results.flat()) byId.set(entry.id, entry)
  return [...byId.values()]
}

export async function createPayrollEntry(
  personToken: string,
  venueId: string,
  data: PayrollEntryCreate
): Promise<PayrollEntryRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<PayrollEntryRow>(
    `/venues/${venueId}/finance/payroll`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function updatePayrollEntry(
  personToken: string,
  venueId: string,
  entryId: number,
  data: PayrollEntryUpdate
): Promise<PayrollEntryRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<PayrollEntryRow>(
    `/venues/${venueId}/finance/payroll/${entryId}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function deletePayrollEntry(personToken: string, venueId: string, entryId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/finance/payroll/${entryId}`, { method: "DELETE" }, personToken)
}

// ── Finance API ────────────────────────────────────────────────

export interface FinanceSettingsRow {
  pot_enabled: boolean
  tax_basis_points: number
  include_sales_in_pot: boolean
  default_tip_pooled: boolean
  auto_generate_payroll: boolean
  auto_close_after_hours: number | null
  payout_rounding_minor: number
}

export interface FinanceSettingsUpdate {
  pot_enabled?: boolean
  tax_basis_points?: number
  include_sales_in_pot?: boolean
  default_tip_pooled?: boolean
  auto_generate_payroll?: boolean
  auto_close_after_hours?: number | null
  payout_rounding_minor?: number
}

export async function getFinanceSettings(personToken: string, venueId: string): Promise<FinanceSettingsRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<FinanceSettingsRow>(`/venues/${venueId}/finance/settings`, {}, personToken)
}

export async function updateFinanceSettings(
  personToken: string,
  venueId: string,
  data: FinanceSettingsUpdate
): Promise<FinanceSettingsRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<FinanceSettingsRow>(
    `/venues/${venueId}/finance/settings`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export type FinanceEntryType = "revenue" | "expense" | "payout"

export interface FinanceCategoryRow {
  id: number
  name: string
  sort_order: number
  applies_to: FinanceEntryType | null
}

export interface FinanceCategoryCreate {
  name: string
  sort_order?: number
  applies_to?: FinanceEntryType | null
}

export interface FinanceCategoryUpdate {
  name?: string
  sort_order?: number
  applies_to?: FinanceEntryType | null
}

export async function listFinanceCategories(personToken: string, venueId: string): Promise<FinanceCategoryRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<FinanceCategoryRow[]>(`/venues/${venueId}/finance/categories`, {}, personToken)
}

export async function createFinanceCategory(
  personToken: string,
  venueId: string,
  data: FinanceCategoryCreate
): Promise<FinanceCategoryRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<FinanceCategoryRow>(
    `/venues/${venueId}/finance/categories`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function updateFinanceCategory(
  personToken: string,
  venueId: string,
  categoryId: number,
  data: FinanceCategoryUpdate
): Promise<FinanceCategoryRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<FinanceCategoryRow>(
    `/venues/${venueId}/finance/categories/${categoryId}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function deleteFinanceCategory(
  personToken: string,
  venueId: string,
  categoryId: number
): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/finance/categories/${categoryId}`, { method: "DELETE" }, personToken)
}

// ── Finance: Transactions ────────────────────────────────────────

export type FinanceTransactionKind = "sale" | "tip" | "cover_charge" | "other_income" | "expense" | "payout"
export type FinanceTransactionStatus = "pending" | "posted"

export interface FinanceTransactionRow {
  id: number
  kind: FinanceTransactionKind
  entry_type: FinanceEntryType
  status: FinanceTransactionStatus
  amount: number
  category_id: number | null
  event_id: number | null
  service_id: number | null
  service_name: string | null
  membership_id: number | null
  recorded_by_person_id: number | null
  customer_name: string | null
  notes: string | null
  idempotency_key: string | null
  created_at: string
  posted_at: string | null
  posted_by_person_id: number | null
  voided_at: string | null
  voided_by_person_id: number | null
  void_reason: string | null
}

export interface BuyoutItemRow {
  id: number
  buyout_id: number
  service_id: number | null
  service_name: string | null
  membership_id: number | null
  recorded_by_person_id: number | null
  event_id: number | null
  customer_name: string | null
  notes: string | null
  idempotency_key: string | null
  created_at: string
  voided_at: string | null
  voided_by_person_id: number | null
  void_reason: string | null
}

export function isBuyoutItem(row: FinanceTransactionRow | BuyoutItemRow): row is BuyoutItemRow {
  return "buyout_id" in row
}

export interface FinanceTransactionCreate {
  kind?: FinanceTransactionKind
  amount: number
  status?: FinanceTransactionStatus
  category_id?: number | null
  event_id?: number | null
  service_id?: number | null
  membership_id?: number | null
  customer_name?: string | null
  notes?: string | null
  idempotency_key?: string | null
}

export interface FinanceTransactionUpdate {
  amount?: number
  category_id?: number | null
  event_id?: number | null
  service_id?: number | null
  membership_id?: number | null
  customer_name?: string | null
  notes?: string | null
}

export async function listFinanceTransactions(
  personToken: string,
  venueId: string,
  opts: { from: string; to: string; kind?: FinanceTransactionKind; eventId?: number; limit?: number; beforeId?: number }
): Promise<FinanceTransactionRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const params = new URLSearchParams({ from: opts.from, to: opts.to })
  if (opts.kind !== undefined) params.set("kind", opts.kind)
  if (opts.eventId !== undefined) params.set("event_id", String(opts.eventId))
  if (opts.limit !== undefined) params.set("limit", String(opts.limit))
  if (opts.beforeId !== undefined) params.set("before_id", String(opts.beforeId))
  return xvmFetch<FinanceTransactionRow[]>(`/venues/${venueId}/finance/transactions?${params}`, {}, personToken)
}

export interface PotRecipient {
  membership_id: number
  share_minor: number
}

export type PotSplitBy = "equal" | "hours"

export interface PotPreview {
  event_id: number
  split_by: PotSplitBy
  tax_basis_points: number
  include_sales_in_pot: boolean
  default_tip_pooled: boolean
  regular_sales_minor: number
  contractor_sales_minor: number
  pooled_tips_minor: number
  unattributed_sales_minor: number
  unattributed_tips_minor: number
  pot_total_minor: number
  recipient_count: number
  per_person_share_minor: number
  recipients: PotRecipient[]
  worked: { membership_id: number; minutes_worked: number }[]
  contractor_payouts: { membership_id: number; gross_minor: number; payout_minor: number }[]
  kept_tips: PotRecipient[]
}

export interface PotDistributionRow {
  id: number
  event_id: number
  regular_sales_minor: number
  contractor_sales_minor: number
  pooled_tips_minor: number
  tax_basis_points: number
  pot_total_minor: number
  recipient_count: number
  per_person_share_minor: number
  generated_by_person_id: number | null
  generated_at: string
  voided_at: string | null
  voided_by_person_id: number | null
  void_reason: string | null
}

export async function previewPot(
  personToken: string,
  venueId: string,
  eventId: number,
  splitBy: PotSplitBy = "equal"
): Promise<PotPreview> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<PotPreview>(`/venues/${venueId}/finance/events/${eventId}/pot?split_by=${splitBy}`, {}, personToken)
}

export async function generatePot(
  personToken: string,
  venueId: string,
  eventId: number,
  splitBy: PotSplitBy = "equal"
): Promise<PotDistributionRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<PotDistributionRow>(
    `/venues/${venueId}/finance/events/${eventId}/pot?split_by=${splitBy}`,
    { method: "POST" },
    personToken
  )
}

export async function getPotDistribution(
  personToken: string,
  venueId: string,
  eventId: number
): Promise<PotDistributionRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<PotDistributionRow>(`/venues/${venueId}/finance/events/${eventId}/pot/distribution`, {}, personToken)
}

export interface FinanceSummary {
  window_from: string
  window_to: string
  total_revenue: number
  total_expense: number
  total_payout: number
  net: number
  transaction_count: number
  category_totals: { category_id: number | null; total: number }[]
}

export async function getFinanceSummary(
  personToken: string,
  venueId: string,
  opts: { from: string; to: string }
): Promise<FinanceSummary> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const params = new URLSearchParams({ from: opts.from, to: opts.to })
  return xvmFetch<FinanceSummary>(`/venues/${venueId}/finance/transactions/summary?${params}`, {}, personToken)
}

export async function createFinanceTransaction(
  personToken: string,
  venueId: string,
  data: FinanceTransactionCreate
): Promise<FinanceTransactionRow | BuyoutItemRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<FinanceTransactionRow | BuyoutItemRow>(
    `/venues/${venueId}/finance/transactions`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function updateFinanceTransaction(
  personToken: string,
  venueId: string,
  transactionId: number,
  data: FinanceTransactionUpdate
): Promise<FinanceTransactionRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<FinanceTransactionRow>(
    `/venues/${venueId}/finance/transactions/${transactionId}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function voidFinanceTransaction(
  personToken: string,
  venueId: string,
  transactionId: number,
  data: { reason?: string | null }
): Promise<FinanceTransactionRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<FinanceTransactionRow>(
    `/venues/${venueId}/finance/transactions/${transactionId}/void`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

// ── Services: Categories ────────────────────────────────────────

export interface ServiceCategoryRow {
  id: number
  name: string
  sort_order: number
}

export interface ServiceCategoryCreate {
  name: string
  sort_order?: number
}

export interface ServiceCategoryUpdate {
  name?: string
  sort_order?: number
}

export async function listServiceCategories(personToken: string, venueId: string): Promise<ServiceCategoryRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ServiceCategoryRow[]>(`/venues/${venueId}/services/categories`, {}, personToken)
}

export async function createServiceCategory(
  personToken: string,
  venueId: string,
  data: ServiceCategoryCreate
): Promise<ServiceCategoryRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ServiceCategoryRow>(
    `/venues/${venueId}/services/categories`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function updateServiceCategory(
  personToken: string,
  venueId: string,
  categoryId: number,
  data: ServiceCategoryUpdate
): Promise<ServiceCategoryRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ServiceCategoryRow>(
    `/venues/${venueId}/services/categories/${categoryId}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function deleteServiceCategory(personToken: string, venueId: string, categoryId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/services/categories/${categoryId}`, { method: "DELETE" }, personToken)
}

// ── Services ───────────────────────────────────────────────────

export interface ServiceInventoryRow {
  service_id: number
  linked_item_id: number
  linked_item_name: string | null
  linked_item_icon: number | null
  stock_count: number | null
  low_stock_threshold: number | null
  is_low: boolean
  updated_at: string
}

export interface ServiceRow {
  id: number
  name: string
  description: string | null
  price_minor: number | null
  category_id: number | null
  is_active: boolean
  sort_order: number
  position_ids: number[]
  inventory: ServiceInventoryRow | null
}

export interface ServiceCreate {
  name: string
  description?: string | null
  price_minor?: number | null
  category_id?: number | null
  is_active?: boolean
  sort_order?: number
}

export interface ServiceUpdate {
  name?: string
  description?: string | null
  price_minor?: number | null
  category_id?: number | null
  is_active?: boolean
  sort_order?: number
}

export async function listServices(
  personToken: string,
  venueId: string,
  options: { includeInactive?: boolean } = {}
): Promise<ServiceRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const params = options.includeInactive ? "?include_inactive=true" : ""
  return xvmFetch<ServiceRow[]>(`/venues/${venueId}/services${params}`, {}, personToken)
}

export async function getService(personToken: string, venueId: string, serviceId: number): Promise<ServiceRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ServiceRow>(`/venues/${venueId}/services/${serviceId}`, {}, personToken)
}

export async function createService(
  personToken: string,
  venueId: string,
  data: ServiceCreate
): Promise<ServiceRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ServiceRow>(`/venues/${venueId}/services`, { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function updateService(
  personToken: string,
  venueId: string,
  serviceId: number,
  data: ServiceUpdate
): Promise<ServiceRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ServiceRow>(
    `/venues/${venueId}/services/${serviceId}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function deleteService(personToken: string, venueId: string, serviceId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/services/${serviceId}`, { method: "DELETE" }, personToken)
}

export async function grantServicePosition(
  personToken: string,
  venueId: string,
  serviceId: number,
  positionId: number
): Promise<ServiceRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ServiceRow>(
    `/venues/${venueId}/services/${serviceId}/positions`,
    { method: "POST", body: JSON.stringify({ position_id: positionId }) },
    personToken
  )
}

export async function revokeServicePosition(
  personToken: string,
  venueId: string,
  serviceId: number,
  positionId: number
): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(
    `/venues/${venueId}/services/${serviceId}/positions/${positionId}`,
    { method: "DELETE" },
    personToken
  )
}

// ── Services: Inventory ──────────────────────────────────────────

export interface InventoryLinkInput {
  linked_item_id: number
  linked_item_name?: string | null
  linked_item_icon?: number | null
  low_stock_threshold?: number | null
}

export type StockMovementReason = "restock" | "adjustment" | "spoilage"

export interface StockMovementCreateInput {
  reason: StockMovementReason
  delta: number
  note?: string | null
}

export interface StockMovementRow {
  id: number
  // "sale" is system-generated by the transaction flow when a posted sale consumes stock —
  // never submitted via createStockMovement, only ever seen when reading movement history.
  reason: StockMovementReason | "sale"
  delta: number
  transaction_id: number | null
  actor_person_id: number | null
  note: string | null
  created_at: string
}

export async function linkServiceInventory(
  personToken: string,
  venueId: string,
  serviceId: number,
  data: InventoryLinkInput
): Promise<ServiceInventoryRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ServiceInventoryRow>(
    `/venues/${venueId}/services/${serviceId}/inventory`,
    { method: "PUT", body: JSON.stringify(data) },
    personToken
  )
}

export async function unlinkServiceInventory(personToken: string, venueId: string, serviceId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/services/${serviceId}/inventory`, { method: "DELETE" }, personToken)
}

export async function setStock(
  personToken: string,
  venueId: string,
  serviceId: number,
  data: { stock_count: number; note?: string | null }
): Promise<ServiceInventoryRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ServiceInventoryRow>(
    `/venues/${venueId}/services/${serviceId}/inventory/stock`,
    { method: "PUT", body: JSON.stringify(data) },
    personToken
  )
}

export async function createStockMovement(
  personToken: string,
  venueId: string,
  serviceId: number,
  data: StockMovementCreateInput
): Promise<StockMovementRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<StockMovementRow>(
    `/venues/${venueId}/services/${serviceId}/inventory/movements`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function listStockMovements(
  personToken: string,
  venueId: string,
  serviceId: number,
  limit = 50
): Promise<StockMovementRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<StockMovementRow[]>(
    `/venues/${venueId}/services/${serviceId}/inventory/movements?limit=${limit}`,
    {},
    personToken
  )
}


// ── Announcements ──────────────────────────────────────────────

export interface AnnouncementRow {
  id: number
  title: string
  message: string
  link: string | null
  link_label: string | null
  starts_at: string
  expires_at: string | null
  created_by_person_id: number | null
  created_at: string
}

export interface AnnouncementData {
  title: string
  message: string
  link?: string | null
  link_label?: string | null
  expires_at?: string | null
}

export async function listMyAnnouncements(personToken: string): Promise<AnnouncementRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<AnnouncementRow[]>("/me/announcements", {}, personToken)
}

export async function dismissAnnouncement(personToken: string, announcementId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/me/announcements/${announcementId}/dismiss`, { method: "POST" }, personToken)
}

export async function listAnnouncements(personToken: string): Promise<AnnouncementRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<AnnouncementRow[]>("/admin/announcements", {}, personToken)
}

export async function createAnnouncement(personToken: string, data: AnnouncementData): Promise<AnnouncementRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<AnnouncementRow>("/admin/announcements", { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function deleteAnnouncement(personToken: string, announcementId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/admin/announcements/${announcementId}`, { method: "DELETE" }, personToken)
}

// ── Shouts ─────────────────────────────────────────────────────

export interface ShoutRow {
  id: number
  label: string
  fields: Record<string, unknown>
  template_id: string
  separator_id: string
  decor_id: string
  created_at: string
}

export interface ShoutData {
  label: string
  fields: Record<string, unknown>
  template_id: string
  separator_id?: string
  decor_id?: string
}

export async function listShouts(personToken: string): Promise<ShoutRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ShoutRow[]>("/me/shouts", {}, personToken)
}

export async function createShout(personToken: string, data: ShoutData): Promise<ShoutRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ShoutRow>("/me/shouts", { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function deleteShout(personToken: string, shoutId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/me/shouts/${shoutId}`, { method: "DELETE" }, personToken)
}

// ── Feedback ───────────────────────────────────────────────────

const FEEDBACK_PAGE_LIMIT = 200

export interface FeedbackRow {
  id: number
  person_id: number
  category: string
  status: string
  subject: string
  description: string
  url: string | null
  user_agent: string | null
  screenshot_url: string | null
  admin_notes: string | null
  reviewed_by_person_id: number | null
  reviewed_at: string | null
  created_at: string
  updated_at: string
}

export interface AdminFeedbackRow extends FeedbackRow {
  person_display_name: string | null
  reviewed_by_display_name: string | null
  issue_url?: string | null
}

export interface FeedbackData {
  category: string
  subject: string
  description: string
  url?: string | null
  user_agent?: string | null
}

export interface FeedbackTriageData {
  status?: string
  admin_notes?: string
}

export async function submitFeedback(personToken: string, data: FeedbackData): Promise<FeedbackRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<FeedbackRow>("/me/feedback", { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function listMyFeedback(personToken: string): Promise<FeedbackRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<FeedbackRow[]>(`/me/feedback?limit=${FEEDBACK_PAGE_LIMIT}`, {}, personToken)
}

export async function listAdminFeedback(
  personToken: string,
  filters: { status?: string; category?: string } = {}
): Promise<AdminFeedbackRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const params = new URLSearchParams({ limit: String(FEEDBACK_PAGE_LIMIT) })
  if (filters.status) params.set("status", filters.status)
  if (filters.category) params.set("category", filters.category)
  return xvmFetch<AdminFeedbackRow[]>(`/admin/feedback?${params}`, {}, personToken)
}

export async function triageFeedback(
  personToken: string,
  feedbackId: number,
  data: FeedbackTriageData
): Promise<AdminFeedbackRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<AdminFeedbackRow>(
    `/admin/feedback/${feedbackId}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export interface ContentReportRow {
  id: number
  person_id: number
  venue_id: string
  venue_name: string
  image_kind: "banner" | "logo" | "gallery"
  image_id: number | null
  image_url: string | null
  reason: string
  status: "open" | "kept" | "removed" | "gone"
  created_at: string
}

export async function listContentReports(personToken: string): Promise<ContentReportRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ContentReportRow[]>(`/admin/content-reports?limit=${FEEDBACK_PAGE_LIMIT}`, {}, personToken)
}

export async function decideContentReport(
  personToken: string,
  reportId: number,
  decision: "approve" | "decline"
): Promise<ContentReportRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ContentReportRow>(`/admin/content-reports/${reportId}/${decision}`, { method: "POST" }, personToken)
}

// ── Help knowledge base (platform admin) ───────────────────────

export interface HelpEntryRow {
  slug: string
  title: string
  summary: string
  body: string
  area: "website" | "plugin" | "bot"
  audience: "owner" | "manager" | "staff" | "public"
  topics: string[]
  position: number
  published: boolean
  video_url: string | null
  created_at: string
  updated_at: string
}

export interface HelpEntryWrite {
  slug?: string
  title?: string
  summary?: string
  body?: string
  area?: HelpEntryRow["area"]
  audience?: HelpEntryRow["audience"]
  topics?: string[]
  position?: number
  published?: boolean
}

export interface HelpMissRow {
  id: number
  query: string
  created_at: string
}

export async function listHelpEntries(personToken: string): Promise<HelpEntryRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return (await xvmFetch<{ entries: HelpEntryRow[] }>("/admin/help/entries", {}, personToken)).entries
}

export async function createHelpEntry(personToken: string, data: HelpEntryWrite): Promise<HelpEntryRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<HelpEntryRow>("/admin/help/entries", { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function updateHelpEntry(personToken: string, slug: string, data: HelpEntryWrite): Promise<HelpEntryRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<HelpEntryRow>(
    `/admin/help/entries/${slug}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function deleteHelpEntry(personToken: string, slug: string): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/admin/help/entries/${slug}`, { method: "DELETE" }, personToken)
}

export async function setHelpEntryVideo(personToken: string, slug: string, file: File | Blob): Promise<HelpEntryRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const form = new FormData()
  form.append("file", file)
  return xvmFetch<HelpEntryRow>(`/admin/help/entries/${slug}/video`, { method: "PUT", body: form }, personToken)
}

export async function deleteHelpEntryVideo(personToken: string, slug: string): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/admin/help/entries/${slug}/video`, { method: "DELETE" }, personToken)
}

export async function orderHelpEntries(personToken: string, slugs: string[]): Promise<HelpEntryRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return (
    await xvmFetch<{ entries: HelpEntryRow[] }>(
      "/admin/help/order",
      { method: "PUT", body: JSON.stringify({ slugs }) },
      personToken
    )
  ).entries
}

export async function dismissHelpMiss(personToken: string, id: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/admin/help/search-misses/${id}`, { method: "DELETE" }, personToken)
}

export async function listHelpMisses(personToken: string): Promise<HelpMissRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return (await xvmFetch<{ misses: HelpMissRow[] }>("/admin/help/search-misses", {}, personToken)).misses
}

// ── My characters ──────────────────────────────────────────────

export interface MyCharacterRow {
  id: number
  character_name: string
  world: string
  is_primary: boolean
}

export async function listMyCharacters(personToken: string): Promise<MyCharacterRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<MyCharacterRow[]>("/me/characters", {}, personToken)
}

export async function linkMyCharacter(personToken: string, data: { character_name: string; world: string }): Promise<MyCharacterRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<MyCharacterRow>("/me/characters", { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function unlinkMyCharacter(personToken: string, characterId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/me/characters/${characterId}`, { method: "DELETE" }, personToken)
}

// ── Venue external links ───────────────────────────────────────

export async function unlinkVenueExternal(
  personToken: string,
  venueId: string,
  linkId: number
): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  await xvmFetch<void>(`/venues/${venueId}/links/${linkId}`, { method: "DELETE" }, personToken)
}

export async function getVenueByLink(
  personToken: string,
  provider: string,
  externalId: string
): Promise<VenueRow | null> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  try {
    return await xvmFetch<VenueRow>(`/venues/by-link/${provider}/${encodeURIComponent(externalId)}`, {}, personToken)
  } catch (err) {
    if (err instanceof XvmApiError && err.status === 404) return null
    throw err
  }
}

export interface XivAuthCharacter {
  lodestone_id: number
  xivauth_key: string
  character_name: string
  world: string
}

export interface XivAuthOutcome {
  lodestone_id: number
  character_name: string
  world: string
  outcome: "created" | "verified" | "transferred" | "conflict"
  character_id: number | null
  detail?: string | null
}

export async function getVenueByGuildAsDashboard(guildId: string): Promise<VenueRow | null> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  if (!process.env.XVM_API_DASHBOARD_SERVICE_TOKEN) throw new Error("XVM_API_DASHBOARD_SERVICE_TOKEN is not set")
  try {
    return await xvmFetch<VenueRow>(
      `/venues/by-link/DiscordGuild/${encodeURIComponent(guildId)}`,
      {},
      XVM_API_DASHBOARD_SERVICE_TOKEN
    )
  } catch (err) {
    if (err instanceof XvmApiError && err.status === 404) return null
    throw err
  }
}

export async function recordXivAuthProof(
  venueId: string,
  personId: number,
  characters: XivAuthCharacter[]
): Promise<XivAuthOutcome[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  if (!process.env.XVM_API_DASHBOARD_SERVICE_TOKEN) throw new Error("XVM_API_DASHBOARD_SERVICE_TOKEN is not set")
  return xvmFetch<XivAuthOutcome[]>(
    `/venues/${venueId}/verification/xivauth`,
    { method: "POST", body: JSON.stringify({ person_id: personId, characters }) },
    XVM_API_DASHBOARD_SERVICE_TOKEN
  )
}

export async function linkVenueExternal(
  personToken: string,
  venueId: string,
  data: { provider: string; external_id: string }
): Promise<VenueLinkRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<VenueLinkRow>(
    `/venues/${venueId}/links`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

// ── Team ──────────────────────────────────────────────────────

export interface PublicTeamMember {
  name: string
  roles: string[]
  group: string
  bio: string | null
  photo_url: string | null
  photo_x: number
  photo_y: number
  photo_zoom: number
}

export interface PublicTeam {
  members: PublicTeamMember[]
}

export interface TeamProfile extends PublicTeamMember {
  listed: boolean
}

export interface TeamProfileUpdate {
  bio?: string | null
  listed?: boolean
  photo_x?: number
  photo_y?: number
  photo_zoom?: number
}

export interface AdminTeamMember extends TeamProfile {
  person_id: number
  role_ids: number[]
  group_id: number
  sort_order: number
}

export interface TeamMemberCreate {
  person_id: number
  role_ids: number[]
  group_id: number
  sort_order?: number
}

export interface TeamMemberUpdate {
  role_ids?: number[]
  group_id?: number
  sort_order?: number
}

export type TeamCatalogueKind = "roles" | "groups"

export interface TeamCatalogueItem {
  id: number
  name: string
  sort_order: number
  member_count: number
}

export interface TeamCandidate {
  person_id: number
  name: string
}

export async function getPublicTeam(): Promise<PublicTeam> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<PublicTeam>("/public/team", { next: { revalidate: 60, tags: [TEAM_CACHE_TAG] } })
}

export async function getMyTeamProfile(personToken: string): Promise<TeamProfile> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TeamProfile>("/me/team-profile", {}, personToken)
}

export async function updateMyTeamProfile(personToken: string, data: TeamProfileUpdate): Promise<TeamProfile> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TeamProfile>("/me/team-profile", { method: "PATCH", body: JSON.stringify(data) }, personToken)
}

export async function setMyTeamPhoto(personToken: string, file: File | Blob): Promise<TeamProfile> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  const form = new FormData()
  form.append("file", file)
  return xvmFetch<TeamProfile>("/me/team-profile/photo", { method: "PUT", body: form }, personToken)
}

export async function listAdminTeam(personToken: string): Promise<AdminTeamMember[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<AdminTeamMember[]>("/admin/team", {}, personToken)
}

export async function addTeamMember(personToken: string, data: TeamMemberCreate): Promise<AdminTeamMember> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<AdminTeamMember>("/admin/team", { method: "POST", body: JSON.stringify(data) }, personToken)
}

export async function updateTeamMember(
  personToken: string,
  personId: number,
  data: TeamMemberUpdate
): Promise<AdminTeamMember> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<AdminTeamMember>(`/admin/team/${personId}`, { method: "PATCH", body: JSON.stringify(data) }, personToken)
}

export async function removeTeamMember(personToken: string, personId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/admin/team/${personId}`, { method: "DELETE" }, personToken)
}

export async function searchTeamCandidates(personToken: string, query: string): Promise<TeamCandidate[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TeamCandidate[]>(`/admin/team/candidates?q=${encodeURIComponent(query)}`, {}, personToken)
}

export async function listTeamCatalogue(personToken: string, kind: TeamCatalogueKind): Promise<TeamCatalogueItem[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TeamCatalogueItem[]>(`/admin/team/${kind}`, {}, personToken)
}

export async function addTeamCatalogueItem(personToken: string, kind: TeamCatalogueKind, name: string): Promise<TeamCatalogueItem> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TeamCatalogueItem>(`/admin/team/${kind}`, { method: "POST", body: JSON.stringify({ name }) }, personToken)
}

export async function renameTeamCatalogueItem(
  personToken: string,
  kind: TeamCatalogueKind,
  id: number,
  name: string
): Promise<TeamCatalogueItem> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TeamCatalogueItem>(`/admin/team/${kind}/${id}`, { method: "PATCH", body: JSON.stringify({ name }) }, personToken)
}

export async function removeTeamCatalogueItem(personToken: string, kind: TeamCatalogueKind, id: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/admin/team/${kind}/${id}`, { method: "DELETE" }, personToken)
}

export async function reorderTeamCatalogue(personToken: string, kind: TeamCatalogueKind, ids: number[]): Promise<TeamCatalogueItem[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<TeamCatalogueItem[]>(`/admin/team/${kind}/order`, { method: "PUT", body: JSON.stringify({ ids }) }, personToken)
}

export interface ContentReportCreate {
  image_kind: "banner" | "logo" | "gallery"
  image_id?: number | null
  reason: string
}

export async function reportVenueImage(personToken: string, venueId: string, data: ContentReportCreate): Promise<void> {
  await xvmFetch<null>(`/venues/${encodeURIComponent(venueId)}/reports`, { method: "POST", body: JSON.stringify(data) }, personToken)
}

export interface GlyphToken {
  type: "text" | "symbol"
  value: string
}

export interface GlyphMessageRow {
  id: number
  name: string
  tokens: GlyphToken[]
  rendered_length: number
  created_at: string
  updated_at: string
}

export interface GlyphMessageCreate {
  name: string
  tokens?: GlyphToken[]
}

export interface GlyphMessageUpdate {
  name?: string | null
  tokens?: GlyphToken[] | null
}

export async function listGlyphMessages(personToken: string, venueId: string): Promise<GlyphMessageRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<GlyphMessageRow[]>(`/venues/${venueId}/glyph-messages`, {}, personToken)
}

export async function createGlyphMessage(
  personToken: string,
  venueId: string,
  data: GlyphMessageCreate
): Promise<GlyphMessageRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<GlyphMessageRow>(
    `/venues/${venueId}/glyph-messages`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function updateGlyphMessage(
  personToken: string,
  venueId: string,
  messageId: number,
  data: GlyphMessageUpdate
): Promise<GlyphMessageRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<GlyphMessageRow>(
    `/venues/${venueId}/glyph-messages/${messageId}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function deleteGlyphMessage(personToken: string, venueId: string, messageId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/glyph-messages/${messageId}`, { method: "DELETE" }, personToken)
}

export type HelperStanding = "view" | "manager"

export interface HelperSessionCreate {
  standing: HelperStanding
  reason: string
}

export interface HelperSessionRow {
  id: number
  venue_id: string
  opened_by_person_id: number | null
  standing: HelperStanding
  reason: string
  opened_at: string
  ends_at: string
  closed_at: string | null
}

export interface HelperSessionOpened {
  session: HelperSessionRow
  secret: string
}

export interface VenueSuspensionCreate {
  reason: string
}

export async function openHelperSession(
  personToken: string,
  venueId: string,
  data: HelperSessionCreate
): Promise<HelperSessionOpened> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<HelperSessionOpened>(
    `/admin/venues/${venueId}/helper-sessions`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function listHelperSessions(personToken: string): Promise<HelperSessionRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<HelperSessionRow[]>("/admin/helper-sessions", {}, personToken)
}

export async function closeHelperSession(personToken: string, sessionId: number): Promise<HelperSessionRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<HelperSessionRow>(`/admin/helper-sessions/${sessionId}/close`, { method: "POST" }, personToken)
}

export async function suspendVenue(personToken: string, venueId: string, data: VenueSuspensionCreate): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(
    `/admin/venues/${venueId}/suspension`,
    { method: "PUT", body: JSON.stringify(data) },
    personToken
  )
}

export async function liftVenueSuspension(personToken: string, venueId: string): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/admin/venues/${venueId}/suspension`, { method: "DELETE" }, personToken)
}

export async function removeVenue(personToken: string, venueId: string): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/admin/venues/${venueId}`, { method: "DELETE" }, personToken)
}

export async function adminRevokeCredential(personToken: string, credentialId: number): Promise<Credential> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<Credential>(`/admin/credentials/${credentialId}/revoke`, { method: "POST" }, personToken)
}
