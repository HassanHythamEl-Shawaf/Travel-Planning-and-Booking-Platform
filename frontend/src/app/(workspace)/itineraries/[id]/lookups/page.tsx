import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { FlightSearchPanel } from "@/components/flights/flight-search-panel";
import type { Airport } from "@/components/flights/airport-select";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { SelectField, TextField } from "@/components/ui/text-field";
import { ApiError } from "@/lib/api/errors";
import { serverApiRequest } from "@/lib/api/server";
import { formatDay, pageFrom } from "@/lib/itineraries/form";
import {
  flightPrefill,
  flightSearchHref,
  groupLabel,
  MAX_GUESTS,
  MAX_ROOMS,
  validateHotelQuery,
} from "@/lib/itineraries/lookups";
import type { ArrivalAirports, HotelLookup, HotelQuery } from "@/lib/itineraries/lookups";
import { formatMoney } from "@/lib/itineraries/money";
import type { Itinerary } from "@/lib/itineraries/types";
import { hotelCityLabel } from "@/lib/hotels/details";

export const metadata: Metadata = { title: "Hotels and flights for your itinerary" };

const OBJECT_ID = /^[a-f0-9]{24}$/i;
/** Hotel and flight prices use the single platform currency (PAY-04). */
const PLATFORM_CURRENCY = "EGP";

type SearchParams = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

async function hotelResults(id: string, query: HotelQuery, page: number) {
  const params = new URLSearchParams({ ...query, page: String(page) });
  try {
    return { result: await serverApiRequest<HotelLookup>(`/itineraries/${id}/hotels?${params}`) };
  } catch (error) {
    // A 400 (for example a check-in date in the past) is shown on the page.
    if (error instanceof ApiError && error.status === 400) return { error: error.message };
    throw error;
  }
}

/**
 * Hotels and flights for an itinerary (ITN-25, ITN-26). Dynamic SSR for the
 * owner. Hotels: a city group's dates (check-out the day after its last
 * day), guests and rooms, through the hotel search (HTL-11) behind
 * GET /itineraries/:id/hotels. Flights: the shared FlightSearchPanel
 * (Person 3), prefilled with an airport of day 1's city and the
 * itinerary's first and last dates.
 */
