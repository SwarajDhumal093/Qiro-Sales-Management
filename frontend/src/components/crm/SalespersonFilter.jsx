import { Users } from "lucide-react";
import { getSalespeople } from "../../lib/salespeople";
import { cn } from "../../lib/utils";

export function SalespersonFilter({ users, value, onChange, className, label = "Salesperson" }) {
  const salespeople = getSalespeople(users);
  if (salespeople.length === 0) return null;

  return (
    <div className={cn("qiro-filter-bar inline-flex items-center gap-2 rounded-xl border border-border bg-white px-3 py-1.5 shadow-2xs", className)}>
      <Users className="size-4 shrink-0 text-[#18476C]" />
      <label className="sr-only" htmlFor="salesperson-dropdown-filter">
        {label}
      </label>
      <select
        id="salesperson-dropdown-filter"
        aria-label="Filter by salesperson"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-7 min-w-[175px] cursor-pointer bg-transparent pr-2 text-sm font-semibold text-foreground outline-none"
      >
        <option value="">All salespeople</option>
        {salespeople.map((person) => (
          <option key={person.id} value={String(person.id)}>
            {person.name}
          </option>
        ))}
      </select>
    </div>
  );
}
