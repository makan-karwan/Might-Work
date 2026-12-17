// Balances for shared expenses (issues #65, #114): every expense is split equally between the
// current members who had joined the trip when it was recorded. Works in whole cents so the
// balances always add up to exactly zero.

export type Balance = {
  userId: string
  // What they paid minus their share: positive means others owe them, negative means they owe.
  balance: number
  // Set on someone who paid for the group but is no longer on the trip (issue #97).
  former?: true
}

export type Settlement = { from: string; to: string; amount: number }

// The balance line for expenses whose payer has deleted their account. Those payers cannot be told
// apart, so they share one line.
export const DELETED_ACCOUNT = "deleted-account"

type ExpenseToSplit = {
  amount: number
  payerId: string | null
  // When the expense was recorded. Without it, every current member shares the expense.
  createdAt?: string
}

type MemberToCharge = {
  id: string
  // When they joined the trip. Without it, they share every expense.
  joinedAt?: string
}

// The current members who had joined the trip when an expense was recorded. Compares times, not
// text, because Postgres trims fractional seconds.
export function membersWhoHadJoined<Member extends MemberToCharge>(
  expense: Pick<ExpenseToSplit, "createdAt">,
  members: readonly Member[]
): Member[] {
  return members.filter(
    (member) =>
      !member.joinedAt ||
      !expense.createdAt ||
      !(Date.parse(member.joinedAt) > Date.parse(expense.createdAt))
  )
}

// The members who share an expense: those who had joined the trip when it was recorded. Someone who
// joined later owes nothing for it. If none of them are current members any more (the people it
// was shared with have all left), everyone shares it, so the balances still add up to zero.
// The expenses page uses it too, so what it says always matches the balances.
export function sharingMembers<Member extends MemberToCharge>(
  expense: Pick<ExpenseToSplit, "createdAt">,
  members: readonly Member[]
): Member[] {
  const joined = membersWhoHadJoined(expense, members)
  return joined.length > 0 ? joined : [...members]
}

// One balance per member, in the order given, then one per former member who paid for the group.
// Every expense is shared between the members who had joined when it was recorded, and whoever
// paid it is credited even if they have left the trip or deleted their account, so the balances
// always add up to zero. The former members' lines are for information only (see settleUp).
export function computeBalances(
  expenses: ExpenseToSplit[],
  members: MemberToCharge[]
): Balance[] {
  if (members.length === 0) return []
  const cents = new Map(members.map(({ id }) => [id, 0]))
  const formerCents = new Map<string, number>()

  for (const expense of expenses) {
    const total = Math.round(expense.amount * 100)
    const sharing = sharingMembers(expense, members)
    const share = Math.floor(total / sharing.length)
    // The cents that do not divide evenly go to the first sharing members, one each.
    const remainder = total - share * sharing.length

    sharing.forEach(({ id }, index) => {
      cents.set(id, cents.get(id)! - share - (index < remainder ? 1 : 0))
    })

    const payerId = expense.payerId ?? DELETED_ACCOUNT
    if (cents.has(payerId)) cents.set(payerId, cents.get(payerId)! + total)
    else formerCents.set(payerId, (formerCents.get(payerId) ?? 0) + total)
  }

  return [
    ...members.map(({ id: userId }) => ({
      userId,
      balance: cents.get(userId)! / 100,
    })),
    ...[...formerCents].map(([userId, owed]) => ({
      userId,
      balance: owed / 100,
      former: true as const,
    })),
  ]
}

// Who should pay whom, with as few payments as this simple greedy method finds: the member who owes
// the most pays the member who is owed the most, and so on. Former members' lines are for
// information only: paying them back happens outside the app, so no payment goes to them.
export function settleUp(balances: Balance[]): Settlement[] {
  const current = balances.filter((b) => !b.former)
  const owes = current
    .filter((b) => b.balance < 0)
    .map((b) => ({ id: b.userId, cents: -Math.round(b.balance * 100) }))
    .sort((a, b) => b.cents - a.cents)
  const owed = current
    .filter((b) => b.balance > 0)
    .map((b) => ({ id: b.userId, cents: Math.round(b.balance * 100) }))
    .sort((a, b) => b.cents - a.cents)

  const settlements: Settlement[] = []
  let i = 0
  let j = 0
  while (i < owes.length && j < owed.length) {
    const cents = Math.min(owes[i]!.cents, owed[j]!.cents)
    settlements.push({
      from: owes[i]!.id,
      to: owed[j]!.id,
      amount: cents / 100,
    })
    owes[i]!.cents -= cents
    owed[j]!.cents -= cents
    if (owes[i]!.cents === 0) i++
    if (owed[j]!.cents === 0) j++
  }
  return settlements
}
