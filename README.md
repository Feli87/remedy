# REMEDY

Simulación reproducible de redistribución de medicamentos. Compara dos redes con la misma producción y demanda durante 365 días en 28 sedes ficticias. La página de operaciones permite seguir un lote y explorar diferencias regionales.

## Ejecución

Con Node.js 22 o superior, ejecutar npm start y abrir http://127.0.0.1:4330/operations.html#journey. No requiere instalar paquetes. npm test ejecuta las pruebas. node export.js genera dist/ para servir en una subcarpeta de cualquier sitio estático. Usar una carpeta de salida limpia.

## Alcance y privacidad

La simulación y sus resultados se calculan localmente. El servidor opcional acepta NVIDIA_API_KEY desde el entorno del proceso. Al solicitar una explicación remota, la pregunta y datos del escenario se transmiten a NVIDIA. Usar solo datos ficticios. Mantener el servidor en loopback. La exportación estática deshabilita la inferencia externa.

Los corredores, cupos, tiempos y consumos son sintéticos. La diferencia de faltantes mide unidades, no vidas salvadas ni el efecto de una IA. Este experimento independiente no autoriza traslados ni sustituye la evaluación sanitaria. Sin afiliación institucional.

## Referencias

- [OMS, gestión de residuos farmacéuticos](https://www.who.int/publications/i/item/9789240106710)
- [OMS, donaciones de medicamentos](https://www.who.int/publications/i/item/9789241501989)
- Cartografía de Natural Earth en formato TopoJSON. Tipografías Inter y JetBrains Mono con sus licencias OFL adjuntas.
