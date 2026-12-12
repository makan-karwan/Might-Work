"use client"

import { useRef, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { LogOutIcon, LuggageIcon, PlusIcon } from "lucide-react"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/ui/components/alert-dialog"
import { Button } from "@workspace/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"

import { MemberAvatar } from "@/components/member-avatar"
import { logOut } from "@/lib/accounts"
import { LOGIN_PATH, MY_TRIPS_PATH, NEW_TRIP_PATH } from "@/lib/paths"
import { safeCall } from "@/lib/safe-call"

// The account menu in the header: who is logged in, quick links and Log out (US-02).
// Someone who joined from an invitation email and has not chosen a password yet (`needsSetup`)
// only gets Log out, behind a warning: without a password they could not log back in.
export function UserMenu({
  user,
  needsSetup,
}: {
  user: { id: string; name: string; email: string }
  needsSetup: boolean
}) {
  const router = useRouter()
  const [isLoggingOut, startLogOut] = useTransition()
  const [confirming, setConfirming] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)

  // Logs out, then shows the log-in page.
  function onLogOut() {
    startLogOut(async () => {
      const result = await safeCall(logOut)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      router.replace(LOGIN_PATH)
    })
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            ref={menuButton}
            variant="ghost"
            size="icon"
            className="rounded-full"
            aria-label={`Account menu for ${user.name}`}
          >
            <MemberAvatar id={user.id} name={user.name} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="flex flex-col gap-0.5">
            <span className="truncate text-sm font-medium tracking-normal normal-case text-foreground">
              {user.name}
            </span>
            <span className="truncate text-xs font-normal tracking-normal normal-case text-muted-foreground">
              {user.email}
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {!needsSetup && (
            <>
              <DropdownMenuGroup>
                <DropdownMenuItem asChild>
                  <Link href={MY_TRIPS_PATH}>
                    <LuggageIcon />
                    My trips
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href={NEW_TRIP_PATH}>
                    <PlusIcon />
                    New trip
                  </Link>
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem
            disabled={isLoggingOut}
            onSelect={(event) => {
              if (needsSetup) {
                setConfirming(true)
                return
              }
              // Keep the menu open while logging out, so the person sees it is happening.
              event.preventDefault()
              onLogOut()
            }}
          >
            <LogOutIcon />
            {isLoggingOut ? "Logging out…" : "Log out"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent
          // The menu item that opened this is gone by now, so give focus back to the menu button.
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            menuButton.current?.focus()
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Log out without a password?</AlertDialogTitle>
            <AlertDialogDescription>
              You haven&apos;t chosen a password yet, and the link in your invitation email only works
              once. If you log out now, you won&apos;t be able to log back in.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Finish signing up</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={onLogOut}>
              Log out anyway
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
