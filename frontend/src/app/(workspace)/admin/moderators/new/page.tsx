import type { Metadata } from "next";

import { CreateModeratorForm } from "@/components/admin/create-moderator-form";
import { serverApiRequest } from "@/lib/api/server";
import type { Paginated, ProviderItem, ProviderType } from "@/lib/admin/types";

export const metadata: Metadata = { title: "Create moderator" };

// shortcut: reads at most 10 pages (100 providers) per type; add a search box if the platform grows past that.
const MAX_PAGES = 10;

async function allProviders(type: ProviderType): Promise<ProviderItem[]> {
  const first = await serverApiRequest<Paginated<ProviderItem>>(`/admin/providers?type=${type}`);
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, Math.min(first.totalPages, MAX_PAGES) - 1) }, (_, i) =>
      serverApiRequest<Paginated<ProviderItem>>(`/admin/providers?type=${type}&page=${i + 2}`),
    ),
  );
  return [first, ...rest].flatMap((page) => page.items);
}

/** Dynamic SSR shell with a client form (ACC-13, FLT-01). */
export default async function CreateModeratorPage() {
  const providers = (await Promise.all([allProviders("airline"), allProviders("hotel")])).flat();

  return (
    <div className="form-stack">
      <div className="page-heading">
        <div>
          <p className="eyebrow-small">Administration</p>
          <h1>Create moderator</h1>
          <p>Link a new moderator to exactly one airline or hotel.</p>
        </div>
      </div>
      <CreateModeratorForm providers={providers} />
    </div>
  );
}
