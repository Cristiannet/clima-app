import requests

GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"


def obtener_coordenadas(ciudad):
    respuesta = requests.get(
        GEOCODING_URL,
        params={"name": ciudad, "count": 1, "language": "es"},
        timeout=10,
    )
    respuesta.raise_for_status()
    resultados = respuesta.json().get("results")
    if not resultados:
        return None
    lugar = resultados[0]
    return lugar["name"], lugar.get("country", ""), lugar["latitude"], lugar["longitude"]


def obtener_temperatura(latitud, longitud):
    respuesta = requests.get(
        FORECAST_URL,
        params={"latitude": latitud, "longitude": longitud, "current": "temperature_2m"},
        timeout=10,
    )
    respuesta.raise_for_status()
    datos = respuesta.json()
    return datos["current"]["temperature_2m"], datos["current_units"]["temperature_2m"]


def main():
    ciudad = input("Ciudad: ").strip()
    if not ciudad:
        print("Debe escribir un nombre de ciudad.")
        return

    try:
        coordenadas = obtener_coordenadas(ciudad)
        if coordenadas is None:
            print(f"No se encontró la ciudad '{ciudad}'.")
            return

        nombre, pais, latitud, longitud = coordenadas
        temperatura, unidad = obtener_temperatura(latitud, longitud)
        print(f"Temperatura actual en {nombre} ({pais}): {temperatura} {unidad}")
    except requests.RequestException as error:
        print(f"Error al conectar con la API: {error}")


if __name__ == "__main__":
    main()
