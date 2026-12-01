import { describe, it, expect, vi, beforeEach } from "vitest"

import { getDiscordSettings, updateDiscordSettings, listEvents, getEvent, createEvent, createEventSeries, logPatronVisit, listPatronLogs, getPatronLogSummary, listMyAnnouncements, dismissAnnouncement, listAnnouncements, createAnnouncement, deleteAnnouncement, listShouts, createShout, deleteShout, listMyCharacters, listMyVenues, linkMyCharacter, unlinkMyCharacter, submitFeedback, listMyFeedback, listAdminFeedback, triageFeedback, getVenueFollowers, reissueInvite, reclassifyPatronLogs, getPatronPresence, materializeEvent, endEventSeries, updateEvent, publishEvent, cancelEvent, deleteEvent, type EventRow, XvmApiError, getFfxivLink, linkFfxivListing, listMyFfxivListings, syncFfxivListing, unlinkFfxivListing, type ListingLinkRow, deleteRoom, listTasks, createTask, updateTask, assignTask, startTask, completeTask, cancelTask, getPublicHoursBatch, getPublicHoursForVenues, getInvitePreview, getPublicPlatformStats, PUBLIC_HOURS_BATCH_MAX, listGiveaways, createGiveaway, updateGiveaway, deleteGiveaway, listGiveawayEntries, rollGiveaway, listRaffles, createRaffle, updateRaffle, deleteRaffle, listRaffleEntries, creditTickets, refundTickets, rollRaffle, listServiceCategories, createServiceCategory, updateServiceCategory, deleteServiceCategory, listServices, getService, createService, updateService, deleteService, grantServicePosition, revokeServicePosition, linkServiceInventory, unlinkServiceInventory, setStock, createStockMovement, listStockMovements, listFinanceTransactions, createFinanceTransaction, updateFinanceTransaction, voidFinanceTransaction, listPanels, createPanel, getPanel, updatePanel, deletePanel, addPanelOption, updatePanelOption, deletePanelOption, applyPanelTemplate, postPanel, listPanelPosts, listReactionRoleTemplates, getFinanceSummary, listShiftsOnNow, listShiftBoard, listShiftBoardChunked, joinEventShift, withdrawShift, getEventRoster, addEventPosition, removeEventPosition, addEventShift, cancelEventShift, deleteEventShift, assignEventShift, type BoardShift, type TaskRow, type PublicHours, type GiveawayRow, type RaffleRow, type ServiceCategoryRow, type ServiceRow, type StockMovementRow, type FinanceTransactionRow, type PanelRow, followVenue, listMyFollows, unfollowVenue, listMyNotifications, markNotificationsRead, getPublicEventsForIds, listPublicDirectory, getPublicEvents, getPublicVenueBySlug, getShiftSettings, updateShiftSettings } from "./xvm-api"

function mockFetchOnce({ ok, status, body }: { ok: boolean; status: number; body: unknown }) {
  ;(fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
    ok,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as Response)
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn())
})

describe("xvmFetch 202 handling", () => {
  it("does not throw on a 202 with an empty body", async () => {
    ;(fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      status: 202,
      json: async () => {
        throw new Error("should not be called for a 202")
      },
      text: async () => "",
    } as unknown as Response)
    await expect(deleteRoom("token", "venue-1", 1)).resolves.toBeNull()
  })
})

describe("Tasks API", () => {
  const sampleTask: TaskRow = {
    id: 1,
    title: "Restock bar",
    description: null,
    priority: 2,
    due_at: null,
    category_id: null,
    assigned_membership_id: null,
    assigned_position_id: null,
    started_at: null,
    completed_at: null,
    completed_by_person_id: null,
    cancelled_at: null,
    cancel_reason: null,
    created_by_person_id: 1,
    created_at: "2026-08-31T00:00:00Z",
    updated_at: "2026-08-31T00:00:00Z",
  }

  it("listTasks GETs the venue's tasks with query params", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [sampleTask] })
    const result = await listTasks("token", "venue-1", { includeCancelled: true })
    expect(result).toEqual([sampleTask])
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("include_cancelled=true")
  })

  it("createTask POSTs to /venues/{venueId}/tasks", async () => {
    mockFetchOnce({ ok: true, status: 201, body: sampleTask })
    const result = await createTask("token", "venue-1", { title: "Restock bar", priority: 2 })
    expect(result).toEqual(sampleTask)
  })

  it("updateTask PATCHes /{id}", async () => {
    mockFetchOnce({ ok: true, status: 200, body: sampleTask })
    const result = await updateTask("token", "venue-1", 1, { title: "Restock bar urgently" })
    expect(result).toEqual(sampleTask)
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/tasks/1")
    expect(options.method).toBe("PATCH")
  })

  it("assignTask POSTs to /{id}/assign", async () => {
    mockFetchOnce({ ok: true, status: 200, body: sampleTask })
    await assignTask("token", "venue-1", 1, { position_id: 5 })
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/tasks/1/assign")
  })

  it("startTask POSTs to /{id}/start", async () => {
    mockFetchOnce({ ok: true, status: 200, body: sampleTask })
    await startTask("token", "venue-1", 1)
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/tasks/1/start")
  })

  it("completeTask POSTs to /{id}/complete", async () => {
    mockFetchOnce({ ok: true, status: 200, body: sampleTask })
    await completeTask("token", "venue-1", 1)
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/tasks/1/complete")
  })

  it("cancelTask POSTs to /{id}/cancel with an optional reason", async () => {
    mockFetchOnce({ ok: true, status: 200, body: sampleTask })
    await cancelTask("token", "venue-1", 1, "No longer needed")
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/tasks/1/cancel")
    expect(JSON.parse(options.body)).toEqual({ reason: "No longer needed" })
  })
})

describe("Public stats and invite preview", () => {
  it("getInvitePreview GETs the public invite path, unauthenticated", async () => {
    mockFetchOnce({
      ok: true,
      status: 200,
      body: { venue: { name: "Gilded Cage", slug: "gilded-cage" }, tier: "staff", invited_name: "Jane", invited_by_name: null, expires_at: "2026-11-01T00:00:00Z" },
    })
    const result = await getInvitePreview("tok/en")
    expect(result.venue.slug).toBe("gilded-cage")
    const [url, init] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toMatch(/\/public\/invites\/tok%2Fen$/)
    expect(init.headers.Authorization).toBeUndefined()
  })

  it("getPublicPlatformStats GETs /public/stats, unauthenticated", async () => {
    const grid = Array.from({ length: 7 }, () => new Array(24).fill(0))
    mockFetchOnce({
      ok: true,
      status: 200,
      body: { venues_total: 2, events_total: 4, events_last_7d: 1, events_partake_linked: 1, events_by_weekday_hour_last_90d: grid, generated_at: "2026-10-02T00:00:00Z" },
    })
    const result = await getPublicPlatformStats()
    expect(result.events_total).toBe(4)
    expect(result.events_by_weekday_hour_last_90d).toHaveLength(7)
    const [url, init] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toMatch(/\/public\/stats$/)
    expect(init.headers.Authorization).toBeUndefined()
  })
})

