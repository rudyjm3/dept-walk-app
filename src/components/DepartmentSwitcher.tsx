"use client";

import { createPortal, useFormStatus } from "react-dom";
import { switchDepartment } from "@/app/actions";
import { RefreshNav } from "@/components/RefreshNav";
import type { Department } from "@/lib/department";
import { WalkLoading } from "./WalkLoading";

/** The buttons, showing the one just tapped as picked, and someone walking an aisle if the page takes a moment. */
function Choices({ list, currentId }: { list: Department[]; currentId: string }) {
  const { pending, data } = useFormStatus();
  const going = pending ? list.find((d) => d.id === data.get("id")) : undefined;
  const picked = going?.id ?? currentId;
  return (
    <>
      {list.map((d) => (
        <button key={d.id} name="id" value={d.id} aria-pressed={d.id === picked}
          // Already here, or on the way.
          onClick={(e) => { if (pending || d.id === currentId) e.preventDefault(); }}
          className={`min-h-11 cursor-pointer px-2 text-[15px] ${d.id === picked ? "bg-white font-bold text-ink" : "font-semibold text-white"}`}>
          {d.number} {d.name}
        </button>
      ))}
      {going && createPortal(<WalkLoading label={`Loading ${going.name}`} />, document.body)}
    </>
  );
}

export function DepartmentSwitcher({ list, currentId, back }: { list: Department[]; currentId: string; back: string }) {
  if (list.length < 2) return null;
  const pick = (form: FormData) => {
    // Already on the page to show: it is redrawn in the same trip instead of being asked for again.
    if (location.pathname + location.search === back) form.set("stay", "1");
    return switchDepartment(form);
  };
  return (
    <form action={pick} className="grid max-w-xl grid-cols-2 overflow-hidden rounded-lg border-[1.5px] border-[#6f8ba6]">
      <input type="hidden" name="back" value={back} />
      <RefreshNav on={currentId} />
      <Choices list={list} currentId={currentId} />
    </form>
  );
}
