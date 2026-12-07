// What each team role is offered on screen. The database enforces the same
// rules; this only keeps buttons that would be refused out of sight.

export interface Access {
  /** Properties, repairs, tenants, messages to professionals. */
  run: boolean;
  answerPrices: boolean;
  seeMoney: boolean;
  changeMoney: boolean;
  /** Someone limited to chosen properties cannot add new ones. */
  addProperties: boolean;
}

export const FULL_ACCESS: Access = { run: true, answerPrices: true, seeMoney: true, changeMoney: true, addProperties: true };

const RUN = ["owner", "administrator", "property_manager", "coordinator"];
const ANSWER = ["owner", "administrator", "property_manager"];
const SEE_MONEY = ["owner", "administrator", "accounting", "property_manager", "read_only"];
const CHANGE_MONEY = ["owner", "administrator", "accounting"];

/** An unknown or missing role is offered nothing. */
export function accessFor(role: string | null | undefined, allProperties: boolean): Access {
  const has = (roles: string[]) => !!role && roles.includes(role);
  return {
    run: has(RUN),
    answerPrices: has(ANSWER),
    seeMoney: has(SEE_MONEY),
    changeMoney: has(CHANGE_MONEY),
    addProperties: has(RUN) && (allProperties || role === "owner" || role === "administrator"),
  };
}