describe("Public hours batch", () => {
  function publicHours(open: boolean): PublicHours {
    return { open_now: { open, current: null, next: null }, rules: [], upcoming: [] }
  }

  it("getPublicHoursBatch GETs /public/venues/hours with comma-separated ids", async () => {
    mockFetchOnce({ ok: true, status: 200, body: { venues: { vn_a: publicHours(true), vn_b: publicHours(false) } } })
    const result = await getPublicHoursBatch(["vn_a", "vn_b"])
    expect(result.venues.vn_a.open_now.open).toBe(true)
    expect(result.venues.vn_b.open_now.open).toBe(false)
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(decodeURIComponent(url)).toContain("/public/venues/hours?ids=vn_a,vn_b")
  })

  it("getPublicHoursBatch returns an empty map without fetching for zero ids", async () => {
    const result = await getPublicHoursBatch([])
    expect(result).toEqual({ venues: {} })
    expect(fetch).not.toHaveBeenCalled()
  })

  it("getPublicHoursBatch forwards the days window when provided", async () => {
    mockFetchOnce({ ok: true, status: 200, body: { venues: {} } })
    await getPublicHoursBatch(["vn_a"], 7)
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(decodeURIComponent(url)).toContain("ids=vn_a")
    expect(decodeURIComponent(url)).toContain("days=7")
  })

  it("getPublicHoursForVenues issues one request per 50-id chunk and merges the maps", async () => {
    const ids = Array.from({ length: PUBLIC_HOURS_BATCH_MAX * 2 + 3 }, (_, i) => `vn_${i}`)
    for (let chunk = 0; chunk < 3; chunk++) {
      const venues: Record<string, PublicHours> = {}
      for (let i = chunk * PUBLIC_HOURS_BATCH_MAX; i < Math.min((chunk + 1) * PUBLIC_HOURS_BATCH_MAX, ids.length); i++) {
        venues[`vn_${i}`] = publicHours(i % 2 === 0)
      }
      mockFetchOnce({ ok: true, status: 200, body: { venues } })
    }

    const result = await getPublicHoursForVenues(ids)

    const calls = (fetch as ReturnType<typeof vi.fn>).mock.calls
    expect(calls).toHaveLength(3)
    const chunkSizes = calls.map(([url]) => decodeURIComponent(String(url)).split("ids=")[1].split("&")[0].split(",").length)
    expect(chunkSizes).toEqual([PUBLIC_HOURS_BATCH_MAX, PUBLIC_HOURS_BATCH_MAX, 3])

    expect(Object.keys(result)).toHaveLength(ids.length)
    expect(result.vn_0).toEqual(publicHours(true))
    expect(result.vn_1).toEqual(publicHours(false))
    expect(result[`vn_${ids.length - 1}`]).toEqual(publicHours((ids.length - 1) % 2 === 0))
  })
})

describe("Giveaways API", () => {
  const sampleGiveaway: GiveawayRow = {
    id: 1,
    name: "Weekend VIP Pass",
    description: null,
    prize: "1x VIP Pass",
    thumbnail_url: null,
    color: null,
    emoji: null,
    end_at: null,
    num_winners: 1,
    auto_notify: true,
    entry_count: 0,
    rolled_at: null,
    rolled_by_person_id: null,
    created_at: "2026-09-06T00:00:00Z",
  }

  it("listGiveaways GETs the venue's giveaways", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [sampleGiveaway] })
    const result = await listGiveaways("token", "venue-1")
    expect(result).toEqual([sampleGiveaway])
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/giveaways")
  })

  it("listGiveaways forwards includeRolled and limit as query params", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [] })
    await listGiveaways("token", "venue-1", { includeRolled: true, limit: 10 })
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("include_rolled=true")
    expect(url).toContain("limit=10")
  })

  it("createGiveaway POSTs to /venues/{venueId}/giveaways", async () => {
    mockFetchOnce({ ok: true, status: 201, body: sampleGiveaway })
    const result = await createGiveaway("token", "venue-1", { name: "Weekend VIP Pass", prize: "1x VIP Pass" })
    expect(result).toEqual(sampleGiveaway)
  })

  it("updateGiveaway PATCHes /giveaways/{id}", async () => {
    mockFetchOnce({ ok: true, status: 200, body: sampleGiveaway })
    const result = await updateGiveaway("token", "venue-1", 1, { name: "Updated" })
    expect(result).toEqual(sampleGiveaway)
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/giveaways/1")
    expect(options.method).toBe("PATCH")
  })

  it("deleteGiveaway DELETEs /giveaways/{id}", async () => {
    mockFetchOnce({ ok: true, status: 204, body: null })
    await deleteGiveaway("token", "venue-1", 1)
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/giveaways/1")
    expect(options.method).toBe("DELETE")
  })

  it("listGiveawayEntries GETs /giveaways/{id}/entries", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [] })
    await listGiveawayEntries("token", "venue-1", 1)
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/giveaways/1/entries")
  })

  it("rollGiveaway POSTs /giveaways/{id}/roll", async () => {
    mockFetchOnce({ ok: true, status: 200, body: { winners: [{ discord_user_id: "123", winner_rank: 1 }] } })
    const result = await rollGiveaway("token", "venue-1", 1)
    expect(result.winners).toHaveLength(1)
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/giveaways/1/roll")
    expect(options.method).toBe("POST")
  })
})

describe("Raffles API", () => {
  const sampleRaffle: RaffleRow = {
    id: 1,
    name: "Anniversary Draw",
    cost_per_ticket: 100_000,
    winner_basis_points: 5_000,
    num_winners: 1,
    auto_notify: true,
    entry_count: 0,
    ticket_count: 0,
    pot: 0,
    rolled_at: null,
    rolled_by_person_id: null,
    created_at: "2026-09-06T00:00:00Z",
  }

  it("listRaffles GETs the venue's raffles", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [sampleRaffle] })
    const result = await listRaffles("token", "venue-1")
    expect(result).toEqual([sampleRaffle])
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/raffles")
  })

  it("createRaffle POSTs to /venues/{venueId}/raffles", async () => {
    mockFetchOnce({ ok: true, status: 201, body: sampleRaffle })
    const result = await createRaffle("token", "venue-1", { name: "Anniversary Draw" })
    expect(result).toEqual(sampleRaffle)
  })

  it("updateRaffle PATCHes /raffles/{id}", async () => {
    mockFetchOnce({ ok: true, status: 200, body: sampleRaffle })
    const result = await updateRaffle("token", "venue-1", 1, { name: "Updated" })
    expect(result).toEqual(sampleRaffle)
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/raffles/1")
    expect(options.method).toBe("PATCH")
  })

  it("deleteRaffle DELETEs /raffles/{id}", async () => {
    mockFetchOnce({ ok: true, status: 204, body: null })
    await deleteRaffle("token", "venue-1", 1)
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/raffles/1")
    expect(options.method).toBe("DELETE")
  })

  it("listRaffleEntries GETs /raffles/{id}/entries", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [] })
    await listRaffleEntries("token", "venue-1", 1)
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/raffles/1/entries")
  })

  it("creditTickets PUTs /raffles/{id}/entries/{discordUserId}", async () => {
    mockFetchOnce({
      ok: true,
      status: 200,
      body: { discord_user_id: "555", quantity: 3, entered_at: "2026-09-06T00:00:00Z", won_at: null, winner_rank: null },
    })
    await creditTickets("token", "venue-1", 1, "555", { quantity: 3 })
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/raffles/1/entries/555")
    expect(options.method).toBe("PUT")
    expect(JSON.parse(options.body)).toEqual({ quantity: 3 })
  })

  it("refundTickets DELETEs /raffles/{id}/entries/{discordUserId}", async () => {
    mockFetchOnce({ ok: true, status: 204, body: null })
    await refundTickets("token", "venue-1", 1, "555")
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/raffles/1/entries/555")
    expect(options.method).toBe("DELETE")
  })

  it("rollRaffle POSTs /raffles/{id}/roll", async () => {
    mockFetchOnce({
      ok: true,
      status: 200,
      body: { winners: [{ discord_user_id: "555", winner_rank: 1 }], ticket_count: 10, pot: 1_000_000, winners_take: 500_000, venue_take: 500_000 },
    })
    const result = await rollRaffle("token", "venue-1", 1)
    expect(result.pot).toBe(1_000_000)
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/raffles/1/roll")
    expect(options.method).toBe("POST")
  })
})

