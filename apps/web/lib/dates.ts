// Dates on the trip pages (issue #20). The backend sends and expects dates as "YYYY-MM-DD".

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const LOCALE = "en-GB"
const MS_PER_DAY = 86_400_000
// JavaScript counts months from 0, people count them from 1.
const MONTH_OFFSET = 1
const YEAR_DIGITS = 4
const MONTH_AND_DAY_DIGITS = 2
// "YYYY-MM-DD" is the first 10 characters of an ISO timestamp.
const ISO_DATE_LENGTH = 10

// The earliest start date to offer (US-05). The database refuses a start date before its own
// today, which is in UTC, so take whichever calendar is further ahead, the person's or UTC: the
// form then never offers a day that saving the trip would refuse.
export function earliestStartDate(now: Date = new Date()): string {
  const local = localDateToIso(now)
  const utc = now.toISOString().slice(0, ISO_DATE_LENGTH)
  return local > utc ? local : utc
}

// "YYYY-MM-DD" for a day picked in the calendar, in the person's own time zone.
export function localDateToIso(date: Date): string {
  const year = String(date.getFullYear()).padStart(YEAR_DIGITS, "0")
  const month = String(date.getMonth() + MONTH_OFFSET).padStart(
    MONTH_AND_DAY_DIGITS,
    "0"
  )
  const day = String(date.getDate()).padStart(MONTH_AND_DAY_DIGITS, "0")
  return `${year}-${month}-${day}`
}

// The calendar's Date (local midnight) for "YYYY-MM-DD", or undefined for anything else,
// including impossible days such as 2027-02-30 that Date would roll over into March.
export function isoToLocalDate(iso: string): Date | undefined {
  const match = ISO_DATE.exec(iso)
  if (!match) return undefined

  const [, year, month, day] = match.map(Number)
  const date = new Date(year!, month! - MONTH_OFFSET, day)
  return localDateToIso(date) === iso ? date : undefined
}

// Reads "YYYY-MM-DD" as a calendar day, so the server and the browser show the same date.
function calendarDay(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`)
}

// Writes a day in British English, read in UTC so no time zone moves it to another day.
function format(date: Date, options: Intl.DateTimeFormatOptions): string {
  return date.toLocaleDateString(LOCALE, { timeZone: "UTC", ...options })
}

// "Sat, 12 Dec 2026", for one chosen date.
export function formatLongDate(iso: string): string {
  return format(calendarDay(iso), {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

// "12 Dec 2026" for a moment in time, such as when an invitation was sent, on the calendar of
// `timeZone`. Without one it uses the time zone the code runs in: in the browser, the person's own.
export function formatInstantDate(instant: string, timeZone?: string): string {
  return new Date(instant).toLocaleDateString(LOCALE, {
    timeZone,
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

// A trip's dates, without repeating the month or year when both dates share them:
// "12 Dec 2026", "12–18 Dec 2026", "28 Nov – 3 Dec 2026" or "28 Dec 2026 – 3 Jan 2027".
export function formatDateRange(startIso: string, endIso: string): string {
  const start = calendarDay(startIso)
  const end = calendarDay(endIso)
  const endText = format(end, {
    day: "numeric",
    month: "short",
    year: "numeric",
  })

  if (startIso === endIso) return endText
  if (start.getUTCFullYear() !== end.getUTCFullYear()) {
    return `${format(start, { day: "numeric", month: "short", year: "numeric" })} – ${endText}`
  }
  if (start.getUTCMonth() !== end.getUTCMonth()) {
    return `${format(start, { day: "numeric", month: "short" })} – ${endText}`
  }
  return `${start.getUTCDate()}–${endText}`
}

// How many days a trip lasts, counting both the first and the last day.
export function tripLengthInDays(startIso: string, endIso: string): number {
  return (
    Math.round(
      (calendarDay(endIso).getTime() - calendarDay(startIso).getTime()) /
        MS_PER_DAY
    ) + 1
  )
}
