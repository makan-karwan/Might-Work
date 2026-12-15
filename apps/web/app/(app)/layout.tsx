import { AppHeader } from "@/components/app-header"

// The frame around the pages for logged-in people (issue #20): the header, then the page.
// Each page checks the login itself, so it can bring the person back to it afterwards.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col">
      <AppHeader />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-8 md:py-12">
        {children}
      </main>
    </div>
  )
}
