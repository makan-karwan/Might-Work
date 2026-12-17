"use client"

import { useRef, useState, useTransition, type FormEvent } from "react"
import { useRouter } from "next/navigation"

import { localDateToIso } from "@/lib/dates"
import { recordExpense, type Expense } from "@/lib/expenses"
import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"

import { formatExpenseSplitHint, parseExpenseAmount } from "./expense-utils"

const MAX_DESCRIPTION_LENGTH = 200
const MAX_AMOUNT_LENGTH = 20

type Props = {
  tripId: string
  members: { id: string; name: string }[]
  onExpenseRecorded?: (expense: Expense) => void
}

export function ExpenseForm({ tripId, members, onExpenseRecorded }: Props) {
  const router = useRouter()
  const submitting = useRef(false)
  const [isPending, startTransition] = useTransition()
  const [description, setDescription] = useState("")
  const [amount, setAmount] = useState("")
  const [paidBy, setPaidBy] = useState("")
  const [date, setDate] = useState("")
  const [error, setError] = useState<
    { message: string; field?: "amount" } | undefined
  >()
  const [message, setMessage] = useState("")

  // Shares follow the server's member order, like the balances.
  const parsedAmount = parseExpenseAmount(amount)
  const splitHint = formatExpenseSplitHint(
    amount,
    members.map((member) => member.id)
  )

  // Server errors have no field metadata, so any edit permits a fresh attempt.
  function clearError(field: "description" | "amount" | "paidBy" | "date") {
    setError((current) =>
      current?.field && current.field !== field ? current : undefined
    )
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || isPending) return

    setError(undefined)
    setMessage("")
    if (!parsedAmount.ok) {
      setError({ message: parsedAmount.error, field: "amount" })
      return
    }

    // The ref closes the gap before React renders the disabled submit button.
    submitting.current = true
    startTransition(async () => {
      try {
        const result = await recordExpense(tripId, {
          description,
          amount: parsedAmount.data,
          ...(paidBy && { paidBy }),
          date: date || localDateToIso(new Date()),
        })
        if (!result.ok) {
          setError({ message: result.error })
          return
        }

        setDescription("")
        setAmount("")
        setPaidBy("")
        setDate("")
        setMessage("Expense recorded.")
        if (onExpenseRecorded) {
          onExpenseRecorded(result.data)
        } else {
          router.refresh()
        }
      } catch {
        setError({ message: "Could not record the expense. Please try again." })
      } finally {
        submitting.current = false
      }
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" aria-busy={isPending}>
      <fieldset disabled={isPending} className="min-w-0 space-y-4">
        <legend className="sr-only">Record an expense</legend>
        <div className="space-y-2">
          <Label htmlFor="expense-description">Description</Label>
          <Input
            id="expense-description"
            name="description"
            value={description}
            onChange={(event) => {
              setDescription(event.target.value)
              clearError("description")
            }}
            maxLength={MAX_DESCRIPTION_LENGTH}
            placeholder="Dinner, taxi, tickets..."
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="expense-amount">Amount</Label>
          <Input
            id="expense-amount"
            name="amount"
            inputMode="decimal"
            value={amount}
            onChange={(event) => {
              setAmount(event.target.value)
              clearError("amount")
            }}
            maxLength={MAX_AMOUNT_LENGTH}
            aria-describedby="expense-split"
            placeholder="90.00"
            required
          />
          <p id="expense-split" className="text-sm text-muted-foreground">
            {splitHint}
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="expense-payer">Paid by</Label>
          <select
            id="expense-payer"
            name="paidBy"
            value={paidBy}
            onChange={(event) => {
              setPaidBy(event.target.value)
              clearError("paidBy")
            }}
            className="h-10 w-full min-w-0 border-b border-input bg-background text-sm outline-none focus-visible:border-ring"
          >
            <option value="">Me (default)</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="expense-date">Date (optional)</Label>
          <Input
            id="expense-date"
            name="date"
            type="date"
            value={date}
            onChange={(event) => {
              setDate(event.target.value)
              clearError("date")
            }}
            aria-describedby="expense-date-help"
          />
          <p id="expense-date-help" className="text-sm text-muted-foreground">
            Leave blank to use today.
          </p>
        </div>

        <Button type="submit" className="w-full" disabled={isPending}>
          {isPending ? "Recording..." : "Record expense"}
        </Button>
      </fieldset>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      )}
      {message && (
        <Alert role="status">
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      )}
    </form>
  )
}