export default async function ItineraryLookupsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { id } = await params;
  if (!OBJECT_ID.test(id)) notFound();
  const raw = await searchParams;
  const itinerary = await serverApiRequest<Itinerary>(`/itineraries/${id}`);
  if (!itinerary.isOwner) redirect(`/itineraries/${id}`);

  const groups = itinerary.cityGroups;
  const query: HotelQuery = {
    group: one(raw.group) || "1",
    guests: one(raw.guests) || "2",
    rooms: one(raw.rooms) || "1",
  };
  const searched = typeof raw.guests === "string";
  const errors = searched ? validateHotelQuery(query, groups) : {};
  const hotels =
    searched && Object.keys(errors).length === 0
      ? await hotelResults(id, query, pageFrom(raw.page))
      : null;

  const [arrival, airports] = groups.length
    ? await Promise.all([
        serverApiRequest<ArrivalAirports>(`/itineraries/${id}/flights/airports`),
        serverApiRequest<Airport[]>("/airports"),
      ])
    : [null, [] as Airport[]];

  const pageHref = (next: number) =>
    `/itineraries/${id}/lookups?${new URLSearchParams({ ...query, page: String(next) })}#hotels`;

  return (
    <div className="form-stack">
      <Link className="text-link" href={`/itineraries/${id}/edit`}>← Back to the editor</Link>
      <div className="page-heading">
        <div>
          <p className="eyebrow-small">Plan · {itinerary.title}</p>
          <h1>Hotels and flights</h1>
          <p>Find stays for each city on your route and flights to where your trip starts.</p>
        </div>
      </div>

      {groups.length === 0 ? (
        <EmptyState
          title="Add a day first"
          message="Hotels are found for the cities on your days, and flights for the city of day 1."
          action={<Link className="button button-primary button-default" href={`/itineraries/${id}/edit`}>Open the editor</Link>}
        />
      ) : (
        <>
          <section className="panel form-stack" id="hotels" aria-labelledby="hotels-heading">
            <h2 id="hotels-heading" className="card-title">Hotels for a city on your route</h2>
            <form method="get" action={`/itineraries/${id}/lookups#hotels`} className="form-grid">
              <SelectField label="City group" name="group" defaultValue={query.group} error={errors.group}>
                {groups.map((group, index) => (
                  <option key={`${group.cityId}-${group.firstDayNumber}`} value={index + 1}>
                    {groupLabel(group, index)}
                  </option>
                ))}
              </SelectField>
              <TextField label="Guests" name="guests" type="number" min={1} max={MAX_GUESTS} defaultValue={query.guests} error={errors.guests} />
              <TextField label="Rooms" name="rooms" type="number" min={1} max={MAX_ROOMS} defaultValue={query.rooms} error={errors.rooms} hint="Default 1." />
              <div className="flex items-end">
                <Button type="submit">Find hotels</Button>
              </div>
            </form>
            {hotels?.error ? <p className="form-alert" role="alert">{hotels.error}</p> : null}
            {hotels?.result ? (
              <div className="form-stack">
                <p className="field-hint" role="status">
                  {hotels.result.stay.cityName}: check-in {formatDay(hotels.result.stay.checkIn)}, check-out{" "}
                  {formatDay(hotels.result.stay.checkOut)} ({hotels.result.stay.nights} night
                  {hotels.result.stay.nights === 1 ? "" : "s"}), {hotels.result.stay.guests} guest
                  {hotels.result.stay.guests === 1 ? "" : "s"} in {hotels.result.stay.rooms} room
                  {hotels.result.stay.rooms === 1 ? "" : "s"}.
                </p>
                {hotels.result.items.length === 0 ? (
                  <EmptyState title="No hotels found" message="No hotel there has enough free rooms for these dates and guests. Try fewer guests, more rooms or another city group." />
                ) : (
                  <ul className="grid gap-3">
                    {hotels.result.items.map((hotel) => (
                      <li className="rounded border border-[var(--line)] p-4 grid gap-1" key={hotel.id}>
                        <h3 className="font-semibold">{hotel.name}</h3>
                        <p className="text-sm">{hotel.address}, {hotelCityLabel(hotel.city)}, {hotel.country}</p>
                        <p className="text-sm">
                          From <strong>{formatMoney(hotel.startingPrice, PLATFORM_CURRENCY)}</strong> per night ·{" "}
                          {hotel.availableRoomCount} room{hotel.availableRoomCount === 1 ? "" : "s"} free
                          {hotel.averageRating ? ` · rated ${hotel.averageRating.toFixed(1)} / 5` : ""}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
                {hotels.result.totalPages > 1 ? (
                  <nav className="pagination" aria-label="Hotel result pages">
                    {hotels.result.page > 1 ? <Link href={pageHref(hotels.result.page - 1)}>Previous</Link> : null}
                    <span>Page {hotels.result.page} of {hotels.result.totalPages}</span>
                    {hotels.result.page < hotels.result.totalPages ? <Link href={pageHref(hotels.result.page + 1)}>Next</Link> : null}
                  </nav>
                ) : null}
              </div>
            ) : null}
          </section>

          <section className="panel form-stack" aria-labelledby="flights-heading">
            <h2 id="flights-heading" className="card-title">Flights to {arrival?.cityName ?? "day 1's city"}</h2>
            {arrival && arrival.airports.length > 0 ? (
              <>
                <p className="field-hint">
                  Choose where you fly from. The arrival airport and your trip&apos;s first and last dates are filled in;
                  results open in the flight search.
                </p>
                {arrival.airports.length > 1 ? (
                  <p className="text-sm">
                    {arrival.cityName} has {arrival.airports.length} airports. Search to:{" "}
                    {arrival.airports.map((airport, index) => (
                      <span key={airport.code}>
                        {index > 0 ? " · " : ""}
                        <Link className="text-link" href={flightSearchHref(itinerary, airport.code)}>
                          {airport.code} ({airport.name})
                        </Link>
                      </span>
                    ))}
                  </p>
                ) : null}
                <FlightSearchPanel
                  airports={airports}
                  initialValues={flightPrefill(itinerary, arrival.airports[0].code)}
                />
              </>
            ) : (
              <EmptyState title="No airport in this city" message={`There is no airport listed for ${arrival?.cityName ?? "day 1's city"}.`} />
            )}
          </section>
        </>
      )}
    </div>
  );
}
