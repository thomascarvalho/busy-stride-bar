// Where the app finds its backend. The only place the address is written.

/**
 * The backend's address, or `"demo"` to run on a simulated backend: a pairing that links after
 * 10 seconds and a fixed summary, to check every screen on the bar without the backend.
 */
export const BASE_URL: string = "https://stridebar.carvalho-thomas.workers.dev";

/** What the pairing screen tells people to open on their phone: the address without its scheme. */
export const PAIR_ADDRESS = BASE_URL === "demo" ? "stridebar.example.workers.dev" : BASE_URL.replace(/^https?:\/\//, "");
