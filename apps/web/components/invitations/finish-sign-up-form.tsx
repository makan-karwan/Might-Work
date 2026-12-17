"use client"

import { useState, useTransition, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { CircleAlertIcon } from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import { Spinner } from "@workspace/ui/components/spinner"

import { finishInvitedSignUp } from "@/lib/accounts"
import { safeCall } from "@/lib/safe-call"

// The same limits lib/accounts.ts checks.
const MAX_NAME_LENGTH = 100
const MIN_PASSWORD_LENGTH = 8

// For someone who joined from an invitation email (US-07): Supabase already created their account
// and logged them in, so they only choose their name and a password. Their invitations show next.
export function FinishSignUpForm() {
  const router = useRouter()
  const [name, setName] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isSaving, startSaving] = useTransition()

  // Saves the name and password, then reloads the page, which now lists the invitations.
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    startSaving(async () => {
      const result = await safeCall(() =>
        finishInvitedSignUp({ name, password })
      )
      if (!result.ok) {
        setError(result.error)
        return
      }
      toast.success("Welcome to Rebaz")
      router.refresh()
    })
  }

  return (
    <form onSubmit={onSubmit}>
      <FieldGroup className="gap-8">
        <Field>
          <FieldLabel htmlFor="name">Your name</FieldLabel>
          <Input
            id="name"
            autoComplete="name"
            required
            maxLength={MAX_NAME_LENGTH}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <FieldDescription>
            Other members of your trips will see this name.
          </FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="new-password">Password</FieldLabel>
          <Input
            id="new-password"
            type="password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            aria-describedby="password-hint"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <FieldDescription id="password-hint">
            At least {MIN_PASSWORD_LENGTH} characters.
          </FieldDescription>
        </Field>
        {error && (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <Button type="submit" disabled={isSaving}>
          {isSaving && <Spinner data-icon="inline-start" />}
          Finish signing up
        </Button>
      </FieldGroup>
    </form>
  )
}
