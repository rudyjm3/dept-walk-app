import { cache } from "react";
import { dayStart, thisMonday } from "@/lib/done-weeks";
import { mine } from "./session";
import { myAisles, type Data } from "./view";

/** Everything behind the home screen and the lists, read once per page. */
export const loadMine = cache(async () => {
  const data = await mine<Data>("associate_data", { p_since: dayStart(thisMonday()) });
  return { me: data.me, aisles: myAisles(data) };
});