describe("Service categories API", () => {
  const sampleCategory: ServiceCategoryRow = { id: 1, name: "Drinks", sort_order: 0 }

  it("listServiceCategories GETs /venues/{venueId}/services/categories", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [sampleCategory] })
    const result = await listServiceCategories("token", "venue-1")
    expect(result).toEqual([sampleCategory])
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/services/categories")
  })

  it("createServiceCategory POSTs to /venues/{venueId}/services/categories", async () => {
    mockFetchOnce({ ok: true, status: 201, body: sampleCategory })
    const result = await createServiceCategory("token", "venue-1", { name: "Drinks", sort_order: 0 })
    expect(result).toEqual(sampleCategory)
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/services/categories")
    expect(options.method).toBe("POST")
    expect(JSON.parse(options.body)).toEqual({ name: "Drinks", sort_order: 0 })
  })

  it("updateServiceCategory PATCHes /{id}", async () => {
    mockFetchOnce({ ok: true, status: 200, body: sampleCategory })
    const result = await updateServiceCategory("token", "venue-1", 1, { name: "Food & Drink" })
    expect(result).toEqual(sampleCategory)
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/services/categories/1")
    expect(options.method).toBe("PATCH")
    expect(JSON.parse(options.body)).toEqual({ name: "Food & Drink" })
  })

  it("deleteServiceCategory DELETEs /{id}", async () => {
    mockFetchOnce({ ok: true, status: 204, body: null })
    await deleteServiceCategory("token", "venue-1", 1)
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/services/categories/1")
    expect(options.method).toBe("DELETE")
  })
})

describe("Services API", () => {
  const sampleService: ServiceRow = {
    id: 1,
    name: "Cocktail",
    description: null,
    price_minor: 1000,
    category_id: 1,
    is_active: true,
    sort_order: 0,
    position_ids: [],
    inventory: null,
  }

  it("listServices GETs /venues/{venueId}/services", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [sampleService] })
    const result = await listServices("token", "venue-1")
    expect(result).toEqual([sampleService])
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/services")
  })

  it("createService POSTs to /venues/{venueId}/services", async () => {
    mockFetchOnce({ ok: true, status: 201, body: sampleService })
    const result = await createService("token", "venue-1", { name: "Cocktail", price_minor: 1000 })
    expect(result).toEqual(sampleService)
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/services")
    expect(options.method).toBe("POST")
    expect(JSON.parse(options.body)).toEqual({ name: "Cocktail", price_minor: 1000 })
  })

  it("deleteService DELETEs /{id}", async () => {
    mockFetchOnce({ ok: true, status: 204, body: null })
    await deleteService("token", "venue-1", 1)
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/services/1")
    expect(options.method).toBe("DELETE")
  })

  it("grantServicePosition POSTs to /{id}/positions", async () => {
    mockFetchOnce({ ok: true, status: 200, body: { ...sampleService, position_ids: [5] } })
    const result = await grantServicePosition("token", "venue-1", 1, 5)
    expect(result).toEqual({ ...sampleService, position_ids: [5] })
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/services/1/positions")
    expect(options.method).toBe("POST")
    expect(JSON.parse(options.body)).toEqual({ position_id: 5 })
  })

  it("revokeServicePosition DELETEs /{id}/positions/{positionId}", async () => {
    mockFetchOnce({ ok: true, status: 204, body: null })
    await revokeServicePosition("token", "venue-1", 1, 5)
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/services/1/positions/5")
    expect(options.method).toBe("DELETE")
  })

  it("linkServiceInventory PUTs /{id}/inventory", async () => {
    const sampleInventory = {
      service_id: 1,
      linked_item_id: 42,
      linked_item_name: "Vodka",
      linked_item_icon: 100,
      stock_count: 10,
      low_stock_threshold: 2,
      is_low: false,
      updated_at: "2026-01-01T00:00:00Z",
    }
    mockFetchOnce({ ok: true, status: 200, body: sampleInventory })
    const result = await linkServiceInventory("token", "venue-1", 1, { linked_item_id: 42 })
    expect(result).toEqual(sampleInventory)
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/services/1/inventory")
    expect(options.method).toBe("PUT")
    expect(JSON.parse(options.body)).toEqual({ linked_item_id: 42 })
  })

  it("createStockMovement POSTs to /{id}/inventory/movements", async () => {
    const sampleMovement: StockMovementRow = {
      id: 1,
      reason: "restock",
      delta: 10,
      transaction_id: null,
      actor_person_id: 3,
      note: null,
      created_at: "2026-01-01T00:00:00Z",
    }
    mockFetchOnce({ ok: true, status: 201, body: sampleMovement })
    const result = await createStockMovement("token", "venue-1", 1, { reason: "restock", delta: 10 })
    expect(result).toEqual(sampleMovement)
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/services/1/inventory/movements")
    expect(options.method).toBe("POST")
    expect(JSON.parse(options.body)).toEqual({ reason: "restock", delta: 10 })
  })

  it("getService GETs /venues/{venueId}/services/{id}", async () => {
    mockFetchOnce({ ok: true, status: 200, body: sampleService })
    const result = await getService("token", "venue-1", 1)
    expect(result).toEqual(sampleService)
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/services/1")
  })

  it("updateService PATCHes /venues/{venueId}/services/{id}", async () => {
    mockFetchOnce({ ok: true, status: 200, body: { ...sampleService, name: "Mocktail" } })
    const result = await updateService("token", "venue-1", 1, { name: "Mocktail" })
    expect(result).toEqual({ ...sampleService, name: "Mocktail" })
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/services/1")
    expect(options.method).toBe("PATCH")
    expect(JSON.parse(options.body)).toEqual({ name: "Mocktail" })
  })

  it("unlinkServiceInventory DELETEs /{id}/inventory", async () => {
    mockFetchOnce({ ok: true, status: 204, body: null })
    await unlinkServiceInventory("token", "venue-1", 1)
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/services/1/inventory")
    expect(options.method).toBe("DELETE")
  })

  it("setStock PUTs /{id}/inventory/stock", async () => {
    const sampleInventory = {
      service_id: 1,
      linked_item_id: 42,
      linked_item_name: "Vodka",
      linked_item_icon: 100,
      stock_count: 20,
      low_stock_threshold: 2,
      is_low: false,
      updated_at: "2026-01-01T00:00:00Z",
    }
    mockFetchOnce({ ok: true, status: 200, body: sampleInventory })
    const result = await setStock("token", "venue-1", 1, { stock_count: 20 })
    expect(result).toEqual(sampleInventory)
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/services/1/inventory/stock")
    expect(options.method).toBe("PUT")
    expect(JSON.parse(options.body)).toEqual({ stock_count: 20 })
  })

  it("listStockMovements GETs /{id}/inventory/movements with default limit=50", async () => {
    const sampleMovement: StockMovementRow = {
      id: 1,
      reason: "sale",
      delta: -1,
      transaction_id: 9,
      actor_person_id: null,
      note: null,
      created_at: "2026-01-01T00:00:00Z",
    }
    mockFetchOnce({ ok: true, status: 200, body: [sampleMovement] })
    const result = await listStockMovements("token", "venue-1", 1)
    expect(result).toEqual([sampleMovement])
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/services/1/inventory/movements")
    expect(url).toContain("limit=50")
  })
})

