"use client";

import { useEffect, useRef, useState } from "react";
import { importMapsLibrary } from "@/lib/maps/googleMaps";

type Props = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onPlaceSelect?: (place: { label: string; countryCode?: string }) => void;
  className?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
};

/* Minimal types for Places API (New) — google.maps.places.AutocompleteSuggestion */
type FormattableText = { text?: string; toString(): string };
type AddressComponentNew = { longText?: string | null; shortText?: string | null; types?: string[] };
type PlaceNew = {
  formattedAddress?: string | null;
  displayName?: string | null;
  addressComponents?: AddressComponentNew[] | null;
  fetchFields: (opts: { fields: string[] }) => Promise<unknown>;
};
type PlacePrediction = {
  placeId: string;
  text: FormattableText;
  mainText?: FormattableText | null;
  secondaryText?: FormattableText | null;
  toPlace: () => PlaceNew;
};
type Suggestion = { placePrediction?: PlacePrediction | null };
type PlacesLib = {
  AutocompleteSuggestion: {
    fetchAutocompleteSuggestions: (req: Record<string, unknown>) => Promise<{ suggestions: Suggestion[] }>;
  };
  AutocompleteSessionToken: new () => unknown;
};

type Item = { placeId: string; main: string; secondary: string; full: string; prediction: PlacePrediction };

function textOf(t?: FormattableText | null): string {
  if (!t) return "";
  return (t.text ?? t.toString() ?? "").trim();
}

export default function GooglePlacesLocationInput({
  id,
  value,
  onChange,
  onPlaceSelect,
  className,
  placeholder = "Start typing a city…",
  disabled,
  required = false,
}: Props) {
  const placesRef = useRef<PlacesLib | null>(null);
  const tokenRef = useRef<unknown>(null);
  const requestSeq = useRef(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const useCityFilter = useRef(true);

  const [mapsReady, setMapsReady] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    let cancelled = false;

    const onAuthFailure = () => {
      if (cancelled) return;
      setMapsReady(false);
      setHint(
        "Google Maps key was rejected. Check billing, enabled APIs and allowed websites for this key. You can type your city manually.",
      );
    };
    window.gm_authFailure = onAuthFailure;

    importMapsLibrary<PlacesLib>("places")
      .then((lib) => {
        if (cancelled) return;
        if (!lib?.AutocompleteSuggestion) {
          setHint("Enable “Places API (New)” on your Google Cloud key. You can type your city manually.");
          return;
        }
        placesRef.current = lib;
        tokenRef.current = new lib.AutocompleteSessionToken();
        setMapsReady(true);
        setHint("Type a city — pick a suggestion from the list");
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setMapsReady(false);
        const message = err instanceof Error ? err.message : "";
        setHint(
          message.includes("API key")
            ? message
            : "Google location search unavailable — type your city manually.",
        );
      });

    return () => {
      cancelled = true;
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (window.gm_authFailure === onAuthFailure) delete window.gm_authFailure;
    };
  }, []);

  async function fetchSuggestions(input: string) {
    const lib = placesRef.current;
    if (!lib) return;
    const seq = ++requestSeq.current;

    const run = (withCities: boolean) =>
      lib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input,
        sessionToken: tokenRef.current,
        ...(withCities ? { includedPrimaryTypes: ["(cities)"] } : {}),
      });

    let suggestions: Suggestion[] = [];
    try {
      suggestions = (await run(useCityFilter.current)).suggestions;
    } catch (err) {
      if (useCityFilter.current) {
        // Some keys/regions reject the type filter — retry once without it.
        useCityFilter.current = false;
        try {
          suggestions = (await run(false)).suggestions;
        } catch (err2) {
          console.warn("Places autocomplete failed", err2);
          setHint("Places API (New) is not enabled for this key. You can type your city manually.");
          return;
        }
      } else {
        console.warn("Places autocomplete failed", err);
        return;
      }
    }

    if (seq !== requestSeq.current) return; // a newer keystroke won

    const next: Item[] = suggestions
      .map((s) => s.placePrediction)
      .filter((p): p is PlacePrediction => Boolean(p))
      .slice(0, 6)
      .map((p) => ({
        placeId: p.placeId,
        main: textOf(p.mainText) || textOf(p.text),
        secondary: textOf(p.secondaryText),
        full: textOf(p.text),
        prediction: p,
      }));

    setItems(next);
    setActive(-1);
    setOpen(next.length > 0);
  }

  function handleInput(next: string) {
    onChange(next);
    if (!mapsReady) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (next.trim().length < 2) {
      requestSeq.current++;
      setItems([]);
      setOpen(false);
      return;
    }
    debounceRef.current = setTimeout(() => void fetchSuggestions(next.trim()), 250);
  }

  async function choose(item: Item) {
    setOpen(false);
    setItems([]);
    let label = item.full;
    let countryCode: string | undefined;

    try {
      const place = item.prediction.toPlace();
      await place.fetchFields({ fields: ["formattedAddress", "addressComponents", "displayName"] });
      label = place.formattedAddress?.trim() || place.displayName?.trim() || item.full;
      const country = place.addressComponents?.find((c) => (c.types ?? []).includes("country"));
      const code = country?.shortText?.trim().toUpperCase();
      if (code && code.length === 2) countryCode = code;
    } catch (err) {
      console.warn("Place details failed, using suggestion text", err);
    }

    // A session ends after a details call; start a fresh one for the next search.
    if (placesRef.current) tokenRef.current = new placesRef.current.AutocompleteSessionToken();

    onChange(label);
    onPlaceSelect?.({ label, countryCode });
    setHint("Selected from Google Places");
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open || items.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % items.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i <= 0 ? items.length - 1 : i - 1));
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      void choose(items[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  const listId = id ? `${id}-suggestions` : undefined;

  return (
    <div className="relative z-20">
      <input
        id={id}
        type="text"
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        value={value}
        disabled={disabled}
        onChange={(e) => handleInput(e.target.value)}
        onKeyDown={onKeyDown}
        onFocus={() => items.length > 0 && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        placeholder={placeholder}
        className={className}
        required={required}
      />

      {open && items.length > 0 ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
        >
          {items.map((item, i) => (
            <li
              key={item.placeId}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault(); // keep focus so blur doesn't close first
                void choose(item);
              }}
              onMouseEnter={() => setActive(i)}
              className={`cursor-pointer px-3 py-2 text-sm ${i === active ? "bg-slate-100" : ""}`}
            >
              <span className="font-medium text-slate-900">{item.main}</span>
              {item.secondary ? (
                <span className="ml-1 text-slate-500">{item.secondary}</span>
              ) : null}
            </li>
          ))}
          <li className="px-3 pt-1 text-right text-[10px] text-slate-400">powered by Google</li>
        </ul>
      ) : null}

      {hint ? (
        <p className={`mt-1.5 text-xs ${mapsReady ? "text-slate-500" : "text-amber-700"}`}>{hint}</p>
      ) : null}
    </div>
  );
}