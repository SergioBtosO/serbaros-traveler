# Manual de marca · Traveler by Serbaros

Nov 17, 2026 · @Sergio Barrientos Ossa

## 1. Concepto

El logo convierte la inicial de Traveler en un viaje completo: la ruta va del pin al avión y forma la barra de la T, y la maleta de ruedas es el palo. Cuenta lo que hace la app (planificar, reservar y viajar en grupo) sin necesidad de texto.

- **Pin (teal):** el punto de partida y los destinos.
- **Ruta en trazos (dorado):** el itinerario. Es la barra de la T.
- **Avión (dorado):** el desplazamiento y el final de la ruta.
- **Maleta de ruedas (azul marino o marfil):** el viajero. Es el palo de la T y tiene el mismo grosor que las letras.

**Arquitectura de marca:** Traveler es el producto y "by Serbaros" lo respalda. El patrón "\[Producto\] by Serbaros" vale para el resto de productos de la marca. Serbaros nunca va delante del nombre del producto.

**Personalidad:** práctica, clara y cercana. Ordena el viaje sin quitarle la emoción.

## 2. Versiones del logo

Hay cuatro versiones, cada una en tema claro y oscuro. Se usa la más completa que quepa con legibilidad.

&#91;image: Las cuatro versiones del logo, con "raveler" en Rubik Bold, en tema claro y oscuro\]

| Versión | Qué incluye | Dónde se usa |
| --- | --- | --- |
| Logo completo | Símbolo T + "raveler" + "by Serbaros" | Web, presentaciones, documentos, redes, pantalla de inicio |
| Logo compacto | Símbolo T + "raveler" | Cabecera de la app y la web, pies de página, espacios estrechos |
| Símbolo T | Pin, ruta, avión y maleta con asa, ranuras y ruedas | Icono de app (96 px o más), avatares, pantalla de carga |
| Símbolo simplificado | Igual que el anterior, sin ranuras y con trazos más gruesos | Favicon e iconos de 16 a 48 px |

**Tema claro:** maleta y texto en azul marino. **Tema oscuro:** maleta y texto en marfil. El pin, la ruta y el avión mantienen su color en los dos temas, en su tono para cada fondo (sección 5).

El texto del logo está convertido en trazos: no se reescribe con una fuente. Para cambiarlo se usan siempre los archivos originales.

## 3. Construcción y espacio de protección

El espacio libre alrededor del logo es **M = el ancho del cuerpo de la maleta**, por los cuatro lados. Dentro de ese margen no entra texto, otro logo ni el borde de la pantalla o del papel.

&#91;image: Espacio de protección: un margen M, igual al ancho del cuerpo de la maleta, por los cuatro lados\]

Proporciones del logo completo (no se modifican):

- **Símbolo:** retícula de 76 × 64 unidades. La base de las ruedas es la línea base de todo el logo.
- **Palo de la T:** el cuerpo de la maleta mide 12 unidades de ancho, igual que el trazo de las letras.
- **Barra de la T:** ruta de 4,6 unidades de grosor, en trazos de 5,4 con huecos de 4. Sale del pin, sube en una curva corta y sigue recta hasta el avión.
- **"raveler":** en Rubik Bold 700; su cuerpo de letra mide el 82 % de la altura del símbolo. Empieza pegado a la maleta, con el espacio normal entre letras.
- **"by Serbaros":** mide el 21 % del tamaño de "raveler". Comparte su línea base y arranca justo después de la última "r".

## 4. Tamaños mínimos

Por debajo de estos tamaños se pasa a la versión siguiente de la tabla.

| Versión | Pantalla (mínimo) | Impreso (mínimo) |
| --- | --- | --- |
| Logo completo | 36 px de alto (unos 155 px de ancho) | 55 mm de ancho |
| Logo compacto | 100 px de ancho (28 px de alto) | 25 mm de ancho |
| Símbolo T | 48 px de alto | 12 mm de alto |
| Símbolo simplificado | 16 px | 6 mm |

