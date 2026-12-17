import { Logo } from "@/components/logo"

// The frame for a message that fills the window, such as "Page not found". It looks like the frame
// for logged-in people, but its header never asks who is logged in: the pages that use it also show
// when that lookup fails, or must stay the same for everyone.
export function MessagePage({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center px-4">
          <Logo />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-8 md:py-12">
        {children}
      </main>
    </div>
  )
}
