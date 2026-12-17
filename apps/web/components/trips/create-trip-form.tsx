"use client"

import { useState, useTransition, type FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { CircleAlertIcon } from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import { Spinner } from "@workspace/ui/components/spinner"

import { CitySearch } from "@/components/trips/city-search"
import { DatePicker } from "@/components/trips/date-picker"
import { earliestStartDate } from "@/lib/dates"
import type { City } from "@/lib/destinations"
import { MY_TRIPS_PATH, tripPath } from "@/lib/paths"
import { safeCall } from "@/lib/safe-call"
import {
  isValid,
  MAX_TITLE_LENGTH,
  NO_DESTINATION_FOUND,
  submitHint,
  validateNewTrip,
  type NewTripForm,
} from "@/lib/trip-form"
import { createTrip } from "@/lib/trips"

type FormField = keyof NewTripForm

// The empty form, and every field marked as used (on submit, so every problem shows).
const EMPTY_FORM: NewTripForm = {
  destination: null,
  startDate: "",
  endDate: "",
  title: "",
}
const ALL_TOUCHED: Record<FormField, boolean> = {
  destination: true,
  startDate: true,
  endDate: true,
  title: true,
}

// The Create a trip form (US-05). The Create trip button only becomes enabled once a destination
// from the city search (US-04) and valid dates are chosen. As in the P4 sequence diagram (step 9),
// the new trip is then shown in My Trips with status Draft, and the creator is its organizer; the
// confirmation offers to open it to invite people (US-06). `initialDestination` is the city someone
// already chose on the home page.
export function CreateTripForm({
  initialDestination,
}: {
  initialDestination: City | null
}) {
  const router = useRouter()
  const [today] = useState(earliestStartDate)
  const [form, setForm] = useState<NewTripForm>({
    ...EMPTY_FORM,
    destination: initialDestination,
  })
  const [touched, setTouched] = useState<Partial<Record<FormField, boolean>>>(
    {}
  )
  const [noMatchFor, setNoMatchFor] = useState<string | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const [isSaving, startSaving] = useTransition()

  const errors = validateNewTrip(form, today)
  const canSubmit = isValid(errors) && !isSaving
  const hint = submitHint(form, errors)

  // A field's problem, shown once the person has used that field, so an empty form is not all red.
  function errorFor(field: FormField): string | undefined {
    if (!touched[field]) return undefined
    if (field === "destination" && !form.destination && noMatchFor) {
      return `${NO_DESTINATION_FOUND} for “${noMatchFor}”. Try another city.`
    }
    return errors[field]
  }

  // Marks a field as used, so its problem shows from now on.
  function touch(field: FormField) {
    setTouched((current) => ({ ...current, [field]: true }))
  }

  // Changes one field, marks it as used and clears the last save error.
  function update<K extends FormField>(field: K, value: NewTripForm[K]) {
    setForm((current) => ({ ...current, [field]: value }))
    touch(field)
    setServerError(null)
  }

  // Saves the trip, then shows My Trips. The database checks everything again (P4 sequence diagram).
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setTouched(ALL_TOUCHED)
    if (!isValid(errors) || !form.destination) return

    const destination = form.destination
    startSaving(async () => {
      const result = await safeCall(() =>
        createTrip({
          destinationId: destination.id,
          startDate: form.startDate,
          endDate: form.endDate,
          title: form.title,
        })
      )
      if (!result.ok) {
        setServerError(result.error)
        return
      }
      const tripId = result.data.id
      toast.success(`Trip to ${destination.city} created`, {
        action: {
          label: "Invite people",
          onClick: () => router.push(tripPath(tripId)),
        },
      })
      router.push(MY_TRIPS_PATH)
    })
  }

  const destinationError = errorFor("destination")
  const startError = errorFor("startDate")
  const endError = errorFor("endDate")
  const titleError = errorFor("title")

  return (
    <form onSubmit={onSubmit} noValidate>
      <FieldGroup className="gap-8">
        <Field data-invalid={!!destinationError}>
          <FieldLabel htmlFor="destination">Destination</FieldLabel>
          <CitySearch
            id="destination"
            value={form.destination}
            onChange={(city) => update("destination", city)}
            onNoMatch={setNoMatchFor}
            onClose={() => touch("destination")}
            invalid={!!destinationError}
            describedBy={destinationError ? "destination-error" : undefined}
          />
          <FieldError id="destination-error">{destinationError}</FieldError>
        </Field>

        <div className="grid gap-8 sm:grid-cols-2 sm:gap-6">
          <Field data-invalid={!!startError}>
            <FieldLabel htmlFor="start-date">Start date</FieldLabel>
            <DatePicker
              id="start-date"
              value={form.startDate}
              earliest={today}
              onChange={(date) => update("startDate", date)}
              onClose={() => touch("startDate")}
              invalid={!!startError}
              describedBy={startError ? "start-date-error" : undefined}
            />
            <FieldError id="start-date-error">{startError}</FieldError>
          </Field>

          <Field data-invalid={!!endError}>
            <FieldLabel htmlFor="end-date">End date</FieldLabel>
            <DatePicker
              id="end-date"
              value={form.endDate}
              earliest={form.startDate || today}
              onChange={(date) => update("endDate", date)}
              onClose={() => touch("endDate")}
              invalid={!!endError}
              describedBy={endError ? "end-date-error" : undefined}
            />
            <FieldError id="end-date-error">{endError}</FieldError>
          </Field>
        </div>

        <Field data-invalid={!!titleError}>
          <FieldLabel htmlFor="title">
            Trip name
            <span className="font-normal tracking-normal text-muted-foreground normal-case">
              (optional)
            </span>
          </FieldLabel>
          <Input
            id="title"
            placeholder="e.g. Spring break with the team"
            maxLength={MAX_TITLE_LENGTH}
            value={form.title}
            onChange={(event) => update("title", event.target.value)}
            aria-invalid={!!titleError || undefined}
            aria-describedby={titleError ? "title-error" : undefined}
          />
          <FieldError id="title-error">{titleError}</FieldError>
        </Field>

        {serverError && (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertDescription>{serverError}</AlertDescription>
          </Alert>
        )}

        <div className="flex flex-col gap-4">
          {hint && (
            <FieldDescription id="create-trip-hint">{hint}</FieldDescription>
          )}
          <Field orientation="horizontal" className="justify-end">
            <Button variant="outline" asChild>
              <Link href={MY_TRIPS_PATH}>Cancel</Link>
            </Button>
            <Button
              type="submit"
              disabled={!canSubmit}
              aria-describedby={hint ? "create-trip-hint" : undefined}
            >
              {isSaving && <Spinner data-icon="inline-start" />}
              Create trip
            </Button>
          </Field>
        </div>
      </FieldGroup>
    </form>
  )
}
