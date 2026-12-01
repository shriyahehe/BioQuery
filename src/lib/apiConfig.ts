/** Shared base URL for the Python FastAPI service. Set VITE_API_URL in deployment environments. */
export const API_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:8000'
).replace(/\\/+$/, '')
