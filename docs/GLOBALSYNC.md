# GloBalSync — plan de implementación

Rama `globalsync` del repo REMEDY. Objetivo: pasar de "traslados entre 28 sedes" a una **red de sedes en
aeropuertos** que mueve productos vitales según su reloj, en cuatro niveles (local, nacional, regional,
global), y mostrarlo con escenarios concretos.

## 1. Decisiones de diseño

| Tema | Decisión |
|---|---|
| Sedes | Aeropuertos reales con vuelos regulares (OurAirports, dominio público): `large_airport` = hub, `medium_airport` = sede. Solo nombre, código IATA, país, continente y coordenadas. |
| Vuelos | **Sintéticos.** No hay horarios reales: frecuencia y tiempos se derivan del tipo de aeropuerto y la distancia. La pantalla lo dice. |
| Niveles | Por tramo, no por aeropuerto: **L0** misma ciudad (tierra), **L1** mismo país, **L2** mismo continente, **L3** entre continentes. |
| Rutas | sede → hub del país → (hub ↔ hub) → hub del destino → sede. Conexión mínima y manipuleo en cada escala. |
| Prioridad | Por **reloj**: el pedido con menos margen se resuelve primero (EDF). Entre orígenes posibles gana el que llega a tiempo y tiene el lote **más cerca de vencer**. |
| Reserva | Una sede nunca entrega por debajo de su reserva local. |
| Decisión humana | Cada envío *IMPORTANTE* espera aprobación de un operador (simulada, con demora fija). La red propone; no despacha sola. |
| Comparación | Mismo escenario **sin red** (solo stock propio o depósito nacional por logística estándar) contra **con red**. |
| Datos | Todo stock, demanda y plazo es sintético y reproducible (semilla fija). Datos físicos reales solo donde son de manual (vida media del flúor-18). |
| Estilo | El mismo lenguaje editorial de REMEDY: tipografía, filetes, sin chips teñidos ni barras de color. |

## 2. Módulos

- `airports.json` — sedes reales filtradas (generado por `scripts/airports.mjs` desde el CSV de OurAirports).
- `network.js` — motor puro, sin DOM: red, rutas, niveles, escenarios y simulación. Determinista.
- `gs-globe.js` — globo en canvas para miles de puntos, zoom por región y arcos animados.
- `globalsync.html` + `globalsync.js` + `globalsync.css` — la página.
- `test.js` — pruebas del motor (se suman a las existentes).
- `export.js` / `server.js` — incluyen los archivos nuevos.

## 3. Escenarios

1. Antiofídico en el norte argentino (L0–L1).
2. Plaquetas un fin de semana largo (L1).
3. Radiofármaco de vida corta: flúor-18 para PET (L1, con decaimiento real).
4. Brote de sarampión en Sudamérica (L2).
5. Inundación: kits potabilizadores con aeropuertos cerrados (L1–L2).
6. Medicamento huérfano: pocas unidades en el mundo (L3).
7. Repuesto crítico de un tomógrafo (L1–L3).
8. Células madre de donante no emparentado (L3, ventana estricta).
9. Leche humana de banco para neonatología (L0–L1).
10. Insulina tras un corte de luz prolongado (L0–L1).

## 4. Métricas

Pedidos cubiertos a tiempo, tiempo medio de respuesta, unidades rescatadas antes de vencer, tramos por
nivel, vuelos usados, km. Siempre "con red" contra "sin red".

## 5. Verificación

- `npm test`: determinismo, conservación de stock, reserva respetada, aeropuertos cerrados nunca usados,
  entregas a tiempo coherentes con la ruta, decaimiento del flúor-18, la red nunca empeora el resultado.
- Navegador: sin errores de consola, capturas en escritorio y móvil, Lighthouse.
- felidev: build con CSP real; nada se publica en producción sin aprobación.
