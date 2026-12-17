"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { LogOutIcon } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@workspace/ui/components/button"
import { Spinner } from "@workspace/ui/components/spinner"

import { logOut } from "@/lib/accounts"
import { loginPath } from "@/lib/paths"
import { safeCall } from "@/lib/safe-call"

// For an invitation sent to another email address: logs out, then asks the person to log in with
// that address and come back to `returnTo`.
export function SwitchAccountButton({ returnTo }: { returnTo: string }) {
  const router = useRouter()
  const [isLoggingOut, startLogOut] = useTransition()

  // Logs out, then opens the log-in page, which comes back here afterwards.
  function switchAccount() {
    startLogOut(async () => {
      const result = await safeCall(logOut)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      router.replace(loginPath(returnTo))
    })
  }

  return (
    <Button variant="outline" onClick={switchAccount} disabled={isLoggingOut}>
      {isLoggingOut ? (
        <Spinner data-icon="inline-start" />
      ) : (
        <LogOutIcon data-icon="inline-start" />
      )}
      Use another account
    </Button>
  )
}
