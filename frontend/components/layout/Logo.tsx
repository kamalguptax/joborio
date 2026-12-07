import Link from "next/link";

export default function Logo({
  compact = true,
  tone = "dark",
  className = "",
}: {
  compact?: boolean;
  /** "dark" = logo for white/light backgrounds (navy wordmark), "light" = logo for dark backgrounds (white wordmark). */
  tone?: "light" | "dark";
  className?: string;
}) {
  const src = tone === "dark" ? "/images/upclift-logo.svg" : "/images/upclift-logo-on-dark.svg";
  return (
    <Link
      href="/"
      aria-label="Upclift"
      className={`block shrink-0 transition-all duration-300 ${
        compact ? "w-[90px] sm:w-[102px]" : "w-[102px] sm:w-[100px]"
      } ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt="Upclift"
        width={1628}
        height={541}
        className="h-auto w-full object-contain"
      />
    </Link>
  );
}
