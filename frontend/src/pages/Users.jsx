import { useStaffFilter, filterBySalesperson } from "../components/crm/useStaffFilter";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, Plus, Target, Trash2, XCircle } from "lucide-react";
import { AppShell, GhostButton, TableShell, Td, Th } from "../components/crm/AppShell";
import { Avatar, Chip, initialsOf, statusTone } from "../components/crm/ui-bits";
import {
  ConfirmModal,
  EmptyRow,
  Field,
  FormModal,
  Input,
  RowMenu,
  SearchField,
  Select,
  formValues
} from "../components/crm/form";
import { crud, useLookups, useStaffRequests, useUsers } from "../lib/crm-store";

const defaultMonthRange = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const pad = (n) => String(n).padStart(2, "0");
  const lastDay = new Date(y, m + 1, 0).getDate();
  return {
    start: `${y}-${pad(m + 1)}-01`,
    end: `${y}-${pad(m + 1)}-${pad(lastDay)}`
  };
};

const toDateInput = (value) => (value ? String(value).slice(0, 10) : "");

function UserForm({ open, mode, user, roles, onClose }) {
  const raw = user?.raw ?? {};
  const defaults = defaultMonthRange();
  const defaultCreateRole =
    roles.find((r) => String(r.name).toUpperCase() === "SALES_PERSON")?.name ??
    roles[0]?.name ??
    "SALES_PERSON";
  const [selectedRole, setSelectedRole] = useState(
    mode === "edit"
      ? String(raw.role ?? defaultCreateRole).toUpperCase()
      : String(defaultCreateRole).toUpperCase()
  );
  const submit = async (fd) => {
    const body = formValues(fd);
    if (mode === "edit") {
      const { role, ...rest } = body;
      await crud.users.update(user.id, rest);
      if (role && role !== String(raw.role).toUpperCase()) await crud.users.setRole(user.id, role);
    } else {
      await crud.users.create(body);
    }
  };

  return (
    <FormModal
      key={`${mode}-${user?.id ?? "new"}-${open}`}
      open={open}
      title={mode === "edit" ? "Edit staff" : "Add staff"}
      submitLabel={mode === "edit" ? "Save changes" : "Add staff"}
      onClose={onClose}
      onSubmit={submit}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" required className="sm:col-span-2">
          <Input name="name" defaultValue={raw.name ?? ""} required autoFocus autoComplete="off" placeholder="Full name" />
        </Field>
        <Field label="Email" required={mode !== "edit"} className="sm:col-span-2">
          <Input
            type="email"
            name="email"
            defaultValue={raw.email ?? ""}
            required={mode !== "edit"}
            autoComplete="off"
            placeholder="staff@qiro.in"
          />
        </Field>
        {mode === "edit" ? null : (
          <Field label="Temporary password" required className="sm:col-span-2">
            <Input type="password" name="password" required minLength={6} autoComplete="new-password" placeholder="Minimum 6 characters" />
          </Field>
        )}
        <Field label="Role" required>
          <Select
            name="role"
            value={selectedRole}
            onChange={(event) => setSelectedRole(event.target.value)}
          >
            {roles.map((role) => (
              <option key={role.id} value={role.name}>
                {role.name.replace(/_/g, " ")}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Phone">
          <Input name="phone" defaultValue={raw.phone ?? ""} />
        </Field>
        {selectedRole === "SALES_PERSON" && (
          <>
            <Field label="Target sales (₹)">
              <Input
                type="number"
                name="target_amount"
                min="0"
                step="1000"
                defaultValue={raw.target_amount ?? ""}
                placeholder="e.g. 500000"
              />
            </Field>
            <Field label="Incentive percentage (%)">
              <Input
                type="number"
                name="incentive_percent"
                min="0"
                max="100"
                step="0.5"
                defaultValue={raw.incentive_percent ?? 5}
                placeholder="e.g. 5"
              />
            </Field>
            <Field label="Target start date">
              <Input
                type="date"
                name="target_start_date"
                defaultValue={toDateInput(raw.target_start_date) || defaults.start}
              />
            </Field>
            <Field label="Target end date">
              <Input
                type="date"
                name="target_end_date"
                defaultValue={toDateInput(raw.target_end_date) || defaults.end}
              />
            </Field>
          </>
        )}
      </div>
    </FormModal>
  );
}

const roleLabel = (role) =>
  String(role ?? "SALES_PERSON").toUpperCase() === "ADMIN" ? "Admin" : "Sales Person";

export default function Users() {
  const staff = useStaffFilter();
  const { data: users, loading } = useUsers();
  const { data: staffRequests, loading: requestsLoading } = useStaffRequests();
  const { roles } = useLookups();
  const [form, setForm] = useState(null);
  const [reviewingRequestId, setReviewingRequestId] = useState(null);
  const [requestError, setRequestError] = useState("");
  const [remove, setRemove] = useState(null);
  const [removeCustomerAccounts, setRemoveCustomerAccounts] = useState(false);
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") === "requests" ? "requests" : "staff";
  const setActiveTab = (tab) => setSearchParams(prev => { const next = new URLSearchParams(prev); if (tab === "requests") next.set("tab", "requests"); else next.delete("tab"); return next; });
  const allowedRoles = roles.filter((role) => ["ADMIN", "SALES_PERSON"].includes(String(role.name).toUpperCase()));
  const customerUsers = users.filter((u) => String(u.raw?.role ?? "").toUpperCase() === "CUSTOMER");

  const handleRequestAction = async (request, action) => {
    setReviewingRequestId(request.id);
    setRequestError("");
    try {
      if (action === "accept") {
        await crud.users.approveStaffRequest(request.id);
        setNotice(`${request.full_name} accepted and activated (${roleLabel(request.role)}).`);
      } else {
        await crud.users.rejectStaffRequest(request.id);
        setNotice(`${request.full_name}'s access request was rejected.`);
      }
    } catch (err) {
      setRequestError(err.message || `Unable to ${action} request`);
    } finally {
      setReviewingRequestId(null);
    }
  };

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const scoped = staff.person ? users.filter(u => String(u.id) === String(staff.person.id)) : users;
    if (!q) return scoped;
    return scoped.filter((u) =>
      [u.name, u.username, u.email, u.phone, u.role].join(" ").toLowerCase().includes(q)
    );
  }, [users, query, staff.person]);

  return (
    <AppShell
      title="Staff Management"
      actions={
        <>
          <GhostButton onClick={() => { setQuery(""); staff.reset(); }}>Clear search</GhostButton>
          <button
            onClick={() => setForm({ mode: "create" })}
            className="brand-surface inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-primary-foreground"
          >
            <Plus className="size-4" /> Add Staff
          </button>
          {customerUsers.length > 0 && (
            <button
              type="button"
              onClick={() => setRemoveCustomerAccounts(true)}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-4 text-sm font-semibold text-destructive transition-colors hover:bg-destructive/10"
            >
              <Trash2 className="size-4" /> Delete customer accounts ({customerUsers.length})
            </button>
          )}
          <Link
            to="/target"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
          >
            <Target className="size-4" /> Manage targets
          </Link>
        </>
      }
    >
      {notice && <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-sm font-semibold text-emerald-600">{notice}</p>}
      {requestError && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3.5 text-sm font-semibold text-destructive">{requestError}</p>}
      <div className="admin-staff-toolbar">
        <div className="qiro-filter-bar inline-flex items-center gap-2 rounded-xl border border-border bg-white px-3 py-1.5 shadow-2xs">
          <select
            aria-label="Staff management sections"
            value={activeTab}
            onChange={(e) => setActiveTab(e.target.value)}
            className="h-7 cursor-pointer bg-transparent pr-2 text-sm font-semibold text-foreground outline-none"
          >
            <option value="staff">Staff accounts</option>
            <option value="requests">
              Pending requests{staffRequests.length ? ` (${staffRequests.length})` : ""}
            </option>
          </select>
        </div>
        {activeTab === "staff" && staff.control}
        {activeTab === "staff" && (
          <SearchField value={query} onChange={setQuery} placeholder="Search teammates…" className="min-w-0 flex-1 sm:max-w-sm" />
        )}
      </div>

      {activeTab === "requests" ? (
        <TableShell>
          <thead>
            <tr>
              <Th>Applicant</Th>
              <Th>Mobile number</Th>
              <Th>Mail id</Th>
              <Th>Role</Th>
              <Th>Requested</Th>
              <Th className="text-right">Action</Th>
            </tr>
          </thead>
          <tbody>
            {staffRequests.length === 0 ? (
              <EmptyRow colSpan={6} message={requestsLoading ? "Loading requests…" : "No pending staff requests"} />
            ) : (
              staffRequests.map((request) => {
                const isBusy = reviewingRequestId === request.id;
                const isAdminRole = String(request.role ?? "").toUpperCase() === "ADMIN";
                return (
                  <tr key={request.id} className="transition-colors hover:bg-muted/50">
                    <Td>
                      <div className="flex items-center gap-3">
                        <Avatar initials={initialsOf(request.full_name)} />
                        <span className="font-semibold">{request.full_name}</span>
                      </div>
                    </Td>
                    <Td className="text-muted-foreground">{request.phone}</Td>
                    <Td className="text-muted-foreground">{request.email || "—"}</Td>
                    <Td>
                      <Chip tone={isAdminRole ? "primary" : "info"}>
                        {roleLabel(request.role)}
                      </Chip>
                    </Td>
                    <Td className="text-sm text-muted-foreground">
                      {new Date(request.created_at).toLocaleDateString("en-IN")}
                    </Td>
                    <Td className="text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={reviewingRequestId !== null}
                          onClick={() => handleRequestAction(request, "accept")}
                          className="brand-surface inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-bold text-primary-foreground disabled:opacity-60"
                        >
                          <CheckCircle2 className="size-4" /> {isBusy ? "Processing…" : "Accept"}
                        </button>
                        <button
                          type="button"
                          disabled={reviewingRequestId !== null}
                          onClick={() => handleRequestAction(request, "reject")}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 text-xs font-bold text-destructive transition-colors hover:bg-destructive/15 disabled:opacity-60"
                        >
                          <XCircle className="size-4" /> Reject
                        </button>
                      </div>
                    </Td>
                  </tr>
                );
              })
            )}
          </tbody>
        </TableShell>
      ) : (
        <>
          <TableShell>
            <thead>
              <tr>
                <Th>Teammate</Th>
                <Th>Login</Th>
                <Th>Phone</Th>
                <Th>Role</Th>
                <Th>Target &amp; Incentive</Th>
                <Th>Status</Th>
                <Th>Last active</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <EmptyRow colSpan={8} message={loading ? "Loading users…" : "No teammates found"} />
              ) : (
                rows.map((u) => {
                  const active = String(u.raw?.status ?? "ACTIVE").toUpperCase() === "ACTIVE";
                  const isCustomerAccount = String(u.raw?.role ?? "").toUpperCase() === "CUSTOMER";
                  const hasTarget = Number(u.raw?.target_amount || 0) > 0;
                  const incentivePct = u.raw?.incentive_percent != null ? `${Number(u.raw.incentive_percent)}%` : null;
                  const dateRange =
                    u.raw?.target_start_date || u.raw?.target_end_date
                      ? `${toDateInput(u.raw.target_start_date) || "—"} to ${toDateInput(u.raw.target_end_date) || "—"}`
                      : null;
                  return (
                    <tr key={u.id} className="transition-colors hover:bg-muted/50">
                      <Td>
                        <div className="flex items-center gap-3">
                          <Avatar initials={initialsOf(u.name)} />
                          <span className="font-semibold">{u.name}</span>
                        </div>
                      </Td>
                      <Td className="text-muted-foreground">{u.username || u.email || "—"}</Td>
                      <Td className="text-muted-foreground">{u.phone || "—"}</Td>
                      <Td>
                        {String(u.raw?.role ?? "").toUpperCase() === "CUSTOMER" ? (
                          <Chip tone="warning">Customer login</Chip>
                        ) : (
                          <Select
                            className="h-8 w-[150px] text-xs font-semibold"
                            value={String(u.raw?.role ?? "").toUpperCase()}
                            onChange={(e) => crud.users.setRole(u.id, e.target.value)}
                          >
                            {allowedRoles.map((role) => (
                              <option key={role.id} value={role.name}>
                                {role.name.replace(/_/g, " ")}
                              </option>
                            ))}
                          </Select>
                        )}
                      </Td>
                      <Td className="text-xs">
                        {hasTarget ? (
                          <div>
                            <p className="numeric font-bold text-[#0F172A]">
                              ₹{Number(u.raw.target_amount).toLocaleString("en-IN")}
                              {incentivePct ? ` · ${incentivePct}` : ""}
                            </p>
                            {dateRange && <p className="text-[11px] text-muted-foreground">{dateRange}</p>}
                          </div>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </Td>
                      <Td>
                        <Chip tone={statusTone(u.status)} dot>
                          {u.status}
                        </Chip>
                      </Td>
                      <Td className="text-sm text-muted-foreground">{u.lastSeen}</Td>
                      <Td className="text-right">
                        <RowMenu
                          items={[
                            ...(!isCustomerAccount ? [
                              { label: "Edit staff", onSelect: () => setForm({ mode: "edit", user: u }) },
                              {
                                label: active ? "Deactivate" : "Activate",
                                onSelect: () => crud.users.setStatus(u.id, active ? "INACTIVE" : "ACTIVE")
                              }
                            ] : []),
                            { label: "Delete user", danger: true, onSelect: () => setRemove(u) }
                          ]}
                        />
                      </Td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </TableShell>
        </>
      )}

      <UserForm
        key={`${form?.mode ?? "closed"}-${form?.user?.id ?? "new"}`}
        open={Boolean(form)}
        mode={form?.mode}
        user={form?.user}
        roles={allowedRoles}
        onClose={() => setForm(null)}
      />
      <ConfirmModal
        open={removeCustomerAccounts}
        title="Delete customer login accounts"
        message={`Permanently delete ${customerUsers.length} CUSTOMER login account${customerUsers.length === 1 ? "" : "s"}? CRM customer records will be kept. Accounts with linked records may block deletion.`}
        confirmLabel="Delete accounts"
        onClose={() => setRemoveCustomerAccounts(false)}
        onConfirm={async () => {
          const result = await crud.users.removeCustomerAccounts();
          const count = result?.data?.deletedCount ?? 0;
          setNotice(`${count} customer login account${count === 1 ? "" : "s"} deleted.`);
        }}
      />
      <ConfirmModal
        open={Boolean(remove)}
        title="Delete user"
        message={remove ? `${remove.name} will lose access immediately.` : ""}
        onClose={() => setRemove(null)}
        onConfirm={() => crud.users.remove(remove.id)}
      />
    </AppShell>
  );
}