describe("Finance Transactions API", () => {
  const sampleTransaction: FinanceTransactionRow = {
    id: 1,
    kind: "sale",
    entry_type: "revenue",
    status: "posted",
    amount: 1000,
    category_id: null,
    event_id: null,
    service_id: 1,
    service_name: "Cocktail",
    membership_id: null,
    recorded_by_person_id: 3,
    customer_name: null,
    notes: null,
    idempotency_key: null,
    created_at: "2026-01-01T00:00:00Z",
    posted_at: "2026-01-01T00:00:00Z",
    posted_by_person_id: 3,
    voided_at: null,
    voided_by_person_id: null,
    void_reason: null,
  }

  it("listFinanceTransactions GETs with from/to/kind query params", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [sampleTransaction] })
    const result = await listFinanceTransactions("token", "venue-1", {
      from: "2026-01-01",
      to: "2026-01-31",
      kind: "tip",
    })
    expect(result).toEqual([sampleTransaction])
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/finance/transactions?")
    expect(url).toContain("from=2026-01-01")
    expect(url).toContain("to=2026-01-31")
    expect(url).toContain("kind=tip")
  })

  it("listFinanceTransactions omits kind when not passed", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [sampleTransaction] })
    await listFinanceTransactions("token", "venue-1", { from: "2026-01-01", to: "2026-01-31" })
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).not.toContain("kind")
  })

  it("listFinanceTransactions sends limit and before_id only when passed", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [] })
    await listFinanceTransactions("token", "venue-1", { from: "2026-01-01", to: "2026-01-31", limit: 50, beforeId: 7 })
    mockFetchOnce({ ok: true, status: 200, body: [] })
    await listFinanceTransactions("token", "venue-1", { from: "2026-01-01", to: "2026-01-31" })
    const calls = (fetch as ReturnType<typeof vi.fn>).mock.calls
    expect(calls[0][0]).toContain("limit=50")
    expect(calls[0][0]).toContain("before_id=7")
    expect(calls[1][0]).not.toContain("limit")
    expect(calls[1][0]).not.toContain("before_id")
  })

  it("createFinanceTransaction POSTs a sale transaction", async () => {
    mockFetchOnce({ ok: true, status: 201, body: sampleTransaction })
    const result = await createFinanceTransaction("token", "venue-1", {
      kind: "sale",
      amount: 1000,
      service_id: 1,
    })
    expect(result).toEqual(sampleTransaction)
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/finance/transactions")
    expect(options.method).toBe("POST")
    expect(JSON.parse(options.body)).toEqual({ kind: "sale", amount: 1000, service_id: 1 })
  })

  it("updateFinanceTransaction PATCHes /{id}", async () => {
    mockFetchOnce({ ok: true, status: 200, body: { ...sampleTransaction, notes: "comped" } })
    const result = await updateFinanceTransaction("token", "venue-1", 1, { notes: "comped" })
    expect(result).toEqual({ ...sampleTransaction, notes: "comped" })
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/finance/transactions/1")
    expect(options.method).toBe("PATCH")
    expect(JSON.parse(options.body)).toEqual({ notes: "comped" })
  })

  it("voidFinanceTransaction POSTs /{id}/void with a reason", async () => {
    const voided = { ...sampleTransaction, voided_at: "2026-01-02T00:00:00Z", voided_by_person_id: 3, void_reason: "refund" }
    mockFetchOnce({ ok: true, status: 200, body: voided })
    const result = await voidFinanceTransaction("token", "venue-1", 1, { reason: "refund" })
    expect(result).toEqual(voided)
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/finance/transactions/1/void")
    expect(options.method).toBe("POST")
    expect(JSON.parse(options.body)).toEqual({ reason: "refund" })
  })
})

describe("Reaction Role Panels API", () => {
  const samplePanel: PanelRow = {
    id: 1,
    title: "Pronouns",
    description: null,
    thumbnail_url: null,
    color: null,
    message_type: "normal",
    options: [{ id: 1, role_id: "111", label: "she/her", emoji: null, sort_order: 0 }],
    created_at: "2026-09-22T00:00:00Z",
    updated_at: "2026-09-22T00:00:00Z",
  }

  it("listPanels GETs the venue's panels", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [samplePanel] })
    const result = await listPanels("token", "venue-1")
    expect(result).toEqual([samplePanel])
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/reaction-role-panels")
  })

  it("createPanel POSTs to /venues/{venueId}/reaction-role-panels", async () => {
    mockFetchOnce({ ok: true, status: 201, body: samplePanel })
    const result = await createPanel("token", "venue-1", { title: "Pronouns" })
    expect(result).toEqual(samplePanel)
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/reaction-role-panels")
    expect(options.method).toBe("POST")
  })

  it("getPanel GETs /reaction-role-panels/{id}", async () => {
    mockFetchOnce({ ok: true, status: 200, body: samplePanel })
    await getPanel("token", "venue-1", 1)
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/reaction-role-panels/1")
  })

  it("updatePanel PATCHes /reaction-role-panels/{id}", async () => {
    mockFetchOnce({ ok: true, status: 200, body: samplePanel })
    await updatePanel("token", "venue-1", 1, { title: "Updated" })
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/reaction-role-panels/1")
    expect(options.method).toBe("PATCH")
  })

  it("deletePanel DELETEs /reaction-role-panels/{id}", async () => {
    mockFetchOnce({ ok: true, status: 204, body: null })
    await deletePanel("token", "venue-1", 1)
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/reaction-role-panels/1")
    expect(options.method).toBe("DELETE")
  })

  it("addPanelOption POSTs /reaction-role-panels/{id}/options", async () => {
    mockFetchOnce({ ok: true, status: 201, body: samplePanel.options[0] })
    await addPanelOption("token", "venue-1", 1, { role_id: "111", label: "she/her" })
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/reaction-role-panels/1/options")
    expect(options.method).toBe("POST")
  })

  it("updatePanelOption PATCHes /reaction-role-panels/{id}/options/{optionId}", async () => {
    mockFetchOnce({ ok: true, status: 200, body: samplePanel.options[0] })
    await updatePanelOption("token", "venue-1", 1, 1, { label: "she/they" })
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/reaction-role-panels/1/options/1")
    expect(options.method).toBe("PATCH")
  })

  it("deletePanelOption DELETEs /reaction-role-panels/{id}/options/{optionId}", async () => {
    mockFetchOnce({ ok: true, status: 204, body: null })
    await deletePanelOption("token", "venue-1", 1, 1)
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/reaction-role-panels/1/options/1")
    expect(options.method).toBe("DELETE")
  })

  it("applyPanelTemplate POSTs /reaction-role-panels/from-template and tolerates a 202 empty body", async () => {
    ;(fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      status: 202,
      json: async () => {
        throw new Error("should not be called for a 202")
      },
      text: async () => "",
    } as unknown as Response)
    await applyPanelTemplate("token", "venue-1", { template_id: 1, channel_id: "222" })
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/reaction-role-panels/from-template")
    expect(options.method).toBe("POST")
  })

  it("postPanel POSTs /reaction-role-panels/{id}/posts and tolerates a 202 empty body", async () => {
    ;(fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      status: 202,
      json: async () => {
        throw new Error("should not be called for a 202")
      },
      text: async () => "",
    } as unknown as Response)
    await postPanel("token", "venue-1", 1, { channel_id: "222" })
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/reaction-role-panels/1/posts")
    expect(options.method).toBe("POST")
  })

  it("listPanelPosts GETs /reaction-role-panels/{id}/posts", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [] })
    await listPanelPosts("token", "venue-1", 1)
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/reaction-role-panels/1/posts")
  })

  it("listReactionRoleTemplates GETs the flat, non-venue-scoped /reaction-role-templates", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [] })
    await listReactionRoleTemplates("token")
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/reaction-role-templates")
    expect(url).not.toContain("/venues/")
  })
})

