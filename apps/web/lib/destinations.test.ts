import { beforeEach, describe, expect, it, vi } from "vitest"

import { createClient } from "@/lib/supabase/server"
import { fakeQuery, fakeSupabase, type FakeSupabase } from "@/lib/testing/fake-supabase"

import { getCity, searchCities } from "./destinations"

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))

let supabase: FakeSupabase

beforeEach(() => {
  supabase = fakeSupabase()
  vi.mocked(createClient).mockResolvedValue(supabase as never)
})

const city = (id: number, name: string, country = "X", image_url: string | null = null) => ({
  id,
  city: name,
  country,
  image_url,
})

describe("searchCities", () => {
  it('suggests Istanbul, Türkiye with its photo for "ist"', async () => {
    const query = fakeQuery({ data: [city(5, "Istanbul", "Türkiye", "/cities/istanbul.jpg")] })
    supabase.from.mockReturnValueOnce(query)

    expect(await searchCities(" ist ")).toEqual({
      ok: true,
      data: [{ id: 5, city: "Istanbul", country: "Türkiye", imageUrl: "/cities/istanbul.jpg" }],
    })
    expect(supabase.from).toHaveBeenCalledWith("destinations")
    expect(query.calls).toContainEqual(["ilike", ["city", "%ist%"]])
  })

  it("puts cities that start with the text first, and returns at most 6", async () => {
    const rows = [
      city(1, "Aberdeen"),
      city(2, "Bern"),
      city(3, "Berlin"),
      city(4, "Lubern"),
      city(5, "Bernay"),
      city(6, "Saberna"),
      city(7, "Berna"),
      city(8, "Zabern"),
    ]
    supabase.from.mockReturnValueOnce(fakeQuery({ data: rows }))

    const result = await searchCities("BER")

    expect(result.ok && result.data.map((c) => c.city)).toEqual([
      "Bern",
      "Berlin",
      "Bernay",
      "Berna",
      "Aberdeen",
      "Lubern",
    ])
  })

  it("matches % and _ literally", async () => {
    const query = fakeQuery({ data: [] })
    supabase.from.mockReturnValueOnce(query)

    await searchCities("50%_\\")

    expect(query.calls).toContainEqual(["ilike", ["city", "%50\\%\\_\\\\%"]])
  })

  it("returns nothing, not an error, when no city matches", async () => {
    supabase.from.mockReturnValueOnce(fakeQuery({ data: [] }))

    expect(await searchCities("zzz")).toEqual({ ok: true, data: [] })
  })

  it.each(["", "   ", undefined])("returns nothing for empty text %#", async (text) => {
    expect(await searchCities(text as never)).toEqual({ ok: true, data: [] })
    expect(supabase.from).not.toHaveBeenCalled()
  })

  it("also works for a visitor who is not logged in", async () => {
    supabase.from.mockReturnValueOnce(fakeQuery({ data: [city(7, "Erbil", "Iraq")] }))

    expect(await searchCities("erb")).toEqual({
      ok: true,
      data: [{ id: 7, city: "Erbil", country: "Iraq", imageUrl: null }],
    })
    expect(supabase.auth.getUser).not.toHaveBeenCalled()
  })

  it("passes on database errors", async () => {
    supabase.from.mockReturnValueOnce(fakeQuery({ error: { message: "timeout" } }))

    expect(await searchCities("ist")).toEqual({ ok: false, error: "Something went wrong. Please try again." })
  })
})

describe("getCity", () => {
  it("gives the city", async () => {
    const query = fakeQuery({ data: city(5, "Istanbul", "Türkiye", "/cities/istanbul.jpg") })
    supabase.from.mockReturnValueOnce(query)

    expect(await getCity(5)).toEqual({
      id: 5,
      city: "Istanbul",
      country: "Türkiye",
      imageUrl: "/cities/istanbul.jpg",
    })
    expect(query.calls).toContainEqual(["eq", ["id", 5]])
  })

  it("gives nothing when there is no such city", async () => {
    supabase.from.mockReturnValueOnce(fakeQuery({ data: null }))

    expect(await getCity(999)).toBeNull()
  })

  it.each([NaN, 1.5, "5; drop table", undefined])("does not look up %s", async (id) => {
    expect(await getCity(id as never)).toBeNull()
    expect(supabase.from).not.toHaveBeenCalled()
  })
})