El límite del logo completo lo marca "by Serbaros". Por debajo de 260 px de ancho queda a menos de 9 px y pierde legibilidad. Se acepta en pantalla a partir de 36 px de alto, como en producción (decisión D-29 del PO, 26-nov-2026), porque "Traveler" sigue leyéndose y la firma es secundaria. Cuando el espacio no llegue a 36 px de alto, se usa el logo compacto o el símbolo T.

## 5. Colores

Desde el 9-dic-2026 la interfaz usa la paleta del kit 2027 (sección 14). Cada color tiene un tono para fondo claro y otro para fondo oscuro. El Aqua Splash #10D9B5 y el Energy Orange #FF9800 solo tienen 1,8:1 y 2,2:1 sobre blanco, así que en tema claro se usan sus versiones oscuras. El contraste es el del color sobre el fondo de su tema; el mínimo para texto es 4,5:1 y para gráficos 3:1.

| Papel | Tema claro | Contraste | Tema oscuro | Contraste |
| --- | --- | --- | --- | --- |
| Texto (`--tr-ink`) | Azul Profundo #080D1A · RGB 8, 13, 26 | 18,5:1 | Blanco #FFFFFF | 19,4:1 |
| Acento (`--tr-acc`): botones, enlaces, foco | Aqua oscuro #0B7A68 · RGB 11, 122, 104 | 5,0:1 | Aqua Splash #10D9B5 · RGB 16, 217, 181 | 10,7:1 |
| Destacado (`--tr-gold`) | Naranja oscuro #A06000 · RGB 160, 96, 0 | 4,8:1 | Energy Orange #FF9800 · RGB 255, 152, 0 | 9,0:1 |
| Texto secundario (`--tr-muted`) | Pizarra #5C6878 · RGB 92, 104, 120 | 5,4:1 | Gris azulado #94A3B8 · RGB 148, 163, 184 | 7,6:1 |
| Fondo (`--tr-bg`) | Nieve #F8FAFC · RGB 248, 250, 252 | — | Azul Profundo #080D1A | — |

- **Superficies del tema oscuro:** tarjetas #0F1626, superficies secundarias #172033, bordes #1F2A3D y menú lateral #0B1220.
- **Superficies del tema claro:** tarjetas blancas, superficies secundarias #EEF2F6, bordes #DDE3EA y acento suave #E2F7F2.
- **Logo:** usa siempre los colores del kit (`--tr-logo-*`), no los tonos oscuros de la interfaz.
- **Icono de app:** icono del kit en blanco sobre Azul Profundo #080D1A (sección 14).
- **En la app**, los colores del logo viven en las variables CSS `--tr-ink`, `--tr-acc`, `--tr-gold`, `--tr-bg` y `--tr-muted`, una serie por tema.

## 6. Tipografía

La marca usa dos familias, las dos con licencia libre (SIL Open Font License), también para uso comercial.

| Familia | Peso | Uso |
| --- | --- | --- |
| Rubik | Bold 700 | "raveler" en el logo y títulos de cada vista |
| Rubik | Medium 500 – ExtraBold 800 | Subtítulos, cifras destacadas y botones |
| Inter | Medium 500 | "by Serbaros" en el logo |
| Inter | Regular 400 – SemiBold 600 | Texto de interfaz, formularios y tablas |

- **Cifras:** con números tabulares (`font-variant-numeric: tabular-nums`) en importes y totales, para que las columnas cuadren.
- **Instrument Serif:** retirada de la app en la v26. Queda fuera de la marca y los títulos de cada vista usan ahora Rubik Bold 700, con −0,02 em de espaciado.

## 7. Icono de app y favicon

El icono es el símbolo T sobre fondo azul marino, ocupando el 76 % del ancho. El fondo llega hasta los bordes: iOS y Android aplican su propia máscara redondeada.

&#91;image: Icono de app a sangre y favicon a 64, 32 y 16 px\]

