"use client"

import { useRef, useState, useTransition, type FormEvent } from "react"
import { useRouter } from "next/navigation"

import { computeBalances } from "@/lib/balances"
import { recordExpense, type Expense } from "@/lib/expenses"
import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"

import { formatAmount, parseExpenseAmount } from "./expense-utils"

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
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  // Use the same cents allocation as the balances, in the server's member order. Nobody paid
  // yet, so leave out the line that credits the payer.
  const parsedAmount = parseExpenseAmount(amount)
  const shares = parsedAmount.ok
    ? computeBalances(
        [{ amount: parsedAmount.data, payerId: null }],
        members.map((member) => member.id)
      )
        .filter((balance) => !balance.former)
        .map((balance) => -balance.balance)
    : []
  const smallestShare = Math.min(...shares)
  const largestShare = Math.max(...shares)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || isPending) return

    setError("")
    setMessage("")
    if (!parsedAmount.ok) {
      setError(parsedAmount.error)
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
          ...(date && { date }),
        })
        if (!result.ok) {
          setError(result.error)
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
        setError("Could not record the expense. Please try again.")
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
            onChange={(event) => setDescription(event.target.value)}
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
            onChange={(event) => setAmount(event.target.value)}
            maxLength={MAX_AMOUNT_LENGTH}
            aria-describedby="expense-split"
            placeholder="90.00"
            required
          />
          <p id="expense-split" className="text-sm text-muted-foreground">
            {shares.length > 0
              ? smallestShare === largestShare
                ? `${formatAmount(smallestShare)} per member.`
                : `${formatAmount(smallestShare)}–${formatAmount(largestShare)} per member. Extra cents follow member order.`
              : `Split equally among ${members.length} members, to the nearest cent.`}
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="expense-payer">Paid by</Label>
          <select
            id="expense-payer"
            name="paidBy"
            value={paidBy}
            onChange={(event) => setPaidBy(event.target.value)}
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
            onChange={(event) => setDate(event.target.value)}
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
          <AlertDescription>{error}</AlertDescription>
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
