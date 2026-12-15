# Clima Actual

Consulta la temperatura actual de una ciudad usando la API pública de [Open-Meteo](https://open-meteo.com/). No requiere API key.

Incluye dos versiones:

- **Versión web** (`index.html` + `getWeather.js`): funciona en el navegador. Puede publicarse con GitHub Pages.
- **Versión de consola** (`clima.py`): se ejecuta desde la terminal con Python.

## Versión web

1. Abra `index.html` en el navegador, o visite la página publicada.
2. Escriba una ciudad y presione **Consultar**.

Para probar la función sin navegador:

```bash
node --test
```

Requiere Node.js 18 o superior.

## Versión de consola

```bash
python -m venv .venv
source .venv/bin/activate   # En Windows: .venv\Scripts\activate
pip install -r requirements.txt
python clima.py
```

Ejemplo:

```
Ciudad: Bogotá
Temperatura actual en Bogotá (Colombia): 18.5 °C
```

El valor es solo un ejemplo; el resultado depende del clima en el momento de la consulta.

## Limitaciones

- Solo muestra la temperatura actual.
- Si el nombre de una ciudad es ambiguo, se toma el primer resultado.
