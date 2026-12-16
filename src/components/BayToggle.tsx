import { setBayOrder } from "@/app/actions";
import type { BayOrderScreen } from "@/lib/bay-order";
import { SubmitButton } from "./SubmitButton";

/** A switch between the list by issue and the list by bay. The choice is remembered on the device. */
export function BayToggle({ screen, on }: { screen: BayOrderScreen; on: boolean }) {
  return (
    <form action={setBayOrder}>
      <input type="hidden" name="screen" value={screen} />
      <input type="hidden" name="on" value={on ? "" : "1"} />
      <SubmitButton role="switch" aria-checked={on} busy="Changing…" className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 text-left text-sm font-semibold">
        <span>Group by bay, lowest first</span>
        <span aria-hidden className={`flex h-7 w-12 flex-none items-center rounded-full p-0.5 ${on ? "justify-end bg-[#0f5f52]" : "justify-start bg-[#a9b0aa]"}`}>
          <span className="size-6 rounded-full bg-white" />
        </span>
      </SubmitButton>
    </form>
  );
}
