// The pure rules of the team: what a change does to a role and active flag, and when it takes
// an active admin away.
import type { UserRole } from "../../../../shared/contracts/auth";
import type { UserStateRow } from "../auth";

/** The role and active flag after a change; anything not given (or not valid) keeps its value. */
export function nextUserState(
  row: Pick<UserStateRow, "role" | "is_active">,
  input: { role: unknown; isActive: unknown },
): { role: UserRole; isActive: number } {
  const role = input.role === "admin" || input.role === "member" ? input.role : row.role;
  const isActive = typeof input.isActive === "boolean" ? (input.isActive ? 1 : 0) : row.is_active;
  return { role, isActive };
}

/** Whether a change takes an active admin away (demoted or deactivated). */
export const removesAnAdmin = (row: Pick<UserStateRow, "role" | "is_active">, next: { role: UserRole; isActive: number }): boolean =>
  row.role === "admin" && row.is_active === 1 && (next.role !== "admin" || next.isActive === 0);
