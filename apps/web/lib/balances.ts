// Balances for shared expenses (issue #65): every expense is split equally between all current
// members of the trip. Works in whole cents so the balances always add up to exactly zero.

export type Balance = {
  userId: string
  // What they paid minus their share: positive means others owe them, negative means they owe.
  balance: number
}

export type Settlement = { from: string; to: string; amount: number }

// One balance per member, in the order given. Expenses paid by someone no longer on the trip
// (payerId null or not a member) are still shared, but nobody is credited for paying them.
export function computeBalances(
  expenses: { amount: number; payerId: string | null }[],
  memberIds: string[]
): Balance[] {
  const cents = new Map(memberIds.map((id) => [id, 0]))
  if (memberIds.length === 0) return []

  for (const expense of expenses) {
    const total = Math.round(expense.amount * 100)
    const share = Math.floor(total / memberIds.length)
    // The cents that do not divide evenly go to the first members, one each.
    const remainder = total - share * memberIds.length

    memberIds.forEach((id, index) => {
      cents.set(id, cents.get(id)! - share - (index < remainder ? 1 : 0))
    })
    if (expense.payerId !== null && cents.has(expense.payerId)) {
      cents.set(expense.payerId, cents.get(expense.payerId)! + total)
    }
  }

  return memberIds.map((userId) => ({ userId, balance: cents.get(userId)! / 100 }))
}

// Who should pay whom to settle up, with as few payments as this simple greedy method finds:
// the member who owes the most pays the member who is owed the most, and so on.
export function settleUp(balances: Balance[]): Settlement[] {
  const owes = balances
    .filter((b) => b.balance < 0)
    .map((b) => ({ id: b.userId, cents: -Math.round(b.balance * 100) }))
    .sort((a, b) => b.cents - a.cents)
  const owed = balances
    .filter((b) => b.balance > 0)
    .map((b) => ({ id: b.userId, cents: Math.round(b.balance * 100) }))
    .sort((a, b) => b.cents - a.cents)

  const settlements: Settlement[] = []
  let i = 0
  let j = 0
  while (i < owes.length && j < owed.length) {
    const cents = Math.min(owes[i]!.cents, owed[j]!.cents)
    settlements.push({ from: owes[i]!.id, to: owed[j]!.id, amount: cents / 100 })
    owes[i]!.cents -= cents
    owed[j]!.cents -= cents
    if (owes[i]!.cents === 0) i++
    if (owed[j]!.cents === 0) j++
  }
  return settlements
}
