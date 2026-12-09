/* Minimal types for Maps JS API (full types via @types/google.maps optional). */
// eslint-disable-next-line @typescript-eslint/no-namespace
export namespace GoogleMapsStub {
  export type Map = object;
  export type Marker = object;
  export type LatLngBounds = object;
  export type InfoWindow = object;
}

export type GooglePlaceResult = {
  formatted_address?: string;
  name?: string;
  address_components?: Array<{
    long_name?: string;
    short_name?: string;
    types?: string[];
  }>;
  geometry?: {
    location?: { lat: () => number; lng: () => number };
  };
};

declare global {
  interface Window {
    google?: {
      maps: {
        Map: new (
          el: HTMLElement,
          opts: Record<string, unknown>,
        ) => GoogleMapsStub.Map & {
          fitBounds: (b: GoogleMapsStub.LatLngBounds, padding?: number) => void;
          setCenter: (c: { lat: number; lng: number }) => void;
          setZoom: (z: number) => void;
        };
        Marker: new (opts: Record<string, unknown>) => GoogleMapsStub.Marker & {
          setMap: (m: unknown) => void;
          addListener: (event: string, fn: () => void) => void;
        };
        LatLngBounds: new () => GoogleMapsStub.LatLngBounds & {
          extend: (p: { lat: number; lng: number }) => void;
        };
        InfoWindow: new (opts: { content: string }) => {
          open: (opts: { anchor: unknown; map: unknown }) => void;
        };
        Geocoder: new () => {
          geocode: (
            request: { location: { lat: number; lng: number } },
            callback: (
              results: Array<{
                formatted_address?: string;
                address_components?: Array<{
                  long_name?: string;
                  short_name?: string;
                  types?: string[];
                }>;
              }> | null,
              status: string,
            ) => void,
          ) => void;
        };
        places?: {
          Autocomplete: new (
            input: HTMLInputElement,
            opts?: {
              types?: string[];
              fields?: string[];
              componentRestrictions?: { country?: string | string[] };
            },
          ) => {
            addListener: (event: string, fn: () => void) => void;
            getPlace: () => GooglePlaceResult;
          };
        };
      };
    };
    __upcliftMapsLoading?: Promise<void>;
    __upcliftMapsKey?: string;
    gm_authFailure?: () => void;
  }
}

export function getGoogleMapsApiKey(): string {
  return (process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "").trim();
}

export async function resolveGoogleMapsApiKey(): Promise<string> {
  if (typeof window !== "undefined" && window.__upcliftMapsKey) {
    return window.__upcliftMapsKey;
  }

  const env = getGoogleMapsApiKey();
  if (env) {
    if (typeof window !== "undefined") {
      window.__upcliftMapsKey = env;
    }
    return env;
  }

  const { fetchMapsConfig } = await import("@/lib/api/maps");
  const cfg = await fetchMapsConfig();
  const key = (cfg.browser_api_key || "").trim();
  if (typeof window !== "undefined") {
    window.__upcliftMapsKey = key;
  }
  return key;
}

export function mapsEnabled(): boolean {
  return getGoogleMapsApiKey().length > 0;
}

export async function mapsEnabledAsync(): Promise<boolean> {
  if (getGoogleMapsApiKey()) {
    return true;
  }
  try {
    const { fetchMapsConfig } = await import("@/lib/api/maps");
    const cfg = await fetchMapsConfig();
    return Boolean(cfg.enabled && cfg.browser_api_key);
  } catch {
    return false;
  }
}

const MAPS_LIBRARIES = ["maps", "places", "geocoding", "marker"] as const;

type ImportLibrary = (name: string) => Promise<unknown>;

function importLibraryFn(): ImportLibrary | null {
  const maps = (window.google?.maps ?? null) as unknown as {
    importLibrary?: ImportLibrary;
  } | null;
  return typeof maps?.importLibrary === "function" ? maps.importLibrary : null;
}

/** Load a single Maps library (e.g. "places") after the script is on the page. */
export async function importMapsLibrary<T = unknown>(name: string): Promise<T> {
  await loadGoogleMaps();
  const importLibrary = importLibraryFn();
  if (!importLibrary) {
    throw new Error("Google Maps importLibrary is not available");
  }
  return (await importLibrary(name)) as T;
}

/**
 * Loads Maps JS with loading=async (Google's recommended pattern) and makes sure
 * maps, places (new), geocoding and marker are ready before resolving, so
 * window.google.maps.Map / Marker / Geocoder keep working for older callers.
 */
export async function loadGoogleMaps(opts?: {
  libraries?: Array<"places">;
}): Promise<void> {
  void opts;
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Maps only load in the browser"));
  }

  if (window.__upcliftMapsLoading) {
    return window.__upcliftMapsLoading;
  }

  const key = await resolveGoogleMapsApiKey();
  if (!key) {
    return Promise.reject(
      new Error(
        "Google Maps API key is not set. Add it in Admin → Platform settings or NEXT_PUBLIC_GOOGLE_MAPS_API_KEY.",
      ),
    );
  }

  if (window.__upcliftMapsLoading) {
    return window.__upcliftMapsLoading;
  }

  const loading = new Promise<void>((resolve, reject) => {
    // Script may already be on the page (e.g. hot reload).
    if (importLibraryFn()) {
      resolve();
      return;
    }

    const callbackName = "__upcliftMapsReady";
    (window as unknown as Record<string, unknown>)[callbackName] = () => resolve();

    const params = new URLSearchParams({
      key,
      v: "weekly",
      loading: "async",
      libraries: MAPS_LIBRARIES.join(","),
      callback: callbackName,
    });

    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?${params.toString()}`;
    script.async = true;
    script.defer = true;
    script.onerror = () => reject(new Error("Failed to load Google Maps"));
    document.head.appendChild(script);
  }).then(async () => {
    const importLibrary = importLibraryFn();
    if (importLibrary) {
      await Promise.all(
        MAPS_LIBRARIES.map((lib) => importLibrary(lib).catch(() => null)),
      );
    }
  });

  window.__upcliftMapsLoading = loading.catch((err: unknown) => {
    // Allow a retry on the next call instead of caching the failure forever.
    window.__upcliftMapsLoading = undefined;
    throw err;
  });

  return window.__upcliftMapsLoading;
}

export function countryCodeFromPlace(place: GooglePlaceResult): string | undefined {
  const comp = place.address_components?.find((c) =>
    (c.types ?? []).includes("country"),
  );
  const code = comp?.short_name?.trim().toUpperCase();
  return code && code.length === 2 ? code : undefined;
}

export function labelFromPlace(place: GooglePlaceResult): string {
  return (
    place.formatted_address?.trim() ||
    place.name?.trim() ||
    ""
  );
}

export type MapMarker = {
  id?: string | number;
  lat: number;
  lng: number;
  title?: string;
  subtitle?: string;
  count?: number;
};
