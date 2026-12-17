import type { Settlement } from "@/lib/balances"

import { formatAmount } from "./expense-utils"

type Props = {
  settlements: readonly Settlement[]
  members: readonly { id: string; name: string }[]
  hasExpenses: boolean
  hasFormerPayer: boolean
}

// Who should pay whom to settle up, or why there is nothing to pay. Shown on the Expenses page and
// on the trip overview, so both always say the same. <bdi> keeps a Kurdish or Arabic name from
// turning around the amount after it.
export function SettlementList({
  settlements,
  members,
  hasExpenses,
  hasFormerPayer,
}: Props) {
  if (settlements.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {settledMessage(hasExpenses, hasFormerPayer)}
      </p>
    )
  }

  const names = new Map(members.map((member) => [member.id, member.name]))
  return (
    <ul className="space-y-2 text-sm">
      {settlements.map((payment) => (
        <li key={`${payment.from}-${payment.to}`} className="break-words">
          <bdi>{names.get(payment.from)}</bdi> owes{" "}
          <bdi>{names.get(payment.to)}</bdi>{" "}
          <strong className="tabular-nums">
            {formatAmount(payment.amount)}
          </strong>
          .
        </li>
      ))}
    </ul>
  )
}

// Why nobody has to pay anyone.
function settledMessage(hasExpenses: boolean, hasFormerPayer: boolean): string {
  if (hasFormerPayer) return "Current members are settled up with each other."
  if (hasExpenses) return "Everyone is settled up."
  return "No balances yet. Record the first expense to see who owes whom."
}
