import { removeItem } from "@/app/open/actions";
import { SubmitButton } from "./SubmitButton";

/** Sits inside an item's "did it" form, which carries its id. */
export function RemoveItem() {
  return (
    <SubmitButton formAction={removeItem} busy="Removing…" className="chip col-span-2"
      confirm="Remove this item? Use this for mistakes. It is erased, not counted as done, and this cannot be undone.">
      Remove (added by mistake)
    </SubmitButton>
  );
}
