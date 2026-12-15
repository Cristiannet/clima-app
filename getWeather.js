const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const TIMEOUT_MS = 10000;

/**
 * Realiza una petición GET y devuelve el JSON de la respuesta.
 * @param {string} url - URL completa de la petición.
 * @returns {Promise<any>} Datos JSON devueltos por el servidor.
 * @throws {Error} Si hay un problema de conexión, un error HTTP o el JSON no es válido.
 */
async function fetchJson(url) {
  let respuesta;
  try {
    respuesta = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new Error("No se pudo conectar con Open-Meteo. Revise la conexión a internet.");
  }

  if (!respuesta.ok) {
    throw new Error(`Open-Meteo respondió con un error HTTP ${respuesta.status}.`);
  }

  try {
    return await respuesta.json();
  } catch {
    throw new Error("La respuesta de Open-Meteo no es un JSON válido.");
  }
}

/**
 * Obtiene la temperatura actual en grados Celsius de una ciudad.
 *
 * Primero busca las coordenadas de la ciudad con la API de geocodificación
 * de Open-Meteo y después consulta el clima actual en esas coordenadas.
 *
 * @param {string} city - Nombre de la ciudad a consultar, por ejemplo "Bogotá".
 * @returns {Promise<number>} Temperatura actual en grados Celsius.
 * @throws {Error} Si city no es un texto válido, si la ciudad no existe, si falla la conexión
 *   o si la respuesta no incluye la temperatura.
 */
async function getWeather(city) {
  if (typeof city !== "string" || city.trim() === "") {
    throw new Error("Debe indicar un nombre de ciudad válido.");
  }

  const nombre = city.trim();
  const parametrosGeo = new URLSearchParams({ name: nombre, count: "1", language: "es" });
  const geo = await fetchJson(`${GEOCODING_URL}?${parametrosGeo}`);
  const lugar = geo.results?.[0];

  if (!lugar) {
    throw new Error(`No se encontró la ciudad "${nombre}".`);
  }

  const parametrosClima = new URLSearchParams({
    latitude: lugar.latitude,
    longitude: lugar.longitude,
    current: "temperature_2m",
    temperature_unit: "celsius",
  });
  const datos = await fetchJson(`${FORECAST_URL}?${parametrosClima}`);
  const temperatura = datos.current?.temperature_2m;

  if (typeof temperatura !== "number") {
    throw new Error("Open-Meteo no devolvió la temperatura actual.");
  }

  return temperatura;
}

export { getWeather };