| Pieza | Archivo (en el paquete de marca) | Tamaño | Estado |
| --- | --- | --- | --- |
| Favicon vectorial | web/favicon.svg | Vectorial | Hecho, incrustado en la app |
| Favicon clásico | web/favicon.ico, web/favicon-32.png | 16, 32 y 48 px | Hecho |
| Icono de inicio iOS | web/apple-touch-icon.png | 180 px | Hecho, incrustado en la app |
| Iconos web | web/icon-192.png, web/icon-512.png | 192 y 512 px | Hecho |
| Icono enmascarable (Android/PWA) | web/icon-maskable-512.png | 512 px, símbolo dentro del círculo seguro del 80 % | Hecho |
| Manifest web | web/manifest.json | — | Hecho, enlazado en la app; funciona al subirlo al servidor |
| iOS 18 o posterior | app-icons/ios/AppIcon-light, -dark y -tinted | 1024 px | Hecho |
| Icono adaptativo Android | app-icons/android: fondo, figura y monocromo + ic\_launcher.xml | 108 dp, figura dentro de 66 dp; PNG de mdpi a xxxhdpi | Hecho |
| Icono clásico Android y Play Store | app-icons/android/png/mipmap-\*/ic\_launcher.png, play-store-512.png | 48 dp y 512 px | Hecho |

- **De 16 a 48 px** se usa siempre el símbolo simplificado.
- **A 24 px o menos** las ruedas casi no se distinguen. Si las pruebas muestran que no se lee, el favicon pasa a ser solo la maleta y la barra.

## 8. Usos incorrectos

Cualquiera de estos cambios rompe la T o la legibilidad del logo:

1. Estirar o aplastar el logo. Se escala siempre de forma proporcional.
2. Cambiar los colores fuera de la paleta, o mezclar tonos del tema claro y del oscuro.
3. Separar las piezas del símbolo, o cambiar su orden: el pin a la izquierda y el avión a la derecha.
4. Curvar o inclinar la ruta. La barra de la T debe quedar recta.
5. Reescribir "raveler" o "by Serbaros" con otra fuente.
6. Poner "by Serbaros" debajo, encima o delante del nombre.
7. Añadir sombras, degradados, contornos o efectos 3D. Única excepción: la profundidad documentada del kit 2027 (sección 14), y solo en sus archivos.
8. Colocarlo sobre fotos o fondos con poco contraste sin una capa de color debajo.
9. Usar el logo completo por debajo de 36 px de alto (D-29) o el símbolo detallado por debajo de 48 px.
10. Escribir el nombre como "Serbaros Traveler" o "TRAVELER" en mayúsculas.

## 9. Aplicación en la app y la web

**Nombre:** la primera mención es siempre "Traveler by Serbaros"; después basta "Traveler". En textos va con mayúscula inicial y el resto en minúsculas.

| Lugar | Versión o regla | Tamaño | Estado (v33 y app V1) |
| --- | --- | --- | --- |
| Cabecera | Logo compacto, un solo SVG con colores por tema; al pulsarlo lleva al inicio. En la app V1, en móvil va siempre el símbolo T (32 px) para que la cabecera quepa en una fila | 46 px de alto en móvil y logo completo de 52 px desde 640 px; 60 px desde tableta (v33) | Aplicado |
| Pestaña del navegador e icono de iPhone | Favicon simplificado e icono de app | 16–32 px y 180 px | Aplicado |
| Barra del navegador móvil | Color de fondo del tema: #F8FAFC o #080D1A | — | Aplicado |
| Títulos de cada vista | Rubik Bold 700 | — | Aplicado |
| Portada (sin Viajero) | Logo completo en la barra superior y en el pie; titular en Rubik Bold | 52 px arriba (60 px desde tableta), 40 px en el pie | Aplicado |
| Bienvenida dentro de la app | "Hola, {nombre}" con el nombre del Viajero | — | Aplicado |
| Pie global | Logo de Serbaros 2.0.0 + "© 2026 Serbaros Developing Technology" (sección 14). En la app V1 el menú lateral no lleva pie | 40 px de alto | Aplicado |
| Menú lateral (app V1) | Logo completo; símbolo T simplificado al replegarlo | 48 px de alto; T de 26 px | Aplicado en V1 |
| Carga del mapa | Símbolo T con la ruta animada; se queda quieto con "reducir movimiento" | 80 px | Aplicado |
| Informe exportado (Word, PDF, web) | Logo completo, título del viaje y colores de marca | 44 px de alto | Aplicado |
| Captura PNG del mapa | Pie con "Traveler by Serbaros" | — | Aplicado |
| Compartir enlaces | Descripción, Open Graph y tarjeta grande de X; la portada usa og-image-inicio | Imagen de 1200 × 630 px | Aplicado; falta la URL absoluta de la imagen al publicar |
| Instalar como app | Enlace a manifest.json | — | Aplicado; se activa al subir los archivos al servidor |

