// @vitest-environment node

import { afterEach, expect, it, vi } from "vitest";

import { navigateToHotelBookingStep } from "./booking-navigation";

afterEach(() => vi.unstubAllGlobals());

it("reloads the document when the current URL already contains the saved selection", () => {
  const href = "/hotels/hotel?roomId=room#available-rooms";
  const reload = vi.fn();
  const assign = vi.fn();
  const replaceState = vi.fn();
  const state = {};
  vi.stubGlobal("window", {
    location: { href: "https://example.test/hotels/hotel?roomId=room", assign, reload },
    history: { state, replaceState },
  });

  navigateToHotelBookingStep(href);

  expect(replaceState).toHaveBeenCalledWith(state, "", href);
  expect(reload).toHaveBeenCalledOnce();
  expect(assign).not.toHaveBeenCalled();
});

it("navigates to the saved selection when the query changes", () => {
  const assign = vi.fn();
  vi.stubGlobal("window", { location: { href: "https://example.test/hotels/hotel", assign } });
  const href = "/hotels/hotel?roomId=room#available-rooms";

  navigateToHotelBookingStep(href);

  expect(assign).toHaveBeenCalledExactlyOnceWith(href);
});
