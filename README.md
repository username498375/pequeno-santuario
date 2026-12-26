# Pequeño Santuario

Juego de mascotas virtuales en 2.5D. Cuida a tus animales, colecciona especies, gana puntos y construye tu propio jardín.

**[Jugar a Pequeño Santuario](https://username498375.github.io/pequeno-santuario/)**

## Cómo jugar

- Espera a que nazca tu primera mascota.
- Toca una mascota para ver sus necesidades. Cuídala para ganar puntos.
- Arrastra mascotas y decoraciones por el jardín.
- Compra huevos, comida y decoración; amplía el terreno cuando necesites más espacio.
- Descubre animales reales y fantásticos, y observa cómo crecen.
- Reproduce animales adultos de la misma especie y juega al minijuego de luciérnagas.

El progreso se guarda localmente en el navegador. El tiempo de juego avanza solo mientras la página está visible. El sonido ambiental puede activarse y silenciarse desde el juego.

## Desarrollo

Versión 0.2. Aplicación estática, sin dependencias de ejecución, servicios externos ni cuentas.

```bash
node --test tests/game.test.cjs
python3 -m http.server 8080
```

Abre `http://localhost:8080` para probarla localmente. Los archivos gráficos y el sonido están en `assets/`. Los parámetros de economía, crecimiento y avisos están centralizados en `game-core.js`.

La exportación autocontenida se genera con `node build.mjs`.
