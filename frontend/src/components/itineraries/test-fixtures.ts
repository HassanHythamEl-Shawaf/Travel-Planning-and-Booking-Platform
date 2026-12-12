import type { Day, Itinerary, Totals } from "@/lib/itineraries/types";

const none = (): Totals => ({ amounts: [] });

export function day(n: number, cityId: string, cityName: string, extra: Partial<Day> = {}): Day {
  return {
    id: `d${n}`.padEnd(24, "0"),
    dayNumber: n,
    date: `2026-12-${String(19 + n).padStart(2, "0")}`,
    cityId,
    cityName,
    notes: "",
    activities: [],
    budgetEntries: [],
    ...extra,
  };
}

/** A small itinerary as GET /api/itineraries/:id returns it (test data). */
export function itinerary(overrides: Partial<Itinerary> = {}): Itinerary {
  const days = overrides.days ?? [day(1, "cairo", "Cairo"), day(2, "cairo", "Cairo"), day(3, "luxor", "Luxor")];
  return {
    id: "6650f1c2a1b2c3d4e5f60718",
    title: "Ten days in Egypt",
    countries: [{ code: "EG", name: "Egypt" }],
    startDate: "2026-12-20",
    endDate: days.length ? days[days.length - 1].date : null,
    dayCount: days.length,
    isPublic: false,
    isHidden: false,
    isOwner: true,
    author: { id: "u1", name: "Mona" },
    clonedFrom: null,
    days,
    cityGroups: [
      { cityId: "cairo", cityName: "Cairo", firstDayNumber: 1, lastDayNumber: 2, dayCount: 2, startDate: "2026-12-20", endDate: "2026-12-21", subtotal: { amounts: [{ currency: "EGP", amount: 400 }], converted: 10 } },
      { cityId: "luxor", cityName: "Luxor", firstDayNumber: 3, lastDayNumber: 3, dayCount: 1, startDate: "2026-12-22", endDate: "2026-12-22", subtotal: none() },
    ].filter((g) => g.firstDayNumber <= days.length),
    transportEntries: [],
    budget: {
      byCategory: {
        food: { amounts: [{ currency: "EGP", amount: 400 }], converted: 10 },
        accommodation: none(),
        in_city_transport: none(),
        activities: none(),
        intercity_transport: none(),
      },
      byDay: days.map((d) => ({ dayId: d.id, dayNumber: d.dayNumber, date: d.date, total: none() })),
      total: { amounts: [{ currency: "EGP", amount: 400 }], converted: 10 },
      conversion: { currency: "USD", rateDate: "2026-12-04", usingCachedRates: false },
    },
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-02T10:00:00.000Z",
    ...overrides,
  };
}