describe("finance summary and on-now shifts", () => {
  it("getFinanceSummary GETs the summary for a window", async () => {
    const summary = {
      window_from: "2026-01-01T00:00:00Z",
      window_to: "2026-01-08T00:00:00Z",
      total_revenue: 5000,
      total_expense: 0,
      total_payout: 0,
      net: 5000,
      transaction_count: 2,
      category_totals: [],
    }
    mockFetchOnce({ ok: true, status: 200, body: summary })
    const result = await getFinanceSummary("token", "venue-1", {
      from: "2026-01-01T00:00:00.000Z",
      to: "2026-01-08T00:00:00.000Z",
    })
    expect(result).toEqual(summary)
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/finance/transactions/summary?")
    expect(url).toContain("from=2026-01-01T00%3A00%3A00.000Z")
    expect(url).toContain("to=2026-01-08T00%3A00%3A00.000Z")
  })

  it("listShiftsOnNow GETs /shifts/now", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [] })
    const result = await listShiftsOnNow("token", "venue-1")
    expect(result).toEqual([])
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toMatch(/\/venues\/venue-1\/shifts\/now$/)
  })

  const board = (id: number): BoardShift => ({
    id,
    event_position_id: 3,
    starts_at: "2026-10-11T19:00:00Z",
    ends_at: "2026-10-11T23:00:00Z",
    capacity: 2,
    cancelled_at: null,
    cancel_reason: null,
    taken: 1,
    pending: 0,
    event_id: 9,
    event_title: "Masquerade",
    position_id: 4,
    position_name: "Bartender",
  })

  it("listShiftBoard GETs /event-shifts with open_only", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [board(20)] })
    const result = await listShiftBoard("token", "venue-1", {
      from: "2026-10-01T00:00:00.000Z",
      to: "2026-10-08T00:00:00.000Z",
      openOnly: true,
    })
    expect(result[0].position_name).toBe("Bartender")
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toMatch(/\/venues\/venue-1\/event-shifts\?/)
    expect(url).toContain("open_only=true")
  })

  it("listShiftBoardChunked splits a long window into 60-day requests and drops repeats", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [board(20), board(21)] })
    mockFetchOnce({ ok: true, status: 200, body: [board(21), board(22)] })
    const result = await listShiftBoardChunked("token", "venue-1", {
      from: "2026-01-01T00:00:00.000Z",
      to: "2026-04-01T00:00:00.000Z",
      openOnly: true,
    })
    expect((fetch as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(2)
    expect(result.map((shift) => shift.id).sort()).toEqual([20, 21, 22])
  })

  it("joinEventShift POSTs to the event shift's join path", async () => {
    mockFetchOnce({ ok: true, status: 201, body: { id: 41, status: "pending_approval" } })
    await joinEventShift("token", "venue-1", 20)
    const [url, init] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toMatch(/\/venues\/venue-1\/event-shifts\/20\/join$/)
    expect(init.method).toBe("POST")
  })

  it("getEventRoster GETs the event's roster", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [] })
    expect(await getEventRoster("token", "venue-1", 9)).toEqual([])
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toMatch(/\/venues\/venue-1\/events\/9\/roster$/)
  })

  it.each([
    ["addEventPosition", () => addEventPosition("token", "venue-1", 9, 4), "POST", "/events/9/positions", { position_id: 4 }],
    ["removeEventPosition", () => removeEventPosition("token", "venue-1", 9, 3), "DELETE", "/events/9/positions/3", undefined],
    [
      "addEventShift",
      () => addEventShift("token", "venue-1", 9, 3, { starts_at: "2026-10-11T19:00:00Z", ends_at: "2026-10-11T23:00:00Z", capacity: 2 }),
      "POST",
      "/events/9/positions/3/shifts",
      { starts_at: "2026-10-11T19:00:00Z", ends_at: "2026-10-11T23:00:00Z", capacity: 2 },
    ],
    ["cancelEventShift", () => cancelEventShift("token", "venue-1", 20, "Rained out"), "POST", "/event-shifts/20/cancel", { reason: "Rained out" }],
    ["deleteEventShift", () => deleteEventShift("token", "venue-1", 20), "DELETE", "/event-shifts/20", undefined],
    ["assignEventShift", () => assignEventShift("token", "venue-1", 20, 3), "POST", "/event-shifts/20/assign", { membership_id: 3 }],
  ])("%s sends the right request", async (_name, call, method, path, body) => {
    mockFetchOnce({ ok: true, status: 200, body: null })
    await call()
    const [url, init] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toMatch(new RegExp(`/venues/venue-1${path}$`))
    expect(init.method).toBe(method)
    expect(init.body === undefined ? undefined : JSON.parse(init.body)).toEqual(body)
  })

  it("withdrawShift POSTs to the shift's withdraw path", async () => {
    mockFetchOnce({ ok: true, status: 200, body: { id: 41, status: "cancelled" } })
    await withdrawShift("token", "venue-1", 41)
    const [url, init] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toMatch(/\/venues\/venue-1\/shifts\/41\/withdraw$/)
    expect(init.method).toBe("POST")
  })
})

describe("Shift settings API", () => {
  const settings = {
    approval_required: true,
    lockout_minutes: null,
    qualification_required: false,
    start_reminder_minutes: null,
  }

  it("getShiftSettings GETs /shifts/settings", async () => {
    mockFetchOnce({ ok: true, status: 200, body: settings })
    expect(await getShiftSettings("token", "venue-1")).toEqual(settings)
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toMatch(/\/venues\/venue-1\/shifts\/settings$/)
    expect(options.method).toBeUndefined()
  })

  it("updateShiftSettings PATCHes the setting and can clear the backlog", async () => {
    mockFetchOnce({ ok: true, status: 200, body: { ...settings, approval_required: false } })
    await updateShiftSettings(
      "token",
      "venue-1",
      { approval_required: false },
      { approvePending: true }
    )
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toMatch(/\/venues\/venue-1\/shifts\/settings\?approve_pending=true$/)
    expect(options.method).toBe("PATCH")
    expect(options.body).toBe('{"approval_required":false}')
  })

  it("does not send approve_pending unless asked", async () => {
    mockFetchOnce({ ok: true, status: 200, body: settings })
    await updateShiftSettings("token", "venue-1", { approval_required: true })
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toMatch(/\/venues\/venue-1\/shifts\/settings$/)
  })
})

describe("Events API reads", () => {
  const eventRow: EventRow = {
    id: 7,
    title: "Karaoke Night",
    description: null,
    event_type: "PERFORMANCE",
    location: null,
    image_url: null,
    starts_at: "2026-10-03T19:00:00Z",
    ends_at: "2026-10-03T22:00:00Z",
    scheduled_at: null,
    published_at: "2026-09-30T12:00:00Z",
    cancelled_at: null,
    cancel_reason: null,
    archived_at: null,
    recurrence_rule_id: null,
    partake_event_id: null,
    created_by_person_id: 3,
    created_at: "2026-09-30T11:00:00Z",
    updated_at: "2026-09-30T12:00:00Z",
  }

  it("listEvents GETs the window and can include cancelled events", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [] })
    await listEvents("token", "venue-1", {
      from: "2026-10-01T00:00:00Z",
      to: "2026-10-08T00:00:00Z",
      includeCancelled: true,
    })
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/events?")
    expect(url).toContain("from=2026-10-01T00%3A00%3A00Z")
    expect(url).toContain("to=2026-10-08T00%3A00%3A00Z")
    expect(url).toContain("include_cancelled=true")
  })

  it("listEvents leaves include_cancelled off by default", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [] })
    await listEvents("token", "venue-1", { from: "2026-10-01T00:00:00Z", to: "2026-10-08T00:00:00Z" })
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).not.toContain("include_cancelled")
  })

  it("getEvent GETs /events/{id}", async () => {
    mockFetchOnce({ ok: true, status: 200, body: eventRow })
    const result = await getEvent("token", "venue-1", 7)
    expect(result).toEqual(eventRow)
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toMatch(/\/venues\/venue-1\/events\/7$/)
  })
})

