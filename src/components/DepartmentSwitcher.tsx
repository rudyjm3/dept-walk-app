import { switchDepartment } from "@/app/actions";
import { RefreshNav } from "@/components/RefreshNav";
import type { Department } from "@/lib/department";

export function DepartmentSwitcher({ list, currentId, back }: { list: Department[]; currentId: string; back: string }) {
  if (list.length < 2) return null;
  return (
    <form action={switchDepartment} className="grid max-w-xl grid-cols-2 overflow-hidden rounded-lg border-[1.5px] border-[#6f8ba6]">
      <input type="hidden" name="back" value={back} />
      <RefreshNav on={currentId} />
      {list.map((d) => (
        <button key={d.id} name="id" value={d.id} aria-pressed={d.id === currentId}
          className={`min-h-11 cursor-pointer px-2 text-[15px] ${d.id === currentId ? "bg-white font-bold text-ink" : "font-semibold text-white"}`}>
          {d.number} {d.name}
        </button>
      ))}
    </form>
  );
}
