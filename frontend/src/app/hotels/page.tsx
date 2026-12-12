import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, use } from "react";

import { UrlPagination } from "@/components/admin/url-pagination";
import { HotelSearchPanel } from "@/components/hotels/hotel-search-panel";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { ApiError } from "@/lib/api/errors";
import { serverApiRequest } from "@/lib/api/server";
import { formatMoney } from "@/lib/flight-bookings/money";
import { hotelCityLabel } from "@/lib/hotels/details";
import {
  HOTEL_SEARCH_DEFAULTS,
  hotelDetailsHref,
  hotelSearchApiQuery,
  hotelSearchPage,
  hotelSearchQuery,
  readHotelSearchValues,
  validateHotelSearch,
  type HotelSearchResponse,
  type HotelSearchValues,
} from "@/lib/hotels/search";

export const metadata: Metadata = {
  title: "Hotel search",
  description: "Find available stays by city or country and compare hotels by nightly price and guest rating.",
};

type SearchParams = Record<string, string | string[] | undefined>;

async function searchHotels(query: URLSearchParams) {
  try {
    return { results: await serverApiRequest<HotelSearchResponse>(`/hotels/search?${query}`) };
  } catch (error) {
    if (error instanceof ApiError && error.status === 400) return { message: error.message };
    if ((error instanceof ApiError && error.status >= 500) || error instanceof TypeError) {
      return { unavailable: true };
    }
    throw error;
  }
}

export default async function HotelsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const raw = await searchParams;
  const submitted = readHotelSearchValues(raw);
  const searched = Object.keys(submitted).length > 0;
  const values = { ...HOTEL_SEARCH_DEFAULTS, ...submitted };
  const today = new Date().toISOString().slice(0, 10);
  const errors = searched ? validateHotelSearch(values, today) : {};
  const page = hotelSearchPage(raw.page);
  const searchKey = `${page}:${new URLSearchParams(submitted)}`;
  const response = searched && Object.keys(errors).length === 0
    ? searchHotels(hotelSearchApiQuery(values, page))
    : undefined;

  return (
    <main className="workspace-main form-stack">
      <Link className="text-link" href="/">Wayfarer home</Link>
      <header className="page-heading">
        <div>
          <h1>Search hotels</h1>
          <p>Find available stays and compare nightly prices for your dates.</p>
        </div>
      </header>
      <HotelSearchPanel
        key={searchKey}
        initialValues={values}
        initialErrors={errors}
        today={today}
      />
      {response && (
        <Suspense key={`results:${searchKey}`} fallback={<LoadingState label="Loading hotel search" />}>
          <HotelSearchResults values={values} response={response} />
        </Suspense>
      )}
    </main>
  );
}

function HotelSearchResults({ values, response }: {
  values: HotelSearchValues;
  response: ReturnType<typeof searchHotels>;
}) {
  const { message, results } = use(response);
  if (message) return <p className="form-alert" role="alert">{message}</p>;
  if (!results) {
    return <ErrorState title="Hotel search is unavailable" message="Submit your search again in a moment." />;
  }
  const query = hotelSearchQuery(values);
  if (results.data.length === 0) {
    return results.total > 0 ? (
      <EmptyState
        title="This results page is unavailable"
        message="Go back to the first page to see hotels that match your search."
        action={<Link className="text-link" href={`/hotels?${new URLSearchParams(query)}`}>Go to first page</Link>}
      />
    ) : (
      <EmptyState title="No hotels found" message="Try another destination, different dates, or fewer filters." />
    );
  }

  return (
    <section className="form-stack" aria-labelledby="hotel-results">
      <h2 id="hotel-results" className="card-title">
        {results.total} matching {results.total === 1 ? "hotel" : "hotels"}
      </h2>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {results.data.map((hotel) => (
          <li className="panel flex flex-col gap-3 break-words" key={hotel._id}>
            <div>
              <h3 className="card-title">
                <Link className="text-link" href={hotelDetailsHref(hotel._id, values)} prefetch={false}>
                  {hotel.name}
                </Link>
              </h3>
              <p className="text-sm">{[hotel.address, hotelCityLabel(hotel.city), hotel.country].filter(Boolean).join(", ")}</p>
            </div>
            <p className="text-sm">
              {hotel.averageRating ? `Guest rating ${hotel.averageRating} / 5` : "No guest ratings yet"}
            </p>
            <p className="mt-auto text-sm">From <strong>{formatMoney(hotel.startingPrice, "EGP")}</strong> per night</p>
          </li>
        ))}
      </ul>
      <UrlPagination page={results.page} totalPages={results.totalPages} query={query} />
    </section>
  );
}
