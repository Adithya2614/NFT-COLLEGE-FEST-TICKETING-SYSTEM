import Link from "next/link";
import { Card } from "@/components/ui";

export default function Home() {
  return (
    <main className="page-shell">
      <section className="hero">
        <div>
          <p className="eyebrow">The campus is yours</p>
          <h1>Make room for <span className="gradient-text">one more night.</span></h1>
          <p className="hero-copy">Discover campus festivals, claim your ticket, and get through the gate with a check-in that belongs to you.</p>
          <div className="hero-actions">
            <Link className="ui-button button-primary button-md" href="#events">Explore events</Link>
            <Link className="ui-button button-outline button-md" href="#how">How it works</Link>
          </div>
        </div>
        <div className="ticket-art" aria-label="Afterglow festival ticket illustration">
          <div className="ticket-art-inner">
            <div className="flex justify-between text-xs font-bold uppercase tracking-widest"><span>Campus nights</span><span>26 / 27</span></div>
            <div><p className="text-sm font-bold uppercase tracking-widest text-white/70">Your access pass</p><h2 className="mt-2 text-5xl font-black leading-none">FEST<br />PASS</h2><p className="mt-4 text-sm text-white/80">One night. A hundred stories.</p></div>
            <div className="flex items-end justify-between border-t border-white/30 pt-4 text-xs"><span>ETHEREUM · VERIFIED ENTRY</span><span className="text-3xl">✳</span></div>
          </div>
        </div>
      </section>
      <section id="events" className="pb-20">
        <div className="section-heading"><div><p className="eyebrow">Find your next story</p><h2>Upcoming events</h2></div></div>
        <Card><p className="p-8 text-center text-sm text-[var(--muted)]">Event discovery is coming in Phase 6. Deploy the local demo contracts to prepare your wallet.</p></Card>
      </section>
      <section id="how" className="pb-24">
        <div className="section-heading"><div><p className="eyebrow">A simpler way in</p><h2>Your night, on chain</h2></div></div>
        <div className="grid gap-4 md:grid-cols-3">
          {["Choose a festival", "Keep your ticket", "Scan in once"].map((step, index) => <Card key={step} className="p-6"><span className="text-sm font-black text-[var(--accent)]">0{index + 1}</span><h3 className="mt-5 text-xl font-bold">{step}</h3><p className="mt-2 text-sm leading-6 text-[var(--muted)]">Your ticket is held by your wallet and checked against the event contract.</p></Card>)}
        </div>
      </section>
    </main>
  );
}
