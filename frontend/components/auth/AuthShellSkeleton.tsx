import Logo from "@/components/layout/Logo";
import { Skeleton } from "@/components/ui/Skeleton";

type Props = {
  /** Same flag as AuthShell: wider column for registration forms. */
  wide?: boolean;
  /** Number of input rows to draw in the form placeholder. */
  fields?: number;
  /** Show the "Log in as / Sign up as" tab placeholder. */
  roleSwitch?: boolean;
};

/**
 * Loading placeholder for login / signup / register pages.
 * Mirrors AuthShell exactly (brand panel + header + title + role tabs + form)
 * so nothing jumps when the real page replaces it.
 */
export default function AuthShellSkeleton({
  wide = false,
  fields = 3,
  roleSwitch = true,
}: Props) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className="grid min-h-svh bg-white text-slate-900 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]"
    >
      <span className="sr-only">Loading…</span>

      <div className="flex min-w-0 flex-col lg:order-2">
        <header className="flex items-center justify-between gap-4 px-5 py-5 sm:px-10 sm:py-6">
          <Logo tone="dark" compact />
          <Skeleton className="h-4 w-40" />
        </header>

        <main className="flex flex-1 flex-col justify-center px-5 pb-12 pt-4 sm:px-10">
          <div className={`mx-auto w-full ${wide ? "max-w-[520px]" : "max-w-[420px]"}`}>
            <div aria-hidden="true" className="flex flex-col items-center">
              <Skeleton className="h-8 w-3/4 max-w-xs" />
              <Skeleton className="mt-3 h-3.5 w-full max-w-sm" />
              <Skeleton className="mt-2 h-3.5 w-2/3 max-w-[16rem]" />
            </div>

            <div className="mt-7" aria-hidden="true">
              {roleSwitch ? (
                <div className="mb-6">
                  <Skeleton className="mx-auto mb-2 h-3 w-20" />
                  <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="flex min-h-10 items-center justify-center">
                        <Skeleton className="h-4 w-14 bg-white/80" />
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="space-y-5">
                {Array.from({ length: fields }, (_, i) => (
                  <div key={i} className="space-y-2">
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-11 w-full rounded-lg" />
                  </div>
                ))}
                <Skeleton className="h-11 w-full rounded-lg" />
                <Skeleton className="mx-auto h-3.5 w-48" />
              </div>
            </div>
          </div>
        </main>
      </div>

      <aside
        aria-hidden="true"
        className="relative hidden overflow-hidden bg-[linear-gradient(135deg,#0B1D4F_0%,#14296B_45%,#3F2AA8_100%)] lg:order-1 lg:sticky lg:top-0 lg:flex lg:h-svh lg:flex-col lg:items-center lg:justify-center lg:gap-14 lg:px-12"
      >
        <div className="h-56 w-56 rounded-full bg-white/5 ring-1 ring-white/10" />
        <div className="w-full max-w-md space-y-3 text-center">
          <div className="mx-auto h-8 w-4/5 rounded-lg bg-white/10" />
          <div className="mx-auto h-8 w-3/5 rounded-lg bg-white/10" />
          <div className="mx-auto mt-5 h-3.5 w-3/4 rounded bg-white/10" />
          <div className="mx-auto h-3.5 w-2/3 rounded bg-white/10" />
        </div>
      </aside>
    </div>
  );
}
