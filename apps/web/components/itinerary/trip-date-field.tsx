"use client"

import { useState } from "react"
import { CalendarIcon } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { Calendar } from "@workspace/ui/components/calendar"
import { Label } from "@workspace/ui/components/label"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover"
import { cn } from "@workspace/ui/lib/utils"

import { PICKER_TRIGGER } from "@/components/trips/picker-trigger"
import { formatLongDate, isoToLocalDate, localDateToIso } from "@/lib/dates"

// A labelled date picker that only offers the days from `earliest` to `latest`.
// All dates are "YYYY-MM-DD".
export function TripDateField({
  id,
  label,
  value,
  earliest,
  latest,
  disabled,
  onChange,
}: {
  id: string
  label: string
  value: string
  earliest: string
  latest: string
  disabled?: boolean
  onChange: (date: string) => void
}) {
  const [open, setOpen] = useState(false)
  const selected = isoToLocalDate(value)
  const first = isoToLocalDate(earliest)
  const last = isoToLocalDate(latest)

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            disabled={disabled}
            data-empty={!selected}
            className={cn(PICKER_TRIGGER, "justify-start")}
          >
            <CalendarIcon aria-hidden />
            <span>{selected ? formatLongDate(value) : "Pick a date"}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-0">
          <Calendar
            mode="single"
            required
            selected={selected}
            defaultMonth={selected ?? first}
            startMonth={first}
            endMonth={last}
            disabled={
              first && last ? { before: first, after: last } : undefined
            }
            onSelect={(day) => {
              onChange(localDateToIso(day))
              setOpen(false)
            }}
            autoFocus
          />
        </PopoverContent>
      </Popover>
    </div>
  )
}
