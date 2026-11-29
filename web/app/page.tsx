export default function Home() {
  return (
    <main className="min-h-screen px-6 py-10 sm:px-10">
      <nav className="mx-auto flex max-w-6xl items-center justify-between">
        <a className="text-xl font-black tracking-tight" href="/">AFTERGLOW<span className="text-fuchsia-400">.</span></a>
        <button className="rounded-full border border-white/15 px-5 py-2 text-sm font-semibold">Connect wallet</button>
      </nav>
      <section className="mx-auto grid min-h-[75vh] max-w-6xl items-center gap-10 py-16 md:grid-cols-[1.1fr_.9fr]">
        <div>
          <p className="mb-5 text-sm font-bold uppercase tracking-[.25em] text-lime-300">The campus is yours</p>
          <h1 className="max-w-3xl text-6xl font-black leading-[.98] tracking-tight sm:text-8xl">Make room for <span className="text-fuchsia-400">one more night.</span></h1>
          <p className="mt-7 max-w-xl text-lg leading-8 text-white/60">Discover campus festivals, claim your ticket, and get through the gate with a check-in that belongs to you.</p>
          <div className="mt-9 flex gap-3"><a className="rounded-full bg-lime-300 px-6 py-3 font-bold text-black" href="#events">Explore events</a><a className="rounded-full border border-white/15 px-6 py-3 font-bold" href="#how">How it works</a></div>
        </div>
        <div className="relative mx-auto aspect-[.82] w-full max-w-sm rotate-2 rounded-[2rem] bg-gradient-to-br from-fuchsia-500 via-violet-600 to-orange-400 p-5 shadow-2xl shadow-fuchsia-900/30">
          <div className="flex h-full flex-col justify-between rounded-[1.5rem] border border-white/30 bg-black/15 p-6 backdrop-blur-sm">
            <div className="flex justify-between text-xs font-bold uppercase tracking-widest"><span>Campus nights</span><span>26 / 27</span></div>
            <div><p className="text-sm font-bold uppercase tracking-widest text-white/70">Your access pass</p><h2 className="mt-2 text-5xl font-black leading-none">FEST<br/>PASS</h2><p className="mt-4 text-sm text-white/80">One night. A hundred stories.</p></div>
            <div className="flex items-end justify-between border-t border-white/30 pt-4 text-xs"><span>ETHEREUM · VERIFIED ENTRY</span><span className="text-3xl">✳</span></div>
          </div>
        </div>
      </section>
      <section id="events" className="mx-auto max-w-6xl border-t border-white/10 py-10"><p className="text-sm text-white/45">EVENTS WILL APPEAR HERE AFTER THE LOCAL DEMO CONTRACTS ARE DEPLOYED.</p></section>
    </main>
  );
}

