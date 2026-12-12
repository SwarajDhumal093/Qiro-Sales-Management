/**
 * Resolves the destination path for a notification click across both Admin and Salesperson modules.
 */
export function resolveNotificationRoute(notification, userRole = "") {
  const raw = notification?.raw ?? notification ?? {};
  const relatedType = String(raw.related_type || "").toUpperCase();
  const relatedId = raw.related_id;
  const nType = String(raw.notification_type || raw.type || "").toUpperCase();
  const text = `${notification?.title || ""} ${notification?.body || raw.message || ""}`.toLowerCase();
  const isAdmin = String(userRole || "").toUpperCase() === "ADMIN";

  // Explicit event metadata takes priority over words in a person's name/message.
  if (relatedType === "STAFF_REQUEST" || nType.startsWith("STAFF_")) return isAdmin ? "/users?tab=requests" : "/";
  if (relatedType === "LEAVE" || nType.startsWith("LEAVE_")) return isAdmin ? `/attendance?date=all${relatedId ? `&leaveId=${encodeURIComponent(relatedId)}` : ""}` : "/leave";
  if (relatedType === "TARGET" || nType.startsWith("TARGET_") || nType.startsWith("SALARY_")) return "/target";
  if (relatedType === "HOLIDAY") return "/calendar";
  if (relatedType === "FOLLOW_UP" || nType.startsWith("FOLLOW_UP")) return "/follow-ups";
  if (relatedType === "QUOTATION" || nType.startsWith("QUOTATION_")) return "/quotations";
  if (relatedType === "PROFORMA" || nType.startsWith("PROFORMA_")) return "/proforma";
  if (["INVOICE","SALE"].includes(relatedType) || nType.startsWith("INVOICE_")) return "/invoices";
  if (["LEAD","LEADS"].includes(relatedType) && relatedId) {
    return `/leads/${relatedId}`;
  }
  if (relatedType === "FOLLOW_UP" || nType.includes("FOLLOW_UP") || text.includes("follow-up") || text.includes("followup") || text.includes("schedule")) {
    return relatedId && relatedType === "LEAD" ? `/leads/${relatedId}` : "/follow-ups";
  }
  if (relatedType === "QUOTATION" || nType.includes("QUOTATION") || text.includes("quotation")) {
    return "/quotations";
  }
  if (relatedType === "PROFORMA" || nType.includes("PROFORMA") || text.includes("proforma")) {
    return "/proforma";
  }
  if (relatedType === "SALE" || relatedType === "INVOICE" || nType.includes("INVOICE") || nType.includes("PAYMENT") || text.includes("invoice") || text.includes("payment")) {
    return "/invoices";
  }
  if (relatedType === "LEAVE" || relatedType === "HOLIDAY" || nType.includes("LEAVE") || text.includes("leave") || text.includes("holiday")) {
    return "/calendar";
  }
  if (relatedType === "STAFF_REQUEST" || nType.includes("STAFF") || text.includes("staff request") || text.includes("registration")) {
    return isAdmin ? "/users?tab=requests" : "/";
  }
  if (relatedType === "DEAL" || nType.includes("DEAL") || text.includes("deal") || text.includes("pipeline")) {
    return "/pipeline";
  }
  if (nType.includes("LEAD") || text.includes("lead")) {
    return relatedId ? `/leads/${relatedId}` : "/leads";
  }
  if (text.includes("target") || text.includes("salary") || text.includes("incentive")) {
    return "/target";
  }
  return "/leads";
}
