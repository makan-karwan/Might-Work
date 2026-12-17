import { beforeEach, describe, expect, it, vi } from "vitest"

import { createClient } from "@/lib/supabase/server"
import {
  fakeQuery,
  fakeSupabase,
  type FakeSupabase,
} from "@/lib/testing/fake-supabase"

import { getCity, searchCities } from "./destinations"

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))

let supabase: FakeSupabase

beforeEach(() => {
  supabase = fakeSupabase()
  vi.mocked(createClient).mockResolvedValue(supabase as never)
})

const city = (
  id: number,
  name: string,
  country = "X",
  image_url: string | null = null,
  region: string | null = null
) => ({ id, city: name, country, region, image_url })

describe("searchCities", () => {
  it('suggests Istanbul, Türkiye with its photo for "ist"', async () => {
    supabase.rpc.mockResolvedValueOnce({
      data: [
        city(5, "Istanbul", "Türkiye", "/cities/istanbul.jpg", "Istanbul"),
      ],
      error: null,
    })

    expect(await searchCities(" ist ")).toEqual({
      ok: true,
      data: [
        {
          id: 5,
          city: "Istanbul",
          country: "Türkiye",
          region: "Istanbul",
          imageUrl: "/cities/istanbul.jpg",
        },
      ],
    })
    expect(supabase.rpc).toHaveBeenCalledWith("search_cities", {
      p_query: "ist",
      p_limit: 6,
    })
  })

  it("keeps the database's order and gives each city's region", async () => {
    supabase.rpc.mockResolvedValueOnce({
      data: [
        city(1, "Springfield", "United States", null, "Missouri"),
        city(2, "Springfield", "United States", null, "Illinois"),
      ],
      error: null,
    })

    const result = await searchCities("springfield")

    expect(result.ok && result.data.map((c) => c.region)).toEqual([
      "Missouri",
      "Illinois",
    ])
  })

  it("sends at most 100 characters", async () => {
    supabase.rpc.mockResolvedValueOnce({ data: [], error: null })

    await searchCities("x".repeat(150))

    expect(supabase.rpc).toHaveBeenCalledWith("search_cities", {
      p_query: "x".repeat(100),
      p_limit: 6,
    })
  })

  it("returns nothing, not an error, when no city matches", async () => {
    supabase.rpc.mockResolvedValueOnce({ data: [], error: null })

    expect(await searchCities("zzz")).toEqual({ ok: true, data: [] })
  })

  it.each(["", "   ", undefined])(
    "returns nothing for empty text %#",
    async (text) => {
      expect(await searchCities(text as never)).toEqual({ ok: true, data: [] })
      expect(supabase.rpc).not.toHaveBeenCalled()
    }
  )

  it("also works for a visitor who is not logged in", async () => {
    supabase.rpc.mockResolvedValueOnce({
      data: [city(7, "Erbil", "Iraq")],
      error: null,
    })

    expect(await searchCities("erb")).toEqual({
      ok: true,
      data: [
        { id: 7, city: "Erbil", country: "Iraq", region: null, imageUrl: null },
      ],
    })
    expect(supabase.auth.getUser).not.toHaveBeenCalled()
  })

  it("passes on database errors", async () => {
    supabase.rpc.mockResolvedValueOnce({
      data: null,
      error: { message: "timeout" },
    } as never)

    expect(await searchCities("ist")).toEqual({
      ok: false,
      error: "Something went wrong. Please try again.",
    })
  })
})

describe("getCity", () => {
  it("gives the city", async () => {
    const query = fakeQuery({
      data: city(5, "Istanbul", "Türkiye", "/cities/istanbul.jpg"),
    })
    supabase.from.mockReturnValueOnce(query)

    expect(await getCity(5)).toEqual({
      id: 5,
      city: "Istanbul",
      country: "Türkiye",
      region: null,
      imageUrl: "/cities/istanbul.jpg",
    })
    expect(query.calls).toContainEqual(["eq", ["id", 5]])
  })

  it("gives nothing when there is no such city", async () => {
    supabase.from.mockReturnValueOnce(fakeQuery({ data: null }))

    expect(await getCity(999)).toBeNull()
  })

  it.each([NaN, 1.5, "5; drop table", undefined])(
    "does not look up %s",
    async (id) => {
      expect(await getCity(id as never)).toBeNull()
      expect(supabase.from).not.toHaveBeenCalled()
    }
  )
})
