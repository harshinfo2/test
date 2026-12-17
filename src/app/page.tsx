import Link from "next/link";
import { QrCode, UtensilsCrossed, ChefHat, ShieldCheck, Building2 } from "lucide-react";

const DEMO_TABLE_7_TOKEN = "sg_t07_9f8e7d6c5b4a3210fedcba9876543210";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-orange-50 via-stone-50 to-white">
      <div className="max-w-5xl mx-auto px-4 py-12 sm:py-16">
        <div className="flex items-center gap-3 mb-6">
          <div className="h-11 w-11 rounded-2xl bg-orange-600 text-white flex items-center justify-center shadow-sm">
            <QrCode className="h-6 w-6" />
          </div>
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-orange-700">
              Multi-Restaurant QR Ordering
            </span>
            <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-stone-900">
              TableTap QR Platform
            </h1>
          </div>
        </div>

        <p className="text-stone-600 text-base sm:text-lg max-w-2xl mb-8">
          Guests scan a table QR code to order straight from their phone with live
          prep countdowns. Kitchen displays, restaurant admin controls, and
          multi-tenant onboarding run on Supabase &amp; Next.js.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-10">
          <Link
            href={`/t/${DEMO_TABLE_7_TOKEN}`}
            className="group rounded-2xl border border-orange-200 bg-white p-6 shadow-sm hover:border-orange-400 hover:shadow-md transition"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="h-10 w-10 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center">
                <UtensilsCrossed className="h-5 w-5" />
              </div>
              <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-orange-100 text-orange-800">
                No Login Needed
              </span>
            </div>
            <h2 className="text-lg font-semibold text-stone-900 group-hover:text-orange-700">
              Demo Guest Menu — Table 7
            </h2>
            <p className="text-sm text-stone-600 mt-1">
              Open Spice Garden Bistro&apos;s live mobile menu for Table 7 using its
              seeded QR token.
            </p>
          </Link>

          <Link
            href="/kitchen"
            className="group rounded-2xl border border-stone-200 bg-white p-6 shadow-sm hover:border-stone-400 hover:shadow-md transition"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="h-10 w-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <ChefHat className="h-5 w-5" />
              </div>
              <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-stone-100 text-stone-700">
                Staff Login
              </span>
            </div>
            <h2 className="text-lg font-semibold text-stone-900 group-hover:text-emerald-700">
              Kitchen Display (/kitchen)
            </h2>
            <p className="text-sm text-stone-600 mt-1">
              Live order queue for kitchen tablets with elapsed timers, sound alerts,
              and status buttons.
            </p>
          </Link>

          <Link
            href="/admin"
            className="group rounded-2xl border border-stone-200 bg-white p-6 shadow-sm hover:border-stone-400 hover:shadow-md transition"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="h-10 w-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-stone-100 text-stone-700">
                Owner / Manager
              </span>
            </div>
            <h2 className="text-lg font-semibold text-stone-900 group-hover:text-indigo-700">
              Restaurant Admin (/admin)
            </h2>
            <p className="text-sm text-stone-600 mt-1">
              Manage tables &amp; printable QR PDFs, menu items, live timers, staff
              calls, and settings.
            </p>
          </Link>

          <Link
            href="/platform"
            className="group rounded-2xl border border-stone-200 bg-white p-6 shadow-sm hover:border-stone-400 hover:shadow-md transition"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="h-10 w-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
                <Building2 className="h-5 w-5" />
              </div>
              <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-stone-100 text-stone-700">
                Platform Seller
              </span>
            </div>
            <h2 className="text-lg font-semibold text-stone-900 group-hover:text-amber-800">
              Seller Onboarding (/platform)
            </h2>
            <p className="text-sm text-stone-600 mt-1">
              Create new restaurants with owner login, default tables, and CSV menu
              import.
            </p>
          </Link>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <p className="font-medium text-stone-900">Already have a staff account?</p>
            <p className="text-sm text-stone-600">
              Sign in once to access Kitchen, Admin, or Platform tools based on your role.
            </p>
          </div>
          <Link
            href="/login"
            className="px-4 py-2.5 rounded-xl bg-stone-900 text-white text-sm font-medium hover:bg-stone-800 transition shrink-0"
          >
            Staff Sign In
          </Link>
        </div>
      </div>
    </main>
  );
}
