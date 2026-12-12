import { useState } from "react";
import { useAuth } from "../../lib/auth";
import { useUsers } from "../../lib/crm-store";
import { getSalespeople, filterBySalesperson } from "../../lib/salespeople";
import { SalespersonFilter } from "./SalespersonFilter";
export function useStaffFilter() {
  const { user } = useAuth();
  const { data: users } = useUsers();
  const [id, setId] = useState("");
  const isAdmin = String(user?.role ?? "").toUpperCase() === "ADMIN";
  const person = isAdmin ? getSalespeople(users ?? []).find(u => String(u.id) === id) : undefined;
  const control = isAdmin ? <SalespersonFilter users={users ?? []} value={id} onChange={setId} /> : null;
  return { person, control, reset: () => setId("") };
}
export { filterBySalesperson };
