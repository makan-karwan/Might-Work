import { beforeEach, describe, expect, it, vi } from "vitest"

import { createClient } from "@/lib/supabase/server"
import { fakeQuery, fakeSupabase, type FakeSupabase } from "@/lib/testing/fake-supabase"

import { searchCities } from "./destinations"

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))

let supabase: FakeSupabase

beforeEach(() => {
  supabase = fakeSupabase()
  vi.mocked(createClient).mockResolvedValue(supabase as never)
  supabase.auth.getUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null })
})

const city = (id: number, name: string, country = "X") => ({ id, city: name, country })

describe("searchCities", () => {
  it('suggests Istanbul, Türkiye for "ist"', async () => {
    const query = fakeQuery({ data: [city(5, "Istanbul", "Türkiye")] })
    supabase.from.mockReturnValueOnce(query)

    expect(await searchCities(" ist ")).toEqual({
      ok: true,
      data: [{ id: 5, city: "Istanbul", country: "Türkiye" }],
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

  it("asks a visitor to log in", async () => {
    supabase.auth.getUser.mockResolvedValue({ data: { user: null }, error: null })

    expect(await searchCities("ist")).toEqual({ ok: false, error: "You need to log in first." })
  })

  it("passes on database errors", async () => {
    supabase.from.mockReturnValueOnce(fakeQuery({ error: { message: "timeout" } }))

    expect(await searchCities("ist")).toEqual({ ok: false, error: "Something went wrong. Please try again." })
  })
})