describe("Events API writes", () => {
  const eventRow: EventRow = {
    id: 7,
    title: "Karaoke Night",
    description: null,
    event_type: "PERFORMANCE",
    location: null,
    image_url: null,
    starts_at: "2026-10-03T19:00:00Z",
    ends_at: "2026-10-03T22:00:00Z",
    scheduled_at: null,
    published_at: null,
    cancelled_at: null,
    cancel_reason: null,
    archived_at: null,
    recurrence_rule_id: null,
    partake_event_id: null,
    created_by_person_id: 3,
    created_at: "2026-09-30T11:00:00Z",
    updated_at: "2026-09-30T11:00:00Z",
  }

  const lastCall = () => (fetch as ReturnType<typeof vi.fn>).mock.calls[0]

  it("createEvent POSTs the event", async () => {
    mockFetchOnce({ ok: true, status: 201, body: eventRow })
    const result = await createEvent("token", "venue-1", {
      title: "Karaoke Night",
      event_type: "PERFORMANCE",
      starts_at: "2026-10-03T19:00:00Z",
      ends_at: "2026-10-03T22:00:00Z",
      publish: true,
    })
    expect(result).toEqual(eventRow)
    const [url, init] = lastCall()
    expect(url).toMatch(/\/venues\/venue-1\/events$/)
    expect(init.method).toBe("POST")
    expect(JSON.parse(init.body)).toEqual({
      title: "Karaoke Night",
      event_type: "PERFORMANCE",
      starts_at: "2026-10-03T19:00:00Z",
      ends_at: "2026-10-03T22:00:00Z",
      publish: true,
    })
  })

  it("createEventSeries POSTs to /events/series and returns the rule and seed", async () => {
    const rule = {
      interval: "weekly",
      weekday: 4,
      day_of_month: null,
      week_of_month: null,
      start_minute_of_day: 1140,
      duration_minutes: 180,
      timezone: "UTC",
      anchor_date: "2026-10-02",
      ends_on: null,
      ends_after_count: null,
      enabled: true,
    }
    mockFetchOnce({ ok: true, status: 201, body: { rule, seed: eventRow } })
    const result = await createEventSeries("token", "venue-1", {
      title: "Karaoke Night",
      interval: "weekly",
      weekday: 4,
      start_minute_of_day: 1140,
      duration_minutes: 180,
      anchor_date: "2026-10-02",
    })
    expect(result.rule.interval).toBe("weekly")
    expect(result.seed.id).toBe(7)
    const [url, init] = lastCall()
    expect(url).toMatch(/\/venues\/venue-1\/events\/series$/)
    expect(init.method).toBe("POST")
  })

  it("materializeEvent POSTs the rule and scheduled time", async () => {
    mockFetchOnce({ ok: true, status: 200, body: eventRow })
    await materializeEvent("token", "venue-1", { recurrence_rule_id: 5, scheduled_at: "2026-10-09T19:00:00Z" })
    const [url, init] = lastCall()
    expect(url).toMatch(/\/venues\/venue-1\/events\/materialize$/)
    expect(JSON.parse(init.body)).toEqual({ recurrence_rule_id: 5, scheduled_at: "2026-10-09T19:00:00Z" })
  })

  it("endEventSeries POSTs to /series/{rule}/end and returns the cancelled count", async () => {
    mockFetchOnce({ ok: true, status: 200, body: { cancelled: 3 } })
    const result = await endEventSeries("token", "venue-1", 5, { cancel_future: true, reason: "Moving venue" })
    expect(result).toEqual({ cancelled: 3 })
    const [url, init] = lastCall()
    expect(url).toMatch(/\/venues\/venue-1\/events\/series\/5\/end$/)
    expect(JSON.parse(init.body)).toEqual({ cancel_future: true, reason: "Moving venue" })
  })

  it("updateEvent PATCHes only the given fields", async () => {
    mockFetchOnce({ ok: true, status: 200, body: eventRow })
    await updateEvent("token", "venue-1", 7, { title: "Karaoke Night 2" })
    const [url, init] = lastCall()
    expect(url).toMatch(/\/venues\/venue-1\/events\/7$/)
    expect(init.method).toBe("PATCH")
    expect(JSON.parse(init.body)).toEqual({ title: "Karaoke Night 2" })
  })

  it("publishEvent POSTs to /publish with no body", async () => {
    mockFetchOnce({ ok: true, status: 200, body: eventRow })
    await publishEvent("token", "venue-1", 7)
    const [url, init] = lastCall()
    expect(url).toMatch(/\/venues\/venue-1\/events\/7\/publish$/)
    expect(init.method).toBe("POST")
    expect(init.body).toBeUndefined()
  })

  it("cancelEvent POSTs the reason", async () => {
    mockFetchOnce({ ok: true, status: 200, body: eventRow })
    await cancelEvent("token", "venue-1", 7, { reason: "Host unwell" })
    const [url, init] = lastCall()
    expect(url).toMatch(/\/venues\/venue-1\/events\/7\/cancel$/)
    expect(JSON.parse(init.body)).toEqual({ reason: "Host unwell" })
  })

  it("deleteEvent DELETEs and returns nothing", async () => {
    ;(fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ ok: true, status: 204, text: async () => "" } as unknown as Response)
    await expect(deleteEvent("token", "venue-1", 7)).resolves.toBeNull()
    const [url, init] = lastCall()
    expect(url).toMatch(/\/venues\/venue-1\/events\/7$/)
    expect(init.method).toBe("DELETE")
  })
})

describe("FFXIV Venues link API", () => {
  const link: ListingLinkRow = {
    ffxivvenues_id: "abc123",
    linked_at: "2026-09-26T10:00:00Z",
    last_synced_at: null,
    unlinked_at: null,
  }

  it("listMyFfxivListings GETs /ffxivvenues/mine", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [{ id: "abc123", name: "The Lounge", data_center: "Aether", world: "Sargatanas" }] })
    const result = await listMyFfxivListings("token")
    expect(result).toHaveLength(1)
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/ffxivvenues/mine")
  })

  it("getFfxivLink returns the link row", async () => {
    mockFetchOnce({ ok: true, status: 200, body: link })
    expect(await getFfxivLink("token", "venue-1")).toEqual(link)
    const [url] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/ffxivvenues")
  })

  it("getFfxivLink returns null on 404", async () => {
    mockFetchOnce({ ok: false, status: 404, body: { detail: "not linked" } })
    expect(await getFfxivLink("token", "venue-1")).toBeNull()
  })

  it("getFfxivLink rethrows other errors", async () => {
    mockFetchOnce({ ok: false, status: 502, body: { detail: "upstream" } })
    await expect(getFfxivLink("token", "venue-1")).rejects.toBeInstanceOf(XvmApiError)
  })

  it("linkFfxivListing POSTs the listing id", async () => {
    mockFetchOnce({ ok: true, status: 201, body: { hours_imported: 3, hours_skipped: 0, profile_updated: true, unlinked: false, synced_at: null } })
    await linkFfxivListing("token", "venue-1", "abc123")
    const [url, init] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/ffxivvenues/link")
    expect(init.method).toBe("POST")
    expect(JSON.parse(init.body)).toEqual({ ffxivvenues_id: "abc123" })
  })

  it("syncFfxivListing POSTs to /sync", async () => {
    mockFetchOnce({ ok: true, status: 200, body: { hours_imported: 3, hours_skipped: 0, profile_updated: false, unlinked: false, synced_at: null } })
    await syncFfxivListing("token", "venue-1")
    const [url, init] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/ffxivvenues/sync")
    expect(init.method).toBe("POST")
  })

  it("unlinkFfxivListing DELETEs the link", async () => {
    ;(fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ ok: true, status: 204, text: async () => "" } as unknown as Response)
    await expect(unlinkFfxivListing("token", "venue-1")).resolves.toBeNull()
    const [url, init] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toContain("/venues/venue-1/ffxivvenues/link")
    expect(init.method).toBe("DELETE")
  })
})

