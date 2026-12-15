const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const TIMEOUT_MS = 10000;
const DIAS_PRONOSTICO = 5;
const MAX_CIUDADES = 5;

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
 * Busca una ciudad con la API de geocodificación de Open-Meteo.
 * @param {string} city - Nombre de la ciudad.
 * @returns {Promise<{nombre: string, pais: string, latitude: number, longitude: number}>}
 * @throws {Error} Si el nombre no es válido o la ciudad no existe.
 */
async function buscarCiudad(city) {
  if (typeof city !== "string" || city.trim() === "") {
    throw new Error("Debe indicar un nombre de ciudad válido.");
  }

  const nombre = city.trim();
  const parametros = new URLSearchParams({ name: nombre, count: "1", language: "es" });
  const geo = await fetchJson(`${GEOCODING_URL}?${parametros}`);
  const lugar = geo.results?.[0];

  if (!lugar) {
    throw new Error(`No se encontró la ciudad "${nombre}".`);
  }

  return {
    nombre: lugar.name ?? nombre,
    pais: lugar.country ?? "",
    latitude: lugar.latitude,
    longitude: lugar.longitude,
  };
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
  const lugar = await buscarCiudad(city);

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

/**
 * Obtiene el clima actual con detalles y el pronóstico de varios días de una ciudad.
 *
 * @param {string} city - Nombre de la ciudad a consultar.
 * @returns {Promise<{ciudad: string, pais: string, actual: {temperatura: number,
 *   humedad: number|null, viento: number|null, precipitacion: number|null, codigo: number|null},
 *   pronostico: Array<{fecha: string, maxima: number, minima: number,
 *   precipitacion: number|null, codigo: number|null}>}>}
 *   Datos en °C, % (humedad), km/h (viento) y mm (precipitación).
 * @throws {Error} Si la ciudad no es válida o no existe, si falla la conexión
 *   o si la respuesta no incluye la temperatura actual.
 */
async function getWeatherDetails(city) {
  const lugar = await buscarCiudad(city);

  const parametros = new URLSearchParams({
    latitude: lugar.latitude,
    longitude: lugar.longitude,
    current: "temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation,weather_code",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum",
    forecast_days: String(DIAS_PRONOSTICO),
    timezone: "auto",
    temperature_unit: "celsius",
    wind_speed_unit: "kmh",
  });
  const datos = await fetchJson(`${FORECAST_URL}?${parametros}`);
  const actual = datos.current;

  if (typeof actual?.temperature_2m !== "number") {
    throw new Error("Open-Meteo no devolvió la temperatura actual.");
  }

  const diario = datos.daily ?? {};
  const fechas = diario.time ?? [];
  const pronostico = fechas.map((fecha, i) => ({
    fecha,
    maxima: diario.temperature_2m_max?.[i] ?? null,
    minima: diario.temperature_2m_min?.[i] ?? null,
    precipitacion: diario.precipitation_sum?.[i] ?? null,
    codigo: diario.weather_code?.[i] ?? null,
  }));

  return {
    ciudad: lugar.nombre,
    pais: lugar.pais,
    actual: {
      temperatura: actual.temperature_2m,
      humedad: actual.relative_humidity_2m ?? null,
      viento: actual.wind_speed_10m ?? null,
      precipitacion: actual.precipitation ?? null,
      codigo: actual.weather_code ?? null,
    },
    pronostico,
  };
}

/**
 * Consulta varias ciudades a la vez. Una ciudad con error no afecta a las demás.
 *
 * @param {string[]} ciudades - Lista de nombres de ciudades (se quitan vacías y repetidas).
 * @returns {Promise<Array<{consulta: string, datos?: object, error?: string}>>}
 *   Un resultado por ciudad, en el mismo orden, con `datos` o con `error`.
 * @throws {Error} Si no hay ninguna ciudad o hay más de MAX_CIUDADES.
 */
async function getWeatherMultiple(ciudades) {
  const vistas = new Set();
  const lista = (Array.isArray(ciudades) ? ciudades : [])
    .map((c) => (typeof c === "string" ? c.trim() : ""))
    .filter((c) => {
      const clave = c.toLowerCase();
      if (c === "" || vistas.has(clave)) return false;
      vistas.add(clave);
      return true;
    });

  if (lista.length === 0) {
    throw new Error("Debe indicar al menos una ciudad.");
  }
  if (lista.length > MAX_CIUDADES) {
    throw new Error(`Puede consultar hasta ${MAX_CIUDADES} ciudades a la vez.`);
  }

  const resultados = await Promise.allSettled(lista.map((c) => getWeatherDetails(c)));
  return resultados.map((r, i) =>
    r.status === "fulfilled"
      ? { consulta: lista[i], datos: r.value }
      : { consulta: lista[i], error: r.reason.message }
  );
}

/**
 * Traduce un código de clima WMO de Open-Meteo a un emoji y un texto en español.
 * @param {number|null} codigo - Código WMO (weather_code).
 * @returns {{icono: string, texto: string}}
 */
function descripcionClima(codigo) {
  if (codigo === 0) return { icono: "☀️", texto: "Despejado" };
  if (codigo === 1) return { icono: "🌤️", texto: "Mayormente despejado" };
  if (codigo === 2) return { icono: "⛅", texto: "Parcialmente nublado" };
  if (codigo === 3) return { icono: "☁️", texto: "Nublado" };
  if (codigo === 45 || codigo === 48) return { icono: "🌫️", texto: "Niebla" };
  if (codigo >= 51 && codigo <= 57) return { icono: "🌦️", texto: "Llovizna" };
  if (codigo >= 61 && codigo <= 67) return { icono: "🌧️", texto: "Lluvia" };
  if (codigo >= 71 && codigo <= 77) return { icono: "❄️", texto: "Nieve" };
  if (codigo >= 80 && codigo <= 82) return { icono: "🌦️", texto: "Chubascos" };
  if (codigo === 85 || codigo === 86) return { icono: "🌨️", texto: "Chubascos de nieve" };
  if (codigo >= 95 && codigo <= 99) return { icono: "⛈️", texto: "Tormenta" };
  return { icono: "🌡️", texto: "Sin datos" };
}

export { getWeather, getWeatherDetails, getWeatherMultiple, descripcionClima, MAX_CIUDADES };