**Tono de los textos:** frases cortas, en segunda persona y con verbos de acción ("Crea tu viaje", "Reparte los gastos"). Sin tecnicismos ni mayúsculas sostenidas.

**Vocabulario del producto:** usa siempre estas palabras, con esta mayúscula. Los botones principales son "Comienza a planificar", "Nuevo viaje" y "Cerrar sesión".

| Término | Qué es | Evita |
| --- | --- | --- |
| Viajero | La persona que usa la app en este dispositivo y su perfil | Usuario, cuenta |
| Integrante | Cada persona de un viaje | Miembro, participante |
| Origen | Ciudad donde vive un integrante | Salida, casa |
| Destino | Punto de encuentro y primera parada de la ruta | Inicio, llegada |
| Parada | Ciudad de la ruta común | Escala, punto |
| Ruta | Recorrido común de paradas; hasta 3 por viaje | Itinerario (eso es la Agenda) |
| Grupo | Personas que comparten origen o un tipo: pareja, familia, habitación, amigos | Subgrupo |
| Balance | Cuentas del viaje y quién paga a quién | Liquidación, deudas |

## 10. Navegación y componentes de la app

Desde la v32 la app tiene una navegación fija en móvil y un menú del Viajero en iPad y escritorio. Estos componentes usan solo los colores y la tipografía de la marca.

| Componente | Regla | Tamaño o color |
| --- | --- | --- |
| Barra inferior en móvil | Siempre 4 destinos y en este orden: Inicio · Viajes · Notificaciones · Perfil. Icono arriba y texto debajo | 64 px de alto; el activo en el acento del tema |
| Pestañas de cada vista en móvil | Bajo el encabezado, como píldoras que se deslizan en horizontal | 36 px de alto, texto de 12 px |
| Menú del Viajero (iPad y escritorio) | Avatar con iniciales y nombre; abre Mi perfil, Mis viajes, Notificaciones y Cerrar sesión | Avatar de 28 px |
| Avatar del Viajero | Dos iniciales en Rubik Bold sobre el acento, esquinas al 25 % | Claro: #0B7A68 con texto blanco. Oscuro: #10D9B5 con texto #080D1A. 28 px en el menú, 64 px en Perfil |
| Aviso de notificaciones | Círculo con el número de pendientes sin ver; "9+" desde 10 | #E11D48 con texto blanco, 16–18 px |
| Ancho de página (iPad y escritorio) | Contenido hasta 1760 px o el 96 % de la pantalla; en Rutas el mapa ocupa la columna derecha | Márgenes de 20 a 48 px |
| Mapa en móvil | Oculto por defecto; "Previsualizar en mapa" lo abre a pantalla completa y "Cerrar mapa" lo cierra | Botones de 44 px |

## 11. Mapa: marcadores y líneas

El mapa distingue dónde vive cada grupo (origen), dónde se encuentra (destino) y por dónde viaja junto (paradas). Los marcadores están en ui/mapa/ del paquete.

&#91;image: Leyenda del mapa: origen con casa, línea punteada ámbar hasta el destino con estrella y tramo común azul con paradas verdes\]

| Elemento | Forma | Color |
| --- | --- | --- |
| Origen | Círculo con una casa dentro y borde de 3,5 px | Ámbar #F59E0B sobre #0F172A |
| Destino | El mismo círculo con una estrella; en las listas, insignia "★ Destino" | Ámbar #F59E0B |
| Parada | Punto lleno con borde oscuro | Verde #10B981 |
| Viaje propio (de casa al destino y regreso) | Línea punteada de 4 px de trazo y 4 px de hueco | Ámbar #F59E0B |
| Tramo común | Línea continua; el color sigue el ajuste de la ruta | Azul #38BDF8 por defecto |

