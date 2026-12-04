import type { Metadata } from "next";
import Link from "next/link";

import { UrlPagination } from "@/components/admin/url-pagination";
import { PublicSearchForm } from "@/components/itineraries/public-search-form";
import { EmptyState } from "@/components/ui/states";
import { serverApiRequest } from "@/lib/api/server";
import { countryNames, pageFrom } from "@/lib/itineraries/form";
import { filtersFrom, searchQuery, validateFilters } from "@/lib/itineraries/search";
import type { CityOption, CountryOption, CountryRef, ItineraryListItem, Paginated } from "@/lib/itineraries/types";

export const metadata: Metadata = {
  title: "Public itineraries",
  description: "Find day-by-day trip plans shared by other travellers, by place and length, and copy one to plan your own.",
};

type SearchParams = Record<string, string | string[] | undefined>;

/** Names for the chosen filters, so the form shows "Egypt", not "EG". */
async function filterNames(country?: string, cityId?: string) {
  const [countryRef, city] = await Promise.all([
    country
      ? serverApiRequest<Paginated<CountryOption>>(`/countries?search=${encodeURIComponent(country)}`)
          .then((page): CountryRef => {
            const match = page.items.find((c) => c.id === country);
            return { code: country, name: match?.name ?? null };
          })
          .catch((): CountryRef => ({ code: country, name: null }))
      : null,
    cityId
      ? serverApiRequest<Paginated<CityOption>>(`/cities?search=${encodeURIComponent(cityId)}`)
          .then((page) => ({ id: cityId, name: page.items.find((c) => c.id === cityId)?.name ?? null }))
          .catch(() => ({ id: cityId, name: null }))
      : null,
  ]);
  return { countryRef, city };
}

/**
 * Public itinerary search (ITN-21). Dynamic SSR: results depend on the
 * query in the URL and are always current; private, hidden and
 * deactivated users' itineraries are never returned by the API.
 */
export default async function PublicItinerariesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const raw = await searchParams;
  const filters = filtersFrom(raw);
  const page = pageFrom(raw.page);
  const errors = validateFilters(filters);
  const valid = Object.keys(errors).length === 0;
  const [result, names] = await Promise.all([
    valid
      ? serverApiRequest<Paginated<ItineraryListItem>>(`/itineraries?${searchQuery(filters, page)}`)
      : null,
    filterNames(filters.country, filters.cityId),
  ]);
  const filtered = Object.keys(filters).length > 0;

  return (
    <main className="workspace-main form-stack">
      <nav className="field-actions" aria-label="Itinerary pages">
        <Link className="text-link" href="/">Wayfarer home</Link>
        <Link className="text-link" href="/itineraries">My itineraries</Link>
      </nav>
      <header className="page-heading">
        <div>
          <p className="eyebrow-small">Explore</p>
          <h1>Public itineraries</h1>
          <p>Trip plans other travellers have shared. Open one to see every day, activity and budget, and clone it to make it your own.</p>
        </div>
      </header>
      <PublicSearchForm
        key={JSON.stringify(filters)}
        initial={filters}
        initialErrors={errors}
        initialCountry={names.countryRef}
        initialCity={names.city}
      />
      {result === null ? null : result.items.length === 0 ? (
        <EmptyState
          title="No itineraries found"
          message={filtered ? "Try another keyword, or fewer filters." : "Nobody has shared an itinerary yet."}
        />
      ) : (
        <section className="form-stack" aria-label="Search results">
          <p className="field-hint" role="status">
            {result.total} itinerar{result.total === 1 ? "y" : "ies"} found
          </p>
          <ul className="grid gap-4">
            {result.items.map((item) => (
              <li className="panel grid gap-1" key={item.id}>
                <h2 className="card-title">
                  <Link className="text-link" href={`/itineraries/public/${item.id}`}>{item.title}</Link>
                </h2>
                <p className="text-sm">
                  {countryNames(item.countries)} · {item.dayCount} day{item.dayCount === 1 ? "" : "s"}
                </p>
                <p className="field-hint">By {item.author.name}</p>
              </li>
            ))}
          </ul>
          <UrlPagination
            page={result.page}
            totalPages={result.totalPages}
            query={Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) as Record<string, string>}
          />
        </section>
      )}
    </main>
  );
}
