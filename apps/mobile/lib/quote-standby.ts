/**
 * What a pro on standby reads beside their own price: the customer chose
 * someone else, but may change their mind. Free of imports so it can be tested.
 */
export const STANDBY_PRO_TEXT = 'The customer has chosen another pro. You are still on the list.';
export const STANDBY_PRO_HINT =
  "If the customer changes their mind, your price is waiting for an answer again. You cannot see who was chosen, and the customer's contact details stay private.";

/** Whether a pro may still change their own price in this state. */
export function proMayChangeQuote(status: string | null | undefined): boolean {
  return status !== 'accepted' && status !== 'standby';
}