El ámbar del mapa es más vivo que el dorado del logo (#A97A2B y #E3B865) para leerse sobre el mapa. No lo uses en el logo ni el dorado en el mapa.

## 12. Página de inicio

Quien abre la app sin perfil ve la portada: explica el producto y crea el Viajero con un solo campo, el nombre. Va de arriba abajo así:

&#91;image: Imagen para compartir de la portada: titular "Planifica, reserva y reparte tu viaje en grupo", botón "Comienza a planificar" y mapa con Medellín y Bruselas llegando a Madrid\]

1. Barra superior: logo, enlaces a Funciones, Cómo funciona y Para grupos, cambio de tema y "Empezar".
2. Portada: etiqueta, titular en Rubik Bold (hasta 60 px), texto de dos líneas, campo "¿Cómo te llamas?" con "Comienza a planificar" y maqueta del itinerario con el mapa.
3. "Tu itinerario y tu mapa en una sola vista".
4. Seis funciones en tarjetas.
5. Cómo funciona, en 3 pasos numerados.
6. Ejemplo de grupo con tres cifras.
7. Cierre con un segundo formulario y pie con el logo y "© 2026 Serbaros Developing Technology".

- Un solo dato obligatorio, el nombre: nada de correo ni contraseña mientras la app sea local.
- Solo opiniones o testimonios reales y con permiso de quien los escribe.
- Al compartir la portada se usa og-image-inicio, clara u oscura.

## 13. Archivos

Todo va en el paquete traveler-by-serbaros-marca.zip (66 archivos). Los SVG son la fuente; los PNG se exportan desde ellos. Dentro va un LEEME.txt con las etiquetas para el `<head>` de la web.

| Carpeta | Contenido |
| --- | --- |
| logo/ | Logo completo y compacto, claro y oscuro: SVG y PNG transparente de 1200 px |
| simbolo/ | Símbolo T completo y simplificado, claro y oscuro: SVG y PNG de 512 px |
| web/ | favicon.svg, favicon.ico, favicon-32.png, apple-touch-icon.png, icon-192/512.png, icon-maskable-512.png, manifest.json |
| app-icons/ios/ | AppIcon de 1024 px: claro, oscuro y tintado |
| app-icons/android/ | Icono adaptativo (fondo, figura y monocromo) en SVG y PNG por densidad, ic\_launcher.xml, icono clásico y de Play Store |
| redes/ | Imagen para compartir de 1200 × 630 (clara y oscura), imagen de la portada og-image-inicio (clara y oscura) y avatar de 1024 px |
| animado/ | Loader SVG animado, claro y oscuro |
| ui/mapa/ | Marcadores de origen, destino y parada (SVG de 48 px y PNG de 96 px) y leyenda del mapa, clara y oscura |
| ui/avatar/ | Avatar del Viajero con iniciales en Rubik Bold, claro y oscuro: SVG y PNG de 256 px |

**Nomenclatura:** traveler-\[pieza\]-\[variante\]-\[tema\].\[formato\], en minúsculas y con guiones; por ejemplo, traveler-logo-compact-dark.svg. Los archivos de plataforma mantienen el nombre que exige cada sistema (favicon.ico, apple-touch-icon.png, ic\_launcher, AppIcon).

## 14. Kit de marca 2027 (v3)

Dic 9, 2026. El paquete traveler-by-serbaros-brand-kit-2027-v3.zip es una variante del logo distinta de la descrita en las secciones 1 a 4. Las secciones 1 a 4, 7 y 13 describen todavía la marca anterior.

**En la app (desde el 9-dic-2026):** el logo (`tr-brand-logo`), el favicon, el icono de iPhone y los iconos PWA son ya los del kit 2027. Los colores del logo van en las variables `--tr-logo-*`, separadas de las de la interfaz.

**Diferencias con la marca anterior**

| Aspecto | Marca anterior (hasta el 9-dic-2026) | Kit 2027 |
| --- | --- | --- |
| Ruta | Dorado, en trazos | Naranja continua, con curva |
| Colores | Azul marino #16233F, marfil, teal y oro (antigua sección 5) | Azul Profundo #080D1A, blanco #FFFFFF, negro #000000, Aqua Splash #10D9B5 y Energy Orange #FF9800 |
| "by Serbaros" | Piedra #57534E y zinc #A1A1AA | #5C6878 sobre claro, #94A3B8 sobre oscuro y #475569 en la versión negra |
| "raveler" | Rubik Bold 700 | Inter ExtraBold 800, con −0,02 em de espaciado |
| "by Serbaros" y eslogan | Inter Medium 500 | Inter Regular 400 |
| Versiones | Completo, compacto, símbolo T y simplificado | Icono, logo horizontal y logo con eslogan; color y unicolor; azul, blanco y negro |

El eslogan del kit es "Planifica, reserva y reparte los gastos de tus viajes en grupo." Todo el texto va convertido en trazos.

**Versiones en la app y tamaños mínimos**

En el kit 2027, "by Serbaros" mide alrededor del 10 % de la altura del logo. Por eso cambian los mínimos de la sección 4 y la decisión D-29:

| Versión en la app | Qué incluye | Mínimo en pantalla | Dónde se usa |
| --- | --- | --- | --- |
| `full` | Icono + "raveler" + "by Serbaros" | 96 px de alto | Reservado para piezas grandes |
| `compact` | Icono + "raveler" | 48 px de alto | Cabecera (56 px en móvil, 76 px desde lg) y portada (64 px, 76 px desde md) |
| `mark` y `mark-small` | Solo el icono (el kit no tiene versión simplificada) | 16 px | Iconos pequeños |

**Sombra en la app:** el logo lleva la sombra suave del kit en el dibujo y en "raveler": Azul Profundo al 28 % en tema claro y negro al 70 % en oscuro, en las variables `--tr-logo-shadow` y `--tr-logo-shadow-opacity`. "by Serbaros" va sin sombra.

**Pies de página:** llevan el logo horizontal de Serbaros 2.0.0 (`tr-serbaros-logo`) en lugar del de Traveler: 40 px de alto en el pie global y 48 px en la portada, junto a "© 2026 Serbaros Developing Technology". Usa el isotipo PNG oficial de cada tema y el wordmark "SERBAROS · DEVELOPING TECHNOLOGY" en Mohave convertido en trazos, con las medidas y colores de Tema_3_Light; el eslogan se omite porque no se lee a ese tamaño.

**Iconos de la app:** el icono es el del kit en blanco sobre Azul Profundo #080D1A, con el foco de luz. El favicon .ico va sin efectos y recortado al contenido. El icono enmascarable deja el dibujo dentro del círculo seguro del 80 %.

**Profundidad**

El kit añade profundidad al exportar sobre fondo. El logo no cambia.

| Fondo | Tratamiento |
| --- | --- |
| Claro | Sombra suave hacia abajo en Azul Profundo #080D1A al 22 % |
| Oscuro (#080D1A) | Foco de luz radial #1C3A5E al 75 % detrás del logo, más una sombra negra al 70 % |

- "by Serbaros" y el eslogan nunca llevan sombra.
- **Con profundidad:** JPG sobre fondo, imágenes para redes, apple-touch-icon y android-chrome. También 01\_svg/con-profundidad/ y 02\_png\_transparente\_sombra/.
- **Siempre planos:** los SVG de 01\_svg/color y 01\_svg/unicolor, los PNG de 02\_png\_transparente y los favicons .ico. Se usan para impresión, rotulación y tamaños pequeños.
- Los SVG con profundidad usan filtros SVG. Para imprimir se usan los planos.
- En la interfaz de la app el logo lleva solo la sombra suave, sin el foco de luz (ver "Sombra en la app").

El registro completo de cambios está en CAMBIOS-v3.md, dentro del paquete.

**Paleta de la interfaz:** desde el 9-dic-2026 las variables `--tr-*` usan la paleta del kit (sección 5). El informe exportado usa los tonos del tema claro.
