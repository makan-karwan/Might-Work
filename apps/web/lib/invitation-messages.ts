// Messages from lib/invitations.ts that the invitation pages react to (issue #20, US-07).
// That file is "use server", so it can only export async functions; the constant lives here, and
// invitation-messages.test.ts fails if the two ever stop matching.

// What getInvitation() and acceptInvitation() say for a link that is wrong, already used, or for
// someone else. The invitation page shows "Invitation no longer valid" for it (US-07).
export const INVITATION_NOT_FOUND = "Invitation not found"
