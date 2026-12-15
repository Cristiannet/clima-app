import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { getWeather } from "./getWeather.js";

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
