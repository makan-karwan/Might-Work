import { vi, type Mock } from "vitest"

type QueryResult = { data?: unknown; error?: unknown; count?: number | null }

// A stand-in for a Supabase query such as supabase.from("trips").select("*").eq("id", id).
// Every builder method (select, eq, order, ...) returns the same query, and awaiting it, or
// calling single() / maybeSingle(), gives `result`. `calls` records each method and its arguments.
export function fakeQuery(result: QueryResult = { data: null, error: null }) {
  const calls: [string, unknown[]][] = []
  const settled = Promise.resolve({ data: null, error: null, ...result })

  const query: object = new Proxy(
    {},
    {
      get(_target, method: string) {
        if (method === "then") return settled.then.bind(settled)
        if (method === "calls") return calls
        return (...args: unknown[]) => {
          calls.push([method, args])
          return method === "single" || method === "maybeSingle"
            ? settled
            : query
        }
      },
    }
  )
  return query as PromiseLike<QueryResult> & { calls: [string, unknown[]][] }
}

type FakeQuery = ReturnType<typeof fakeQuery>

export type FakeSupabase = {
  from: Mock<(table: string) => FakeQuery>
  rpc: Mock<(fn: string, args?: object) => Promise<QueryResult>>
  auth: Record<
    | "signUp"
    | "signInWithPassword"
    | "signOut"
    | "getUser"
    | "updateUser"
    | "verifyOtp"
    | "exchangeCodeForSession",
    Mock<(...args: unknown[]) => Promise<unknown>>
  >
}

// A stand-in for the Supabase client. Queue table queries with `from.mockReturnValueOnce(...)`
// and RPC results with `rpc.mockResolvedValueOnce(...)`.
export function fakeSupabase(): FakeSupabase {
  return {
    from: vi.fn((_table: string) => fakeQuery()),
    rpc: vi.fn(
      async (_fn: string, _args?: object) =>
        ({ data: null, error: null }) as QueryResult
    ),
    auth: {
      signUp: vi.fn(),
      signInWithPassword: vi.fn(),
      signOut: vi.fn(async () => ({ error: null })),
      getUser: vi.fn(async () => ({ data: { user: null }, error: null })),
      updateUser: vi.fn(),
      verifyOtp: vi.fn(),
      exchangeCodeForSession: vi.fn(),
    },
  }
}
