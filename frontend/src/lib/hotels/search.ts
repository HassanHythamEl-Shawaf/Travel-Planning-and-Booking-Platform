const HOTEL_SEARCH_FIELDS = [
  "destination",
  "checkIn",
  "checkOut",
  "guests",
  "rooms",
  "minPrice",
  "maxPrice",
  "minRating",
  "sortBy",
] as const;

export const HOTEL_SORT_OPTIONS = [
  { value: "rating_desc", label: "Highest guest rating" },
  { value: "price_asc", label: "Lowest price first" },
  { value: "price_desc", label: "Highest price first" },
] as const;

type HotelSearchField = (typeof HOTEL_SEARCH_FIELDS)[number];
export type HotelSearchValues = Partial<Record<HotelSearchField, string>>;
export type HotelSearchErrors = Partial<Record<HotelSearchField, string>>;

export const HOTEL_SEARCH_DEFAULTS = {
  guests: "1",
  rooms: "1",
  sortBy: HOTEL_SORT_OPTIONS[0].value,
};

export interface HotelSearchResult {
  _id: string;
  name: string;
  address: string;
  city: string;
  country: string;
  averageRating?: number;
  startingPrice: number;
  availableRoomsCount: number;
}

export interface HotelSearchResponse {
  data: HotelSearchResult[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export function readHotelSearchValues(raw: Record<string, unknown>): HotelSearchValues {
  const values: HotelSearchValues = {};
  for (const field of HOTEL_SEARCH_FIELDS) {
    const input = raw[field];
    const value: unknown = Array.isArray(input) ? input[0] : input;
    if (typeof value === "string") values[field] = value.trim();
  }
  return values;
}

function isDateOnly(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isPositiveInteger(value: string | undefined): boolean {
  return Boolean(value && /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) > 0);
}

// Match the decimal syntax of an HTML number input before converting it.
const DECIMAL_NUMBER = /^-?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/;

function isNonnegativeDecimal(value: string): boolean {
  return DECIMAL_NUMBER.test(value) && Number.isFinite(Number(value)) && Number(value) >= 0;
}

export function validateHotelSearchCounts(
  guests: string,
  rooms: string,
  limits?: { guests: number; rooms: number; maxDigits: number },
): Pick<HotelSearchErrors, "guests" | "rooms"> {
  const errors: Pick<HotelSearchErrors, "guests" | "rooms"> = {};
  if (!isPositiveInteger(guests) || (limits && (guests.length > limits.maxDigits || Number(guests) > limits.guests))) {
    errors.guests = limits
      ? `Enter 1 to ${limits.guests} guests.`
      : "Enter a whole number of guests (at least 1).";
  }
  if (!isPositiveInteger(rooms) || (limits && (rooms.length > limits.maxDigits || Number(rooms) > limits.rooms))) {
    errors.rooms = limits
      ? `Enter 1 to ${limits.rooms} rooms.`
      : "Enter a whole number of rooms (at least 1).";
  } else if (!errors.guests && Number(rooms) > Number(guests)) {
    errors.rooms = "Rooms cannot exceed guests.";
  }
  return errors;
}

export function hotelSearchPage(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return isPositiveInteger(value) ? Number(value) : 1;
}

export function validateHotelStayDates(
  { checkIn, checkOut }: Pick<HotelSearchValues, "checkIn" | "checkOut">,
  today = new Date().toISOString().slice(0, 10),
): Pick<HotelSearchErrors, "checkIn" | "checkOut"> {
  const errors: Pick<HotelSearchErrors, "checkIn" | "checkOut"> = {};
  if (!isDateOnly(checkIn)) {
    errors.checkIn = "Enter a valid check-in date.";
  } else if (checkIn < today) {
    errors.checkIn = "Check-in cannot be in the past.";
  }
  if (!isDateOnly(checkOut)) {
    errors.checkOut = "Enter a valid check-out date.";
  } else if (isDateOnly(checkIn) && checkOut <= checkIn) {
    errors.checkOut = "Check-out must be after check-in.";
  }
  return errors;
}

export function validateHotelSearch(
  values: HotelSearchValues,
  today = new Date().toISOString().slice(0, 10),
): HotelSearchErrors {
  const errors: HotelSearchErrors = {};
  if (!values.destination?.trim()) errors.destination = "Enter a city or country.";

  const { minPrice, maxPrice, minRating, sortBy } = values;
  Object.assign(errors, validateHotelStayDates(values, today), validateHotelSearchCounts(
    values.guests ?? HOTEL_SEARCH_DEFAULTS.guests,
    values.rooms ?? HOTEL_SEARCH_DEFAULTS.rooms,
  ));

  for (const field of ["minPrice", "maxPrice"] as const) {
    const value = values[field];
    if (value && !isNonnegativeDecimal(value)) {
      errors[field] = "Enter a valid price of 0 or more.";
    }
  }
  if (minPrice && maxPrice && !errors.minPrice && !errors.maxPrice && Number(minPrice) > Number(maxPrice)) {
    errors.maxPrice = "Maximum price must be at least the minimum price.";
  }
  if (minRating && (!isNonnegativeDecimal(minRating) || Number(minRating) > 5)) {
    errors.minRating = "Enter a rating from 0 to 5.";
  }
  if (sortBy && !HOTEL_SORT_OPTIONS.some((option) => option.value === sortBy)) {
    errors.sortBy = "Choose a supported sort order.";
  }
  return errors;
}

export function hotelSearchQuery(values: HotelSearchValues): Record<string, string> {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => Boolean(value)));
}

/** Translate the stay fields to the names accepted by SearchHotelsDto. */
export function hotelSearchApiQuery(values: HotelSearchValues, page: number): URLSearchParams {
  const { checkIn, checkOut, ...filters } = values;
  const query = new URLSearchParams(hotelSearchQuery(filters));
  if (checkIn) query.set("startDate", checkIn);
  if (checkOut) query.set("endDate", checkOut);
  query.set("page", String(page));
  query.set("limit", "10");
  return query;
}

export function hotelDetailsHref(id: string, { checkIn, checkOut, guests, rooms }: HotelSearchValues): string {
  const stay = new URLSearchParams(hotelSearchQuery({ checkIn, checkOut, guests, rooms }));
  return `/hotels/${encodeURIComponent(id)}${stay.size ? `?${stay}` : ""}`;
}
