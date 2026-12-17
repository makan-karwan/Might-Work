"use client"

import {
  Suspense,
  useRef,
  useState,
  useTransition,
  type FormEvent,
} from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { logIn, register } from "@/lib/accounts"
import { safeNextPath } from "@/lib/paths"

import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { Alert, AlertDescription } from "@workspace/ui/components/alert"

const LINK_ERROR = "This link is invalid or has expired."
const MIN_PASSWORD_LENGTH = 8

// useSearchParams needs a Suspense boundary so the rest of the page can still be prerendered.
export default function AccountsPage() {
  return (
    <Suspense>
      <AccountsForm />
    </Suspense>
  )
}

function AccountsForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  // The page that sent the person here, such as an invitation, to go back to afterwards (US-07).
  const nextPath = safeNextPath(searchParams.get("next"))

  const [isLogin, setIsLogin] = useState(true)
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  // Autofill can edit both fields on load, before the link warning has been read.
  const [showLinkError, setShowLinkError] = useState(
    () => searchParams.get("error") === "link"
  )
  const [formError, setFormError] = useState("")
  const error = showLinkError ? LINK_ERROR : formError
  const [message, setMessage] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  // Pending until the next page has loaded, so the form stays disabled while we leave.
  const [isNavigating, startNavigation] = useTransition()
  // A ref, not state: a second submit in the same frame would still read the old state.
  const submitting = useRef(false)
  const isBusy = isSubmitting || isNavigating

  // Keep one form active until authentication finishes or the redirect takes over.
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || isNavigating) return
    submitting.current = true

    setShowLinkError(false)
    setFormError("")
    setMessage("")
    setIsSubmitting(true)

    try {
      const result = isLogin
        ? await logIn({ email, password })
        : await register({ name, email, password, next: nextPath })

      if (!result.ok) {
        setFormError(result.error)
        return
      }

      if (result.data?.needsConfirmation) {
        setMessage(
          "Registration successful! Please check your email to confirm your account."
        )
        return
      }

      // If the next page sends the person back here, the form becomes usable again.
      startNavigation(() => router.push(nextPath))
    } catch {
      setFormError("Something went wrong. Please try again.")
    } finally {
      submitting.current = false
      setIsSubmitting(false)
    }
  }

  function toggleForm() {
    setIsLogin(!isLogin)
    setShowLinkError(false)
    setFormError("")
    setMessage("")
    setPassword("")
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/40 p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">
            <h1 id="accounts-title">
              {isLogin ? "Welcome Back" : "Create Account"}
            </h1>
          </CardTitle>

          <CardDescription>
            {isLogin
              ? "Log in to access your trips."
              : "Register to start planning your trips."}
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form
            aria-labelledby="accounts-title"
            onSubmit={handleSubmit}
            onChange={() => setFormError("")}
            className="space-y-4"
          >
            {!isLogin && (
              <div className="space-y-2">
                <Label htmlFor="name">Full Name</Label>
                <Input
                  id="name"
                  autoComplete="name"
                  type="text"
                  placeholder="Enter your full name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={100}
                  required
                />
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="email">Email Address</Label>
              <Input
                id="email"
                autoComplete="email"
                type="email"
                placeholder="Enter your email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                autoComplete={isLogin ? "current-password" : "new-password"}
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={isLogin ? undefined : MIN_PASSWORD_LENGTH}
                aria-describedby={isLogin ? undefined : "password-hint"}
                required
              />
              {!isLogin && (
                <p id="password-hint" className="text-sm text-muted-foreground">
                  At least {MIN_PASSWORD_LENGTH} characters.
                </p>
              )}
            </div>

            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {message && (
              <Alert>
                <AlertDescription>{message}</AlertDescription>
              </Alert>
            )}

            <Button type="submit" className="w-full" disabled={isBusy}>
              {isBusy ? "Please wait..." : isLogin ? "Log In" : "Register"}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            {isLogin ? "Don't have an account?" : "Already have an account?"}

            <Button
              type="button"
              variant="link"
              className="ml-1"
              onClick={toggleForm}
              disabled={isBusy}
            >
              {isLogin ? "Sign Up" : "Log In"}
            </Button>
          </p>
        </CardContent>
      </Card>
    </main>
  )
}
