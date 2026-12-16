import { switchDepartment } from "@/app/actions";
import { RefreshNav } from "@/components/RefreshNav";
import type { Department } from "@/lib/department";

export function DepartmentSwitcher({ list, currentId, back }: { list: Department[]; currentId: string; back: string }) {
  if (list.length < 2) return null;
  return (
    <form action={switchDepartment} className="grid grid-cols-2 gap-1">
      <input type="hidden" name="back" value={back} />
      <RefreshNav on={currentId} />
      {list.map((d) => (
        <button key={d.id} name="id" value={d.id} aria-pressed={d.id === currentId}
          className={`chip ${d.id === currentId ? "!border-[#0f5f52] !bg-[#0f5f52] text-white" : ""}`}>
          {d.number} {d.name}
        </button>
      ))}
    </form>
  );
}
