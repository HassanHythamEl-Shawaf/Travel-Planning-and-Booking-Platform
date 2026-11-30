import type { Metadata } from "next";
import Link from "next/link";

import { serverApiRequest } from "@/lib/api/server";
import type { Paginated } from "@/lib/admin/types";

export const metadata: Metadata = { title: "Administrator dashboard" };

const CARDS = [
  { label: "Open reports", path: "/admin/reports", href: "/admin/reports", link: "Review reports" },
  { label: "Accounts", path: "/admin/accounts", href: "/admin/accounts", link: "Manage accounts" },
  { label: "Bookings", path: "/admin/bookings", href: "/admin/bookings", link: "View bookings" },
] as const;

/** Dynamic SSR: live totals read from page 1 of each admin list. */
export default async function AdminHome() {
  const totals = await Promise.all(
    CARDS.map((card) => serverApiRequest<Paginated<unknown>>(card.path).then((page) => page.total)),
  );

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow-small">Administration</p>
          <h1>Platform overview</h1>
          <p>Accounts, providers, reports and platform activity.</p>
        </div>
      </div>
      <div className="form-grid">
        {CARDS.map((card, index) => (
          <section className="panel form-stack" key={card.label}>
            <p className="field-label">{card.label}</p>
            <p className="m-0 text-[length:var(--type-title)]">
              {totals[index].toLocaleString("en-GB")}
            </p>
            <Link className="text-link" href={card.href}>
              {card.link}
            </Link>
          </section>
        ))}
      </div>
    </>
  );
}
