import { MAX_CODE_LENGTH, MAX_CODES_PER_EVENT, MIN_CODE_LENGTH, type JoinCodeStatus } from '@/lib/domain/joinCode'

export const JOIN_CODE_MESSAGES: Record<JoinCodeStatus, string> = {
  available: 'Available.',
  own: "One of this event's earlier codes.",
  current: 'This is the current code.',
  taken: 'That code is taken.',
  invalid: `Use ${MIN_CODE_LENGTH} to ${MAX_CODE_LENGTH} letters and numbers.`,
  blocked: "That code isn't allowed.",
  limit: `This event already has ${MAX_CODES_PER_EVENT} codes. You can switch back to an earlier one.`,
}
