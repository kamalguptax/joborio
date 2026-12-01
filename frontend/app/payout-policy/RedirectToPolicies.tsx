"use client";

import { useEffect } from "react";

/** Old address of the payout policy. Sends visitors to its section on the Policies page. */
export default function RedirectToPolicies() {
  useEffect(() => {
    window.location.replace("/policies#payout-policy");
  }, []);
  return (
    <p className="px-4 py-40 text-center text-sm text-slate-500">
      <a href="/policies#payout-policy" className="font-semibold text-violet-600 hover:underline">
        Earnings, Conversion Validation and Payout Policy
      </a>
    </p>
  );
}
