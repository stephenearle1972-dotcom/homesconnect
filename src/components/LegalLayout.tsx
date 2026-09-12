import { Link, useLocation } from 'react-router-dom';
import { SUPPORT_EMAIL } from '../lib/constants';
import Seo from '../lib/seo';

// Shared layout for the content/legal pages (FAQ, Terms, Privacy, Disclaimer,
// Cookies). Matches the native page styling: max-w-3xl wrapper, font-display
// headings, soft body text, teal accents.
//
// These five pages rendered no <Seo /> at all, so every one of them showed the
// homepage's <title>. The edge function now serves each its own title; this
// renders the matching client-side pair, so navigating between two of them
// in-app updates the title instead of leaving the previous route's standing.
// seoTitle/seoDescription must stay in step with STATIC_ROUTES in
// netlify/edge-functions/seo-meta.ts.

export function LegalPage({
  title,
  seoTitle,
  seoDescription,
  intro,
  children,
}: {
  title: string;
  seoTitle: string;
  seoDescription: string;
  intro?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { pathname } = useLocation();
  return (
    <div className="max-w-3xl mx-auto px-4 md:px-8 py-12 md:py-16 text-soft leading-relaxed">
      <Seo title={seoTitle} description={seoDescription} path={pathname} />
      <h1 className="font-display text-3xl md:text-5xl text-white">{title}</h1>
      <p className="mt-4 text-sm text-faint">Last updated: June 2026</p>
      {intro && <p className="mt-4 text-sm">{intro}</p>}
      <div>{children}</div>
      <Link to="/" className="text-teal-bright hover:text-white mt-10 inline-block">&larr; Home</Link>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="font-display text-xl md:text-2xl text-white">{title}</h2>
      <div className="mt-3 text-sm space-y-3">{children}</div>
    </section>
  );
}

// Verbatim operator block. Written so a future swap to a standalone HomesConnect
// company is a find-and-replace of this one component.
export function OperatorBlock() {
  return (
    <div className="mt-6 rounded-2xl border border-border-soft bg-white/5 p-5 text-sm space-y-1">
      <p>HomesConnect is operated by TownConnect (Pty) Ltd (Registration number 2026/106250/07), a company incorporated in South Africa ("HomesConnect", "we", "us", "our").</p>
      <p className="pt-2"><span className="text-faint">Information Officer:</span> Stephen Phillip Earle</p>
      <p><span className="text-faint">Email:</span> <a className="text-teal-bright hover:text-white" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></p>
      <p><span className="text-faint">Telephone:</span> 068 898 6081</p>
    </div>
  );
}
