import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found · Intone" };

export default function NotFound() {
  return (
    <div className="paper-edge"><div className="mx-auto max-w-3xl px-4 py-16">
      <h1 className="text-4xl font-semibold">Page not found</h1>
      <p className="mt-3 text-lg text-muted">There is no page at this address. It may have been mistyped, or the link may be from an older version of the site. Your songbook is not affected: it stays in this browser.</p>
      <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Link href="/studio" className="btn btn-primary !min-h-14 px-8 text-xl">Open the studio</Link>
        <Link href="/" className="text-lg font-semibold underline underline-offset-4 hover:decoration-2">Go to the home page</Link>
      </div>
    </div></div>
  );
}
