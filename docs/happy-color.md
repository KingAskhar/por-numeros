# Qué tomamos de Happy Color

Notas de la revisión de Happy Color (diciembre de 2026) y de lo que dicen sus usuarios, para decidir mejoras de «Por números». No se copia su arte, sus imágenes ni su marca: solo ideas de interacción comunes al género.

## Lo que hace bien y adoptamos

| Idea                                                  | Cómo quedó en «Por números»                                                                            |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Las zonas del color elegido se resaltan               | Gris `#CED5E1` en las zonas sin pintar del color seleccionado.                                         |
| Pista (bombilla) que muestra zonas que se te pasaron  | Lupa: centra y acerca la siguiente zona pendiente, de mayor a menor, y la marca con un anillo animado. |
| Los números aparecen al acercar                       | Capa de números a resolución de pantalla: siempre nítidos y ocultos si serían ilegibles.               |
| Mantener pulsado y arrastrar para pintar varias zonas | Se probó y se quitó: el usuario prefiere solo tocar para pintar.                                       |
| El color terminado desaparece de la paleta            | Los colores completos salen de la bandeja; se elige solo el siguiente incompleto.                      |
| Animación del coloreado al terminar                   | «Ver cómo la pintaste»: repite el coloreado en el orden real (se omite con movimiento reducido).       |
| «Mis obras» con miniaturas y progreso                 | Galería de inicio con miniatura del estado actual, porcentaje y tiempo invertido.                      |
| Toques tolerantes                                     | Si tocas justo en el borde, se pinta la zona vecina del color elegido a 1 px.                          |
| Vibración al acertar o fallar                         | `navigator.vibrate` breve al completar un color, al fallar y al empezar a arrastrar.                   |

## Quejas frecuentes de sus usuarios, y cómo las evitamos

- **Anuncios largos e intrusivos, pistas limitadas que se recargan viendo anuncios.** Aquí no hay anuncios y la lupa es ilimitada.
- **Zonas diminutas escondidas.** El pipeline fusiona zonas menores al área mínima y zonas delgadas (radio < 1,6 px), y la lupa encuentra cualquier zona pendiente.
- **El resaltado del color elegido cuesta verlo.** Pendiente: probar una trama diagonal en lugar del gris plano (ver abajo).
- **Perder las obras al borrar la app / sin modo sin conexión completo.** Todo funciona sin servidor; la PWA instalable con modo sin conexión está en la fase 3. Pendiente: exportar e importar láminas con su progreso.
- **Se congela.** El procesamiento corre en un Web Worker y el tablero solo repinta la caja de la zona tocada.

## Lo que nos diferencia

- Usa **tus propias imágenes**, con el modo «pintar con la imagen original».
- Exporta la lámina en **SVG vectorial** para imprimirla a cualquier tamaño o colorearla en un editor.
- Sin cuentas, sin anuncios, sin enviar nada a internet.

## Ideas para después

1. Resaltado con trama diagonal y opción de contraste alto.
2. Exportar e importar láminas con su progreso (archivo `.json` + imagen) para pasarlas entre equipos.
3. PWA instalable y sin conexión (fase 3 del plan).
4. Repetir el número en zonas muy largas (varias etiquetas por zona).
5. Lámina imprimible en PDF tamaño carta (fase 2 del plan).
6. Estadísticas por sesión (fase 3).
