"use client"

import { useState } from "react"
import { CalendarIcon } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { Calendar } from "@workspace/ui/components/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover"
import { cn } from "@workspace/ui/lib/utils"

import { PICKER_TRIGGER } from "@/components/trips/picker-trigger"
import { formatLongDate, isoToLocalDate, localDateToIso } from "@/lib/dates"

// A date field (the shadcn Date Picker): a button that opens a calendar. Days before `earliest`
// cannot be picked. Dates go in and out as "YYYY-MM-DD", the format the backend uses.
export function DatePicker({
  id,
  value,
  onChange,
  onClose,
  earliest,
  invalid = false,
  describedBy,
}: {
  id: string
  value: string
  onChange: (date: string) => void
  onClose: () => void
  earliest?: string
  invalid?: boolean
  describedBy?: string
}) {
  const [open, setOpen] = useState(false)
  const selected = isoToLocalDate(value)
  // The field's label names the button, so the chosen date is read out as its description.
  const valueId = `${id}-value`
  const earliestDay = earliest ? isoToLocalDate(earliest) : undefined

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) onClose()
      }}
    >
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          data-empty={!selected}
          aria-invalid={invalid || undefined}
          aria-describedby={[valueId, describedBy].filter(Boolean).join(" ")}
          className={cn(PICKER_TRIGGER, "justify-start")}
        >
          <CalendarIcon aria-hidden />
          <span id={valueId}>
            {selected ? formatLongDate(value) : "Pick a date"}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="single"
          required
          selected={selected}
          defaultMonth={selected ?? earliestDay}
          startMonth={earliestDay}
          disabled={earliestDay ? { before: earliestDay } : undefined}
          onSelect={(day) => {
            onChange(localDateToIso(day))
            setOpen(false)
            onClose()
          }}
          autoFocus
        />
      </PopoverContent>
    </Popover>
  )
}
