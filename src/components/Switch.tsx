import { setSwitch } from "@/app/actions";
import type { SwitchName } from "@/lib/switches";
import { SubmitButton } from "./SubmitButton";

export function Switch({ name, on, label }: { name: SwitchName; on: boolean; label: string }) {
  return (
    <form action={setSwitch}>
      <input type="hidden" name="name" value={name} />
      <input type="hidden" name="on" value={on ? "" : "1"} />
      <SwitchButton on={on} label={label} />
    </form>
  );
}

/** The switch itself, for a form that saves somewhere else. It submits the form it is in. */
export function SwitchButton({ on, label }: { on: boolean; label: string }) {
  return (
    <SubmitButton role="switch" aria-checked={on} busy="Changing…" className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 text-left text-sm font-semibold">
      <span>{label}</span>
      <span aria-hidden className={`flex h-7 w-12 flex-none items-center rounded-full p-0.5 ${on ? "justify-end bg-brand" : "justify-start bg-edge"}`}>
        <span className="size-6 rounded-full bg-white" />
      </span>
    </SubmitButton>
  );
}
