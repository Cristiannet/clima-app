import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { getWeather, getWeatherDetails, getWeatherMultiple, descripcionClima } from "./getWeather.js";

const originalFetch = globalThis.fetch;

// Simula las dos llamadas: "geo" (geocodificación) y "clima" (pronóstico)
function simularApi({ geo, clima }) {
  globalThis.fetch = async (url) => {
    const parte = url.startsWith("https://geocoding") ? geo : clima;
    if (parte instanceof Error) throw parte;
    return new Response(JSON.stringify(parte.body ?? {}), { status: parte.status ?? 200 });
  };
}

const bogota = { body: { results: [{ latitude: 4.6, longitude: -74.08 }] } };

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("caso válido: devuelve la temperatura en Celsius", async () => {
  simularApi({ geo: bogota, clima: { body: { current: { temperature_2m: 18.5 } } } });
  assert.equal(await getWeather("Bogotá"), 18.5);
});

test("caso válido: ignora espacios alrededor del nombre", async () => {
  simularApi({ geo: bogota, clima: { body: { current: { temperature_2m: 18.5 } } } });
  assert.equal(await getWeather("  Bogotá  "), 18.5);
});

test("caso inválido: entrada vacía", async () => {
  await assert.rejects(getWeather("   "), /Debe indicar un nombre de ciudad/);
});

test("caso inválido: ciudad inexistente", async () => {
  simularApi({ geo: { body: {} }, clima: {} });
  await assert.rejects(getWeather("xyzciudad123"), /No se encontró la ciudad/);
});

test("caso límite: sin conexión", async () => {
  simularApi({ geo: new TypeError("fetch failed"), clima: {} });
  await assert.rejects(getWeather("Bogotá"), /No se pudo conectar/);
});

test("caso límite: error HTTP del servidor", async () => {
  simularApi({ geo: { status: 500, body: {} }, clima: {} });
  await assert.rejects(getWeather("Bogotá"), /error HTTP 500/);
});

test("caso límite: la respuesta no incluye temperatura", async () => {
  simularApi({ geo: bogota, clima: { body: { current: {} } } });
  await assert.rejects(getWeather("Bogotá"), /no devolvió la temperatura/);
});

// ---- Detalles, pronóstico y varias ciudades ----
const climaCompleto = {
  body: {
    current: {
      temperature_2m: 18.5,
      relative_humidity_2m: 72,
      wind_speed_10m: 12.3,
      precipitation: 0.4,
      weather_code: 61,
    },
    daily: {
      time: ["2026-12-15", "2026-12-16"],
      weather_code: [61, 3],
      temperature_2m_max: [19, 20],
      temperature_2m_min: [9, 10],
      precipitation_sum: [3.2, 0],
    },
  },
};

test("detalles: devuelve clima actual y pronóstico", async () => {
  simularApi({ geo: bogota, clima: climaCompleto });
  const r = await getWeatherDetails("Bogotá");
  assert.equal(r.actual.temperatura, 18.5);
  assert.equal(r.actual.humedad, 72);
  assert.equal(r.actual.viento, 12.3);
  assert.equal(r.actual.precipitacion, 0.4);
  assert.equal(r.pronostico.length, 2);
  assert.deepEqual(r.pronostico[0], {
    fecha: "2026-12-15", maxima: 19, minima: 9, precipitacion: 3.2, codigo: 61,
  });
});

test("detalles: tolera que falten humedad, viento y pronóstico", async () => {
  simularApi({ geo: bogota, clima: { body: { current: { temperature_2m: 10 } } } });
  const r = await getWeatherDetails("Bogotá");
  assert.equal(r.actual.humedad, null);
  assert.deepEqual(r.pronostico, []);
});

test("detalles: falla si no hay temperatura actual", async () => {
  simularApi({ geo: bogota, clima: { body: { current: {} } } });
  await assert.rejects(getWeatherDetails("Bogotá"), /no devolvió la temperatura/);
});

test("varias ciudades: una con error no afecta a las demás", async () => {
  globalThis.fetch = async (url) => {
    const ciudad = new URL(url).searchParams.get("name");
    if (url.startsWith("https://geocoding")) {
      const body = ciudad === "Bogotá" ? bogota.body : {};
      return new Response(JSON.stringify(body), { status: 200 });
    }
    return new Response(JSON.stringify(climaCompleto.body), { status: 200 });
  };
  const r = await getWeatherMultiple(["Bogotá", "xyzciudad123"]);
  assert.equal(r.length, 2);
  assert.equal(r[0].datos.actual.temperatura, 18.5);
  assert.match(r[1].error, /No se encontró la ciudad/);
});

test("varias ciudades: quita vacías y repetidas", async () => {
  simularApi({ geo: bogota, clima: climaCompleto });
  const r = await getWeatherMultiple(["Bogotá", " bogotá ", "", "   "]);
  assert.equal(r.length, 1);
});

test("varias ciudades: lista vacía", async () => {
  await assert.rejects(getWeatherMultiple(["", "  "]), /al menos una ciudad/);
});

test("varias ciudades: más del máximo permitido", async () => {
  await assert.rejects(getWeatherMultiple(["a", "b", "c", "d", "e", "f"]), /hasta 5 ciudades/);
});

test("descripcionClima: traduce códigos WMO", () => {
  assert.equal(descripcionClima(0).texto, "Despejado");
  assert.equal(descripcionClima(61).texto, "Lluvia");
  assert.equal(descripcionClima(95).texto, "Tormenta");
  assert.equal(descripcionClima(null).texto, "Sin datos");
});
