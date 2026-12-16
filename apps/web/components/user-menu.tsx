"use client"

import { useRef, useState, useTransition, type MouseEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  CircleAlertIcon,
  LogOutIcon,
  LuggageIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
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
import { deleteAccount, logOut } from "@/lib/accounts"
import { LOGIN_PATH, MY_TRIPS_PATH, NEW_TRIP_PATH } from "@/lib/paths"
import { safeCall } from "@/lib/safe-call"

export const ACCOUNT_DELETED_MESSAGE = "Your account has been deleted."

type RouterLike = {
  replace: (href: string) => void
  refresh: () => void
}

// Deletes the signed-in user's account and redirects to the login page on success (US-03).
export async function runDeleteAccount(
  router: RouterLike
): Promise<string | null> {
  const result = await safeCall(deleteAccount)
  if (!result.ok) {
    toast.error(result.error)
    return result.error
  }

  toast.success(ACCOUNT_DELETED_MESSAGE)
  router.replace(LOGIN_PATH)
  router.refresh()
  return null
}

// The account menu in the header: who is logged in, quick links, Log out (US-02) and Delete
// account (US-03). Someone who joined from an invitation email and has not chosen a password yet
// (`needsSetup`) gets a warning before logging out, and can still delete the account if unwanted.
export function UserMenu({
  user,
  needsSetup,
}: {
  user: { id: string; name: string; email: string }
  needsSetup: boolean
}) {
  const router = useRouter()
  const [isLoggingOut, startLogOut] = useTransition()
  const [confirmingLogOut, setConfirmingLogOut] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState("")
  const deleting = useRef(false)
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

  // Keeps the confirmation dialog open while deleting so errors remain visible and double-clicks
  // are blocked until navigation finishes.
  async function onDeleteAccount(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault()
    if (deleting.current || isDeleting) return

    deleting.current = true
    setDeleteError("")
    setIsDeleting(true)

    const error = await runDeleteAccount(router)
    if (error !== null) {
      setDeleteError(error)
      deleting.current = false
      setIsDeleting(false)
    }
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
            <span className="truncate text-sm font-medium tracking-normal text-foreground normal-case">
              {user.name}
            </span>
            <span className="truncate text-xs font-normal tracking-normal text-muted-foreground normal-case">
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
            disabled={isLoggingOut || isDeleting}
            onSelect={(event) => {
              if (needsSetup) {
                setConfirmingLogOut(true)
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
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            disabled={isLoggingOut || isDeleting}
            onSelect={() => {
              setDeleteError("")
              setConfirmingDelete(true)
            }}
          >
            <Trash2Icon />
            Delete account
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={confirmingLogOut} onOpenChange={setConfirmingLogOut}>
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
              You haven&apos;t chosen a password yet, and the link in your
              invitation email only works once. If you log out now, you
              won&apos;t be able to log back in.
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

      <AlertDialog
        open={confirmingDelete}
        onOpenChange={(nextOpen) => {
          if (isDeleting) return
          setConfirmingDelete(nextOpen)
          if (!nextOpen) setDeleteError("")
        }}
      >
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            menuButton.current?.focus()
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Delete your account?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes your account and immediately erases your
              name and email ({user.email}). You will be removed from all your
              trips, while shared trips, itinerary items, and expenses stay for
              the other members without your name. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>

          {deleteError && (
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertDescription>{deleteError}</AlertDescription>
            </Alert>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isDeleting}
              onClick={onDeleteAccount}
            >
              {isDeleting ? "Deleting account…" : "Delete account"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
