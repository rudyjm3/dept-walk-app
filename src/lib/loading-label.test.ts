import { expect, test } from "vitest";
import { loadingLabel } from "./loading-label";

test("names the page a link goes to, whatever follows the path", () => {
  expect(loadingLabel("/")).toBe("Loading the dashboard");
  expect(loadingLabel("/open")).toBe("Loading open items");
  expect(loadingLabel("/walk")).toBe("Loading aisles");
  expect(loadingLabel("/walk/1?error=x")).toBe("Loading the walk");
  expect(loadingLabel("/walks/1/edit")).toBe("Loading the walk");
  expect(loadingLabel("/bays/1?place=shelf:s1:2#edit")).toBe("Loading the bay");
  expect(loadingLabel("/setup/aisles/1")).toBe("Loading aisle setup");
  expect(loadingLabel("/settings")).toBe("Loading");
});
