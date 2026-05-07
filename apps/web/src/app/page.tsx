import Link from "next/link";
import { ArrowRight, Calendar, CreditCard, Users, Zap } from "lucide-react";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 text-white">
      {/* Nav */}
      <nav className="flex items-center justify-between px-8 py-6 max-w-7xl mx-auto">
        <div className="font-bold text-2xl tracking-tight">JSKLR</div>
        <div className="flex items-center gap-6">
          <Link href="/login" className="text-slate-300 hover:text-white transition-colors">
            Sign in
          </Link>
          <Link
            href="/register"
            className="bg-purple-600 hover:bg-purple-500 px-5 py-2 rounded-lg font-medium transition-colors"
          >
            Get Started Free
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <section className="text-center px-4 pt-24 pb-16 max-w-4xl mx-auto">
        <div className="inline-flex items-center gap-2 bg-purple-500/20 border border-purple-500/30 rounded-full px-4 py-1.5 text-sm text-purple-300 mb-8">
          <Zap size={14} />
          Now in public beta
        </div>
        <h1 className="text-5xl sm:text-7xl font-bold tracking-tight mb-6">
          Bookings for your{" "}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-pink-400">
            business
          </span>
        </h1>
        <p className="text-xl text-slate-400 mb-10 max-w-2xl mx-auto">
          Get your own branded booking page in minutes. Accept payments, manage staff, and grow
          your business — all from one dashboard.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link
            href="/register"
            className="inline-flex items-center gap-2 bg-purple-600 hover:bg-purple-500 px-8 py-4 rounded-xl font-semibold text-lg transition-colors"
          >
            Start free trial <ArrowRight size={20} />
          </Link>
          <Link
            href="#features"
            className="inline-flex items-center gap-2 border border-slate-700 hover:border-slate-500 px-8 py-4 rounded-xl font-semibold text-lg transition-colors"
          >
            See how it works
          </Link>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="px-4 py-24 max-w-6xl mx-auto">
        <h2 className="text-3xl font-bold text-center mb-16">Everything you need</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              icon: Calendar,
              title: "Smart Scheduling",
              desc: "Customers see real-time availability. Automatic slot generation based on your staff hours.",
            },
            {
              icon: CreditCard,
              title: "Built-in Payments",
              desc: "Accept deposits or full payment via Stripe. Money goes directly to your bank account.",
            },
            {
              icon: Users,
              title: "Staff Management",
              desc: "Add team members, set their schedules, and assign which services they offer.",
            },
            {
              icon: Zap,
              title: "Your Brand",
              desc: "Custom subdomain, your logo, your colors. Looks like your business, not ours.",
            },
          ].map((f) => (
            <div
              key={f.title}
              className="bg-white/5 border border-white/10 rounded-2xl p-6 hover:bg-white/10 transition-colors"
            >
              <f.icon className="text-purple-400 mb-4" size={28} />
              <h3 className="font-semibold text-lg mb-2">{f.title}</h3>
              <p className="text-slate-400 text-sm leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="text-center px-4 py-24">
        <h2 className="text-4xl font-bold mb-4">Ready to start accepting bookings?</h2>
        <p className="text-slate-400 mb-8">Free plan available. No credit card required.</p>
        <Link
          href="/register"
          className="inline-flex items-center gap-2 bg-purple-600 hover:bg-purple-500 px-8 py-4 rounded-xl font-semibold text-lg transition-colors"
        >
          Create your booking page <ArrowRight size={20} />
        </Link>
      </section>
    </main>
  );
}
