const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001").replace(/\/+$/, "");

export function imagenUrl(nombreArchivo) {
  if (typeof nombreArchivo !== "string" || !nombreArchivo.trim()) return "";
  const nombre = nombreArchivo.trim().split(/[\\/]/).pop();
  return `${API_URL}/uploads/${encodeURIComponent(nombre)}`;
}

export async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...(options.body && !(options.body instanceof FormData)
        ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
    cache: "no-store",
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.mensaje || data.error || `Error HTTP ${response.status}`);
  return data;
}