describe("Patron logs API", () => {
  const lastCall = () => (fetch as ReturnType<typeof vi.fn>).mock.calls[0]

  it("logPatronVisit POSTs the crossing and returns the API's event tag", async () => {
    const logged = { id: 5, deduped: false, action: "enter", was_working: false, event_id: 12 }
    mockFetchOnce({ ok: true, status: 201, body: logged })
    const result = await logPatronVisit("token", "venue-1", {
      character_name: "Test Char",
      world: "Cactuar",
      action: "enter",
      ts: "2026-10-03T19:05:00Z",
    })
    expect(result).toEqual(logged)
    const [url, init] = lastCall()
    expect(url).toMatch(/\/venues\/venue-1\/patrons\/visits$/)
    expect(init.method).toBe("POST")
    expect(JSON.parse(init.body)).toEqual({
      character_name: "Test Char",
      world: "Cactuar",
      action: "enter",
      ts: "2026-10-03T19:05:00Z",
    })
  })

  it("listPatronLogs sends only the filters it is given", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [] })
    await listPatronLogs("token", "venue-1", { from: "2026-10-01T00:00:00Z", to: "2026-10-02T00:00:00Z", limit: 50 })
    const url = new URL(lastCall()[0])
    expect(url.pathname).toMatch(/\/venues\/venue-1\/patrons\/logs$/)
    expect(Object.fromEntries(url.searchParams)).toEqual({
      from: "2026-10-01T00:00:00Z",
      to: "2026-10-02T00:00:00Z",
      limit: "50",
    })
  })

  it("listPatronLogs filters by event id without a window", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [] })
    await listPatronLogs("token", "venue-1", { eventId: 12 })
    expect(new URL(lastCall()[0]).searchParams.get("event_id")).toBe("12")
  })

  it("listPatronLogs sends the paging cursor", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [] })
    await listPatronLogs("token", "venue-1", { eventId: 12, classification: "patron", before: 340, limit: 200 })
    expect(Object.fromEntries(new URL(lastCall()[0]).searchParams)).toEqual({
      event_id: "12",
      classification: "patron",
      before: "340",
      limit: "200",
    })
  })

  it("getPatronLogSummary reads one event's door summary", async () => {
    const summary = { event_id: 12, attendance: 40, entries: 55, exits: 30, peak_occupancy: 28 }
    mockFetchOnce({ ok: true, status: 200, body: summary })
    await expect(getPatronLogSummary("token", "venue-1", 12)).resolves.toEqual(summary)
    const url = new URL(lastCall()[0])
    expect(url.pathname).toMatch(/\/venues\/venue-1\/patrons\/logs\/summary$/)
    expect(url.searchParams.get("event_id")).toBe("12")
  })

  it("listMyAnnouncements reads the caller's live banner", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [] })
    await expect(listMyAnnouncements("token")).resolves.toEqual([])
    expect(new URL(lastCall()[0]).pathname).toMatch(/\/me\/announcements$/)
  })

  it("dismissAnnouncement posts to the dismiss path", async () => {
    mockFetchOnce({ ok: true, status: 204, body: null })
    await dismissAnnouncement("token", 5)
    const [url, init] = lastCall()
    expect(new URL(url).pathname).toMatch(/\/me\/announcements\/5\/dismiss$/)
    expect(init.method).toBe("POST")
  })

  it("listAnnouncements reads the admin list", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [] })
    await listAnnouncements("token")
    expect(new URL(lastCall()[0]).pathname).toMatch(/\/admin\/announcements$/)
  })

  it("createAnnouncement posts the announcement", async () => {
    mockFetchOnce({ ok: true, status: 201, body: { id: 1 } })
    await createAnnouncement("token", { title: "T", message: "M", link: null, link_label: null, expires_at: null })
    const [url, init] = lastCall()
    expect(new URL(url).pathname).toMatch(/\/admin\/announcements$/)
    expect(init.method).toBe("POST")
    expect(JSON.parse(init.body)).toEqual({ title: "T", message: "M", link: null, link_label: null, expires_at: null })
  })

  it("deleteAnnouncement deletes by numeric id", async () => {
    mockFetchOnce({ ok: true, status: 204, body: null })
    await deleteAnnouncement("token", 7)
    const [url, init] = lastCall()
    expect(new URL(url).pathname).toMatch(/\/admin\/announcements\/7$/)
    expect(init.method).toBe("DELETE")
  })

  it("listShouts reads the caller's saved shouts", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [] })
    await expect(listShouts("token")).resolves.toEqual([])
    expect(new URL(lastCall()[0]).pathname).toMatch(/\/me\/shouts$/)
  })

  it("createShout posts the shout and leaves unset catalog ids out", async () => {
    mockFetchOnce({ ok: true, status: 201, body: { id: 1 } })
    await createShout("token", { label: "Open", fields: { a: 1 }, template_id: "open-now" })
    const [url, init] = lastCall()
    expect(new URL(url).pathname).toMatch(/\/me\/shouts$/)
    expect(init.method).toBe("POST")
    expect(JSON.parse(init.body)).toEqual({ label: "Open", fields: { a: 1 }, template_id: "open-now" })
  })

  it("deleteShout deletes by numeric id", async () => {
    mockFetchOnce({ ok: true, status: 204, body: null })
    await deleteShout("token", 9)
    const [url, init] = lastCall()
    expect(new URL(url).pathname).toMatch(/\/me\/shouts\/9$/)
    expect(init.method).toBe("DELETE")
  })

  it("listMyCharacters reads the caller's linked characters", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [] })
    await expect(listMyCharacters("token")).resolves.toEqual([])
    expect(new URL(lastCall()[0]).pathname).toMatch(/\/me\/characters$/)
  })

  it("listMyVenues reads the venues the caller currently works at", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [] })
    await expect(listMyVenues("token")).resolves.toEqual([])
    expect(new URL(lastCall()[0]).pathname).toMatch(/\/me\/venues$/)
  })

  it("linkMyCharacter posts the name and world", async () => {
    mockFetchOnce({ ok: true, status: 201, body: { id: 1 } })
    await linkMyCharacter("token", { character_name: "Test Char", world: "Lich" })
    const [url, init] = lastCall()
    expect(new URL(url).pathname).toMatch(/\/me\/characters$/)
    expect(init.method).toBe("POST")
    expect(JSON.parse(init.body)).toEqual({ character_name: "Test Char", world: "Lich" })
  })

  it("submitFeedback posts the report to the caller's feedback", async () => {
    mockFetchOnce({ ok: true, status: 201, body: { id: 1 } })
    await submitFeedback("token", { category: "bug_report", subject: "Broken", description: "It does nothing." })
    const [url, init] = lastCall()
    expect(new URL(url).pathname).toMatch(/\/me\/feedback$/)
    expect(init.method).toBe("POST")
    expect(JSON.parse(init.body)).toEqual({ category: "bug_report", subject: "Broken", description: "It does nothing." })
  })

  it("listMyFeedback asks for the largest page", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [] })
    await expect(listMyFeedback("token")).resolves.toEqual([])
    const url = new URL(lastCall()[0])
    expect(url.pathname).toMatch(/\/me\/feedback$/)
    expect(url.searchParams.get("limit")).toBe("200")
  })

  it("listAdminFeedback sends the filters it was given and the largest page", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [] })
    await listAdminFeedback("token", { status: "in_progress", category: "bug_report" })
    const url = new URL(lastCall()[0])
    expect(url.pathname).toMatch(/\/admin\/feedback$/)
    expect(url.searchParams.get("status")).toBe("in_progress")
    expect(url.searchParams.get("category")).toBe("bug_report")
    expect(url.searchParams.get("limit")).toBe("200")
  })

  it("listAdminFeedback leaves filters out when none are given", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [] })
    await listAdminFeedback("token")
    const url = new URL(lastCall()[0])
    expect(url.searchParams.has("status")).toBe(false)
    expect(url.searchParams.has("category")).toBe(false)
  })

  it("triageFeedback patches the report by numeric id", async () => {
    mockFetchOnce({ ok: true, status: 200, body: { id: 9 } })
    await triageFeedback("token", 9, { status: "planned", admin_notes: "Scheduled" })
    const [url, init] = lastCall()
    expect(new URL(url).pathname).toMatch(/\/admin\/feedback\/9$/)
    expect(init.method).toBe("PATCH")
    expect(JSON.parse(init.body)).toEqual({ status: "planned", admin_notes: "Scheduled" })
  })

  it("unlinkMyCharacter deletes by numeric id", async () => {
    mockFetchOnce({ ok: true, status: 204, body: null })
    await unlinkMyCharacter("token", 9)
    const [url, init] = lastCall()
    expect(new URL(url).pathname).toMatch(/\/me\/characters\/9$/)
    expect(init.method).toBe("DELETE")
  })

  it("reissueInvite posts to the invite's reissue path and returns the new token", async () => {
    mockFetchOnce({ ok: true, status: 200, body: { id: 9, token: "fresh" } })
    await expect(reissueInvite("token", "venue-1", 9)).resolves.toMatchObject({ id: 9, token: "fresh" })
    const [url, init] = lastCall()
    expect(new URL(url).pathname).toMatch(/\/venues\/venue-1\/invites\/9\/reissue$/)
    expect(init.method).toBe("POST")
  })

  it("getVenueFollowers reads the count with a small page by default", async () => {
    mockFetchOnce({ ok: true, status: 200, body: { count: 4, followers: [] } })
    await expect(getVenueFollowers("token", "venue-1")).resolves.toEqual({ count: 4, followers: [] })
    const url = new URL(lastCall()[0])
    expect(url.pathname).toMatch(/\/venues\/venue-1\/followers$/)
    expect(url.searchParams.get("limit")).toBe("1")
  })

  it("listMyFollows reads the caller's follows with the largest page by default", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [] })
    await expect(listMyFollows("token")).resolves.toEqual([])
    const url = new URL(lastCall()[0])
    expect(url.pathname).toMatch(/\/me\/follows$/)
    expect(url.searchParams.get("limit")).toBe("200")
  })

  it("followVenue puts an empty body so an existing visibility choice is kept", async () => {
    mockFetchOnce({ ok: true, status: 201, body: { venue_id: "venue-1" } })
    await expect(followVenue("token", "venue-1")).resolves.toMatchObject({ venue_id: "venue-1" })
    const [url, init] = lastCall()
    expect(new URL(url).pathname).toMatch(/\/me\/follows\/venue-1$/)
    expect(init.method).toBe("PUT")
    expect(JSON.parse(init.body)).toEqual({})
  })

  it("unfollowVenue deletes by venue id", async () => {
    mockFetchOnce({ ok: true, status: 204, body: null })
    await unfollowVenue("token", "venue-1")
    const [url, init] = lastCall()
    expect(new URL(url).pathname).toMatch(/\/me\/follows\/venue-1$/)
    expect(init.method).toBe("DELETE")
  })

  it("listMyNotifications asks for the given page size", async () => {
    mockFetchOnce({ ok: true, status: 200, body: { notifications: [], unread_count: 0 } })
    await expect(listMyNotifications("token", 10)).resolves.toEqual({ notifications: [], unread_count: 0 })
    const url = new URL(lastCall()[0])
    expect(url.pathname).toMatch(/\/me\/notifications$/)
    expect(url.searchParams.get("limit")).toBe("10")
  })

  it("markNotificationsRead sends the given ids", async () => {
    mockFetchOnce({ ok: true, status: 200, body: { updated: 2 } })
    await expect(markNotificationsRead("token", [3, 4])).resolves.toEqual({ updated: 2 })
    const [url, init] = lastCall()
    expect(new URL(url).pathname).toMatch(/\/me\/notifications\/read$/)
    expect(init.method).toBe("PATCH")
    expect(JSON.parse(init.body)).toEqual({ ids: [3, 4] })
  })

  it("markNotificationsRead sends null ids to mark everything", async () => {
    mockFetchOnce({ ok: true, status: 200, body: { updated: 9 } })
    await markNotificationsRead("token")
    expect(JSON.parse(lastCall()[1].body)).toEqual({ ids: null })
  })

  it("getPublicEventsForIds chunks the ids by 50 and merges, dropping a failed chunk", async () => {
    const ids = Array.from({ length: 51 }, (_, i) => `v${i}`)
    mockFetchOnce({ ok: true, status: 200, body: { venues: { v0: { live: null, upcoming: [] } } } })
    mockFetchOnce({ ok: false, status: 500, body: "boom" })
    await expect(getPublicEventsForIds(ids)).resolves.toEqual({ v0: { live: null, upcoming: [] } })
    expect(new URL((fetch as ReturnType<typeof vi.fn>).mock.calls[1][0]).searchParams.get("ids")).toBe("v50")
  })

  it("getPublicVenueBySlug reads the profile by slug", async () => {
    mockFetchOnce({ ok: true, status: 200, body: { id: "v1", slug: "beta-bar" } })
    await expect(getPublicVenueBySlug("beta-bar")).resolves.toMatchObject({ id: "v1" })
    expect(new URL(lastCall()[0]).pathname).toMatch(/\/public\/venues\/by-slug\/beta-bar$/)
  })

  it("getPublicEvents reads one venue's live and upcoming events", async () => {
    mockFetchOnce({ ok: true, status: 200, body: { live: null, upcoming: [] } })
    await expect(getPublicEvents("v1")).resolves.toEqual({ live: null, upcoming: [] })
    expect(new URL(lastCall()[0]).pathname).toMatch(/\/public\/venues\/v1\/events$/)
  })

  it("listPublicDirectory sends the data centre and stops on a short page", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [{ id: "a" }] })
    await expect(listPublicDirectory({ dataCenter: "Light" })).resolves.toEqual([{ id: "a" }])
    const url = new URL(lastCall()[0])
    expect(url.pathname).toMatch(/\/public\/venues\/directory$/)
    expect(url.searchParams.get("data_center")).toBe("Light")
    expect(url.searchParams.get("limit")).toBe("50")
  })

  it("listPublicDirectory pages by the last id of a full page", async () => {
    const full = Array.from({ length: 50 }, (_, i) => ({ id: `v${i}` }))
    mockFetchOnce({ ok: true, status: 200, body: full })
    mockFetchOnce({ ok: true, status: 200, body: [{ id: "last" }] })
    const rows = await listPublicDirectory()
    expect(rows).toHaveLength(51)
    expect(new URL((fetch as ReturnType<typeof vi.fn>).mock.calls[1][0]).searchParams.get("before_id")).toBe("v49")
  })

  it("listPublicDirectory asks for no more than the limit", async () => {
    mockFetchOnce({ ok: true, status: 200, body: Array.from({ length: 20 }, (_, i) => ({ id: `v${i}` })) })
    await listPublicDirectory({ limit: 20 })
    expect(new URL(lastCall()[0]).searchParams.get("limit")).toBe("20")
  })

  it("listPatronLogs sends the character filter", async () => {
    mockFetchOnce({ ok: true, status: 200, body: [] })
    await listPatronLogs("token", "venue-1", { from: "a", to: "b", character: "Test Char", classification: "staff" })
    const params = new URL(lastCall()[0]).searchParams
    expect(params.get("character")).toBe("Test Char")
    expect(params.get("classification")).toBe("staff")
  })

  it("reclassifyPatronLogs PATCHes the batch", async () => {
    mockFetchOnce({ ok: true, status: 200, body: { updated: 2 } })
    const result = await reclassifyPatronLogs("token", "venue-1", {
      log_ids: [1, 2],
      was_working: true,
      working_person_id: 9,
      reason: "on shift",
    })
    expect(result).toEqual({ updated: 2 })
    const [url, init] = lastCall()
    expect(url).toMatch(/\/venues\/venue-1\/patrons\/logs\/reclassify$/)
    expect(init.method).toBe("PATCH")
    expect(JSON.parse(init.body)).toEqual({ log_ids: [1, 2], was_working: true, working_person_id: 9, reason: "on shift" })
  })

  it("getPatronPresence GETs who is inside", async () => {
    const presence = { count: 1, present: [{ character_name: "A", world: "B", was_working: false, since: "2026-10-03T19:05:00Z" }] }
    mockFetchOnce({ ok: true, status: 200, body: presence })
    expect(await getPatronPresence("token", "venue-1")).toEqual(presence)
    expect(lastCall()[0]).toMatch(/\/venues\/venue-1\/patrons\/present$/)
  })
})

describe("Discord settings API", () => {
  const settings = { honeypot_channel_id: "1509616350337962024", events_channel_id: null, rooms_channel_id: null }

  it("getDiscordSettings GETs the venue's switches", async () => {
    mockFetchOnce({ ok: true, status: 200, body: settings })
    expect(await getDiscordSettings("token", "venue-1")).toEqual(settings)
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toMatch(/\/venues\/venue-1\/discord\/settings$/)
    expect(options.method).toBeUndefined()
  })

  it("updateDiscordSettings PUTs only the fields given, snowflakes as strings", async () => {
    mockFetchOnce({ ok: true, status: 200, body: settings })
    await updateDiscordSettings("token", "venue-1", { honeypot_channel_id: "1509616350337962024", events_channel_id: null })
    const [url, options] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toMatch(/\/venues\/venue-1\/discord\/settings$/)
    expect(options.method).toBe("PUT")
    expect(options.body).toBe('{"honeypot_channel_id":"1509616350337962024","events_channel_id":null}')
  })
})
