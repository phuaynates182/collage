# Azure Collage Studio

Creador de collages de fotos profesional, 100% en el navegador. Interfaz **glassmorphism con desenfoque azul**, 19 plantillas para **5 a 20 fotos** y exportación final en **PNG de alta resolución**.

![Vista general](docs/preview.jpg)

## Cómo abrirla

No necesita instalación, servidor ni dependencias:

1. Abre `index.html` en Chrome, Edge, Firefox o Safari.
2. Pulsa **Añadir fotos** o arrastra imágenes al lienzo.
3. Elige plantilla, formato y ajustes.
4. Pulsa **Descargar PNG**.

> Todo el procesamiento ocurre en local. Las fotos nunca se suben a ningún servidor.

## Funciones

- **19 plantillas** con layouts de 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19 y 20 fotos.
- Varias familias de diseño: retículas, mosaicos asimétricos, composición editorial, círculos, órbita radial y formato cine.
- **Carga múltiple** de fotos, arrastrar y soltar, o pegar desde el portapapeles.
- Asignación inteligente: las fotos llenan las celdas vacías; al soltar sobre una celda concreta, empieza por ella.
- **Encuadre por foto**: arrastrar para mover, rueda del ratón o slider para zoom, rotación de 90° y restablecer encuadre.
- **Intercambio de fotos** entre celdas con el modo *Intercambiar*.
- **Formato del lienzo**: 1:1, 4:5, 3:2, 16:9 y 9:16 (los layouts se adaptan).
- **Diseño ajustable**: espaciado, margen exterior y esquinas redondeadas.
- **Fondos**: 5 degradados azules, color personalizado o la primera foto desenfocada.
- **8 filtros**: Original, Cálido, Frío, Cine, B/N, Vintage, Vívido y Suave.
- **Demo integrada**: genera fotos abstractas para probar la app sin subir archivos.
- **Exportación PNG** a 2K, 3K o 4K, renderizada fuera de pantalla a resolución real (no es una captura del canvas de vista previa).
- Diseño responsive con panel lateral convertido en carrusel y controles apilados en móvil.

## Plantillas

| # | Plantilla | Fotos | Composición |
|---|-----------|-------|-------------|
| 1 | Cine | 5 | 1 foto grande + 4 apiladas |
| 2 | Retícula | 6 | 3 × 2 |
| 3 | Mosaico | 7 | Asimétrico |
| 4 | Panorama | 8 | 4 × 2 |
| 5 | Clásico | 9 | 3 × 3 |
| 6 | Luna | 9 | Círculos 3 × 3 |
| 7 | Órbita | 9 | 1 central + 8 radiales |
| 8 | Mosaico | 10 | Asimétrico |
| 9 | Revista | 11 | Asimétrico |
| 10 | Galería | 12 | 4 × 3 |
| 11 | Tríptico | 12 | 3 × 4 |
| 12 | Mosaico | 13 | Asimétrico |
| 13 | Editorial | 14 | Asimétrico |
| 14 | Parrilla | 15 | 5 × 3 |
| 15 | Cuadrícula | 16 | 4 × 4 |
| 16 | Mosaico | 17 | Asimétrico |
| 17 | Vitrina | 18 | 6 × 3 |
| 18 | Mosaico | 19 | Asimétrico |
| 19 | Pared | 20 | 5 × 4 |

Los mosaicos se generan con un algoritmo determinista de división del bloque más grande, por lo que cada plantilla mantiene siempre su diseño.

## Atajos y gestos

| Acción | Cómo |
|--------|------|
| Seleccionar celda | Clic |
| Mover foto dentro de la celda | Arrastrar |
| Zoom de la foto | Rueda del ratón, slider o `+` / `-` |
| Mover con precisión | Flechas del teclado (`Shift` = paso mayor) |
| Rotar 90° | Botón de rotar o `R` |
| Quitar foto | `Supr` / `Retroceso` o botón de papelera |
| Reemplazar foto | Doble clic en la celda |
| Intercambiar dos fotos | Modo *Intercambiar* y arrastrar de una celda a otra |
| Cerrar selección | `Esc` |

## Inspiración

Se tomaron como referencia los flujos de trabajo de editores de collage populares:

- **Canva**: galería de plantillas visuales, composición por bloques y exportación directa.
- **Fotor / BeFunky**: edición de encuadre por foto, filtros rápidos y fondos creativos.
- **PhotoJoiner / Pixlr**: carga múltiple, arrastrar y soltar y control de espaciado entre celdas.
- **Adobe Express**: jerarquía clara de paneles laterales y previsualización central dominante.

A partir de esas ideas se priorizó lo que más se usa al crear un collage: elegir plantilla, colocar fotos rápido, ajustar el encuadre de cada imagen, controlar márgenes/esquinas y descargar en buena calidad. La identidad visual (azul profundo, vidrio esmerilado y halos difuminados) es propia de esta app.

## Estructura

```
collage-studio/
├── index.html          # Estructura y accesibilidad
├── css/
│   └── styles.css      # Glassmorphism, blur azul y responsive
└── js/
    ├── templates.js    # Plantillas y generador de mosaicos
    └── app.js          # Render en canvas, interacción, carga y exportación
```

## Notas técnicas

- Render único en `<canvas>` 2D, con el mismo motor para vista previa y exportación.
- Coordenadas de plantilla normalizadas (0–1), de modo que cualquier formato de lienzo funciona sin recalcular layouts.
- El encuadre se guarda como zoom, rotación y desplazamiento normalizado por celda; al exportar a otra resolución se mantiene idéntico.
- La exportación crea un canvas temporal del tamaño final (hasta 4000 px de ancho) y usa `toBlob('image/png')`.
- Los filtros y el fondo desenfocado usan `ctx.filter`; si el navegador no lo soporta, se degradan de forma segura.
- Sin frameworks, sin build y sin peticiones de red.

## Ideas para seguir creciendo

- Arrastrar para reordenar fotos con animación de intercambio.
- Texto, stickers y marcos tipo polaroid.
- Guardar proyectos en `localStorage` o IndexedDB.
- Exportar también en JPG/WebP y PDF.
- Recorte manual con máscara y detección de rostros para el encuadre automático.
