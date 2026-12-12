// Response shapes of the itinerary API (Milestone 1, Person 8). They mirror
// the Swagger schemas ItineraryDetailDto / ItineraryListDto, so a backend
// change shows up here as a type error.

export interface Money {
  currency: string;
  amount: number;
}

/** One amount per currency; `converted` is the ITN-18 display-currency total. */
export interface Totals {
  amounts: Money[];
  converted?: number | null;
}

export type BudgetCategory =
  | "food"
  | "accommodation"
  | "in_city_transport"
  | "activities";
export type BudgetLine = BudgetCategory | "intercity_transport";

export interface PersonRef {
  id: string | null;
  name: string;
}

export interface CountryRef {
  code: string;
  name: string | null;
}

export interface ActivityImage {
  imageId: string;
  url: string;
}

export interface Activity {
  id: string;
  name: string;
  description: string;
  time: string | null;
  cost: number | null;
  currency: string | null;
  convertedCost?: number | null;
  images: ActivityImage[];
}

export interface BudgetEntry {
  id: string;
  category: BudgetCategory;
  amount: number;
  currency: string;
  convertedAmount?: number | null;
  note: string;
}

export interface Day {
  id: string;
  dayNumber: number;
  date: string | null;
  cityId: string;
  cityName: string | null;
  notes: string;
  activities: Activity[];
  budgetEntries: BudgetEntry[];
}

export interface CityGroup {
  cityId: string;
  cityName: string | null;
  firstDayNumber: number;
  lastDayNumber: number;
  dayCount: number;
  startDate: string | null;
  endDate: string | null;
  subtotal: Totals;
}

export type TransportMode = "flight" | "train" | "bus" | "car" | "ferry" | "other";

export interface TransportEntry {
  id: string;
  dayId: string;
  dayNumber: number | null;
  mode: TransportMode;
  fromCityId: string;
  fromCityName: string | null;
  toCityId: string;
  toCityName: string | null;
  amount: number;
  currency: string;
  convertedAmount?: number | null;
  note: string;
}

export interface DayTotal {
  dayId: string;
  dayNumber: number;
  date: string | null;
  total: Totals;
}

export interface BudgetSummary {
  byCategory: Record<BudgetLine, Totals>;
  byDay: DayTotal[];
  total: Totals;
  conversion?: {
    currency: string;
    rateDate: string;
    usingCachedRates: boolean;
  } | null;
  conversionError?: string | null;
}

export interface Itinerary {
  id: string;
  title: string;
  countries: CountryRef[];
  startDate: string | null;
  endDate: string | null;
  dayCount: number;
  isPublic: boolean;
  isHidden: boolean;
  isOwner: boolean;
  author: PersonRef;
  clonedFrom: { itineraryId: string; author: PersonRef } | null;
  days: Day[];
  cityGroups: CityGroup[];
  transportEntries: TransportEntry[];
  budget: BudgetSummary;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ItineraryListItem {
  id: string;
  title: string;
  countries: CountryRef[];
  startDate: string | null;
  dayCount: number;
  isPublic: boolean;
  isHidden: boolean;
  author: PersonRef;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/** Reference data used by the pickers (GET /countries, /cities). */
export interface CountryOption {
  id: string;
  name: string;
  currency: string;
}

export interface CityOption {
  id: string;
  name: string;
  countryCode: string;
}
