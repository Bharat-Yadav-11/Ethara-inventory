import axios from "axios";

// Base URL is configurable at build time. Defaults to the local FastAPI
// backend from Phase 1 (CORS already allows http://localhost:5173).
const baseURL = import.meta.env.VITE_API_URL || "http://localhost:8000";

const client = axios.create({
  baseURL,
  headers: { "Content-Type": "application/json" },
  timeout: 15000,
});

/**
 * Normalize an Axios error into a human-readable message.
 *
 * FastAPI returns errors in two shapes:
 *   - HTTPException:      { detail: "some string" }
 *   - Validation (422):   { detail: [ { loc, msg, ... }, ... ] }
 * This collapses both into a single string suitable for a toast.
 */
export function extractErrorMessage(error) {
  const detail = error?.response?.data?.detail;

  if (typeof detail === "string") return detail;

  if (Array.isArray(detail)) {
    return detail
      .map((d) => {
        const field = Array.isArray(d.loc) ? d.loc.slice(1).join(".") : "";
        return field ? `${field}: ${d.msg}` : d.msg;
      })
      .join("; ");
  }

  if (error?.message) return error.message;
  return "An unexpected error occurred.";
}

export default client;
