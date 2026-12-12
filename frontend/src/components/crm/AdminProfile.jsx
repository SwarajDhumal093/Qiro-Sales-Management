import { useRef, useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { Camera, ChevronRight, LogOut, RefreshCw, Trash2, X } from "lucide-react";
import { titleCase } from "../../lib/crm-store";
import { WorkspaceDialog } from "./WorkspaceDialog";

export const buildFields = (user, roleLabel) => [
  { label: "Full name", value: user?.name ?? "\u2014" },
  { label: "Role", value: roleLabel },
  { label: "Username", value: user?.username ?? "\u2014" },
  { label: "Phone", value: user?.phone ?? "\u2014" },
  { label: "Email", value: user?.email ?? "\u2014" },
  { label: "Account status", value: user?.status ? String(user.status) : "Active" },
  { label: "User ID", value: user?.id ? `QT-${String(user.id).padStart(4, "0")}` : "\u2014" },
  {
    label: "Joined",
    value: user?.createdAt || user?.created_at
      ? new Date(user.createdAt ?? user.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
      : "\u2014"
  }
];

const photoEvent = "qiro-profile-photo";
const photoKey = (id) => `qiro.profile.photo.${id}`;

function subscribe(listener) {
  window.addEventListener("storage", listener);
  window.addEventListener(photoEvent, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(photoEvent, listener);
  };
}

export function useProfilePhoto(id) {
  return useSyncExternalStore(subscribe, () => {
    try { return id ? localStorage.getItem(photoKey(id)) : null; }
    catch { return null; }
  });
}

export function ProfilePortrait({ user, className = "" }) {
  const photo = useProfilePhoto(user.id);
  const initials = (user.name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(s => s[0]).join("").toUpperCase();
  return <span aria-hidden="true" className={`account-portrait ${className}`}>
    {photo ? <img src={photo} alt="" /> : initials}
  </span>;
}

export function ProfileIdentity({ user, controls }) {
  const input = useRef(null);
  const photo = useProfilePhoto(user.id);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function upload(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    setSaving(true);
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 256;
      const edge = Math.min(image.naturalWidth, image.naturalHeight);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, 256, 256);
      ctx.drawImage(image, (image.naturalWidth-edge)/2, (image.naturalHeight-edge)/2, edge, edge, 0, 0, 256, 256);
      localStorage.setItem(photoKey(user.id), canvas.toDataURL("image/jpeg", .86));
      window.dispatchEvent(new Event(photoEvent));
    } catch { setError("Could not save the photo. Try another image or check browser storage."); }
    finally { URL.revokeObjectURL(url); setSaving(false); }
  }
  function remove() {
    try {
      localStorage.removeItem(photoKey(user.id));
      window.dispatchEvent(new Event(photoEvent));
      setError("");
    } catch { setError("Could not remove the photo from browser storage."); }
  }
  return <header className="account-identity">
    {controls && <div className="account-drawer-tools">{controls}</div>}
    <div className="flex items-center gap-4">
      <button type="button" className="account-photo-button" aria-label="Upload profile photo" disabled={saving} onClick={() => input.current.click()}>
        <ProfilePortrait user={user} /><Camera aria-hidden="true" size={20} />
      </button>
      <input hidden ref={input} type="file" accept="image/*" onChange={upload} />
      <div className="min-w-0">
        <h2 className="break-words text-xl font-bold">{user.name}</h2>
        <span className="account-role">{titleCase(user.role)}</span>
        {photo && <button type="button" className="account-remove" disabled={saving} onClick={remove}><Trash2 size={14} />Remove photo</button>}
      </div>
    </div>
    {error && <p role="alert" className="mt-3 text-sm">{error}</p>}
  </header>;
}

export function AccountDetails({ fields }) {
  return <section className="account-details"><h3>Account details</h3>
    <dl>{fields.map(({label, value}) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
  </section>;
}

export function ProfileDrawer({ user, fields, onClose, onRefresh, refreshing, refreshError, onSignOut }) {
  return <WorkspaceDialog label="My profile" className="qiro-dialog account-drawer" onDismiss={onClose} dismissOutside>
    <ProfileIdentity user={user} controls={<>
      <button type="button" onClick={onRefresh} disabled={refreshing}><RefreshCw size={15} />{refreshing ? "Refreshing…" : "Refresh"}</button>
      <button type="button" aria-label="Close profile drawer" onClick={onClose}><X size={18}/></button>
    </>} />
    <div className="account-drawer-body">
      {refreshError && <p role="alert" className="mb-3 text-sm text-destructive">{refreshError}</p>}
      <AccountDetails fields={fields} />
      <Link className="account-full-link" to="/profile" onClick={onClose}>View full profile <ChevronRight size={16}/></Link>
    </div>
    <footer><button type="button" onClick={onClose}>Close</button>
      <button type="button" onClick={onSignOut}><LogOut size={16}/>Sign out</button></footer>
  </WorkspaceDialog>;
}
