const normalize = (value) => String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

export const getSalespeople = (users) =>
  users
    .filter((user) => {
      const role = String(user.role ?? user.raw?.role ?? "").toUpperCase().replace(/\s+/g, "_");
      return role === "SALES_PERSON";
    })
    .sort((a, b) => String(a.name ?? "").localeCompare(String(b.name ?? "")));

export const filterBySalesperson = (rows, salesperson) => {
  if (!salesperson) return rows;
  return rows.filter((row) => {
    const raw = row.raw ?? row;
    const assignedTo = raw.assigned_to ?? raw.assigned_to_id ?? raw.assigned_user_id;
    if (assignedTo !== undefined && assignedTo !== null && assignedTo !== "") {
      return String(assignedTo) === String(salesperson.id);
    }
    return normalize(row.owner ?? raw.assigned_user) === normalize(salesperson.name);
  });
};
