/**
 * Which template strings state a legal fact, and which fact in data/legal.json backs each.
 * A sentence whose facts are not all confirmed is left out of the documents (see documents.ts),
 * and the README lists it under "Needs checking". Fees are handled separately per state.
 */
export const LEGAL_REFS = {
  "rti.heading": ["application_languages"],
  "rti.replyPeriod": ["reply_period_days", "reply_period_start"],
  "rti.feeBpl": ["bpl_fee_exemption"],
  "instructions.attachBpl": ["bpl_fee_exemption"],
  "instructions.whichCopy": ["application_languages"],
  "instructions.replyPeriod": ["reply_period_days", "reply_period_start"],
  "instructions.helpWriting": ["duty_to_assist_oral"],
  "instructions.transfer": ["transfer_duty"],
  "appeal.heading": ["first_appeal_authority"],
  "appeal.to": ["first_appeal_authority"],
  "appeal.noReply": ["reply_period_days", "deemed_refusal"],
  "appeal.request": ["free_if_late"],
  "appealInstructions.submit": ["first_appeal_authority"],
  "appealInstructions.period": ["first_appeal_period"],
  "ui.receivedSaved": ["reply_period_days", "reply_period_start", "days_counting_rule"],
  "ui.dueIn": ["reply_period_days"],
  "ui.dueToday": ["reply_period_days"],
  "ui.overdue": ["reply_period_days", "deemed_refusal", "first_appeal_period"],
} as const satisfies Record<string, readonly string[]>;

export type LegalRefKey = keyof typeof LEGAL_REFS;
