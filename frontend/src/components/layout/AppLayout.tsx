import { Outlet } from "react-router-dom";
import Navbar from "./Navbar";

export default function AppLayout() {
  return (
    <div className="relative min-h-screen bg-night-950 text-slate-100">
      {/* Ambient background mesh + grid */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0">
        <div className="absolute inset-0 bg-hero-mesh" />
        <div className="absolute inset-0 opacity-[0.035] [background-image:linear-gradient(rgba(255,255,255,0.6)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.6)_1px,transparent_1px)] [background-size:44px_44px]" />
        <div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-grass-500/[0.06] to-transparent" />
      </div>

      <div className="relative z-10">
        <Navbar />
        <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
          <Outlet />
        </main>
        <footer className="border-t border-white/[0.06] py-6">
          <div className="mx-auto flex w-full max-w-7xl justify-center px-4 text-xs text-slate-500 sm:px-6">
            © {new Date().getFullYear()} Rains. Dibuat sambil galer.
          </div>
        </footer>
      </div>
    </div>
  );
}
