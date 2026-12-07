// Prueba de la Fase C2: ¿qué tan bien sugiere la IA los colores de un dibujo en blanco y negro?
// Toma dibujos de Matet de la biblioteca, los procesa SIN guía (como una imagen subida), marca sus
// zonas principales con números rojos y le pregunta a la IA qué es cada zona y de qué color va.
// Compara cada color con el que eligió el ilustrador (ΔE2000 ponderado por área) y guarda vistas.
//
// Uso (con `npm run dev` corriendo en http://localhost:5173):
//   node scripts/probar-colores-ia.mjs
// Claves: archivo ~/.claves-por-numeros.env (fuera del repositorio; nunca se imprimen ni se suben):
//   GEMINI_API_KEY=...        (gratis, aistudio.google.com)
//   ANTHROPIC_API_KEY=...     (opcional, de pago; requiere `npm install --no-save @anthropic-ai/sdk`)
// Variables opcionales: OBRAS=id1,id2  MODELOS_GEMINI=gemini-3.8-flash,gemini-3.5-flash-lite
// Resultado en .pruebas/colores-ia/ (ignorado por git): *-marcada.png, *-vista-<modelo>.png,
// *-<modelo>.json y resumen.json.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { chromium } from '@playwright/test';

const OUT = '.pruebas/colores-ia/';
mkdirSync(OUT, { recursive: true });

const OBRAS = (
  process.env.OBRAS ??
  'matet-fleurs-03,matet-cocorico-11,matet-sauvages-11,matet-champs-07,matet-betes-07,matet-oiseaux-03'
).split(',');
const MAX_MARCAS = 70;
const MODELOS_GEMINI = (process.env.MODELOS_GEMINI ?? 'gemini-3.8-flash,gemini-3.5-flash-lite').split(',');
const MODELO_CLAUDE = process.env.MODELO_CLAUDE ?? 'claude-opus-5-5';

function leerClaves() {
  const f = homedir() + '/.claves-por-numeros.env';
  const c = {};
  if (existsSync(f))
    for (const l of readFileSync(f, 'utf8').split(/\r?\n/)) {
      const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.+?)\s*$/);
      if (m) c[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  return c;
}

const PROMPT = `Esta es una página de un libro para colorear, en blanco y negro. Dentro de algunas zonas hay un número rojo.
Para cada número, di qué parte del dibujo es esa zona (por ejemplo «pétalo de la rosa», «cielo», «crin del caballo») y sugiere el color con que la pintaría un ilustrador para que el dibujo tenga sentido: colores naturales y armoniosos, como en un libro infantil ilustrado.
Reglas: las zonas que son parte del mismo objeto llevan el mismo color o uno muy parecido; el fondo en un tono suave; no dejes zonas en blanco salvo que de verdad sean blancas (nubes, ovejas, plumas blancas).
El color va siempre en hexadecimal #RRGGBB (por ejemplo #C8A165), nunca con palabras.
Responde solo con el JSON pedido, con una entrada por cada número que veas.`;

const ESQUEMA = {
  type: 'object',
  properties: {
    zonas: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          n: { type: 'integer' },
          que: { type: 'string' },
          color: { type: 'string', description: 'hex #RRGGBB' },
        },
        required: ['n', 'que', 'color'],
        additionalProperties: false,
      },
    },
  },
  required: ['zonas'],
  additionalProperties: false,
};

async function preguntarGemini(clave, png, modelo) {
  for (let intento = 1; ; intento++) {
    try {
      return await preguntarGemini1(clave, png, modelo);
    } catch (e) {
      if (intento >= 4 || !/503|429|fetch failed|500/.test(e.message)) throw e;
      console.info(`  ${modelo}: ${e.message.slice(0, 60)}… reintento ${intento} en ${20 * intento} s`);
      await new Promise((r) => setTimeout(r, 20000 * intento));
    }
  }
}

async function preguntarGemini1(clave, png, modelo) {
  const t0 = Date.now();
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': clave },
    body: JSON.stringify({
      contents: [{ parts: [{ inline_data: { mime_type: 'image/png', data: png } }, { text: PROMPT }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            zonas: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  n: { type: 'INTEGER' },
                  que: { type: 'STRING' },
                  color: { type: 'STRING', description: 'hexadecimal #RRGGBB' },
                },
                required: ['n', 'que', 'color'],
              },
            },
          },
          required: ['zonas'],
        },
      },
    }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`Gemini ${r.status}: ${j.error?.message ?? 'error'}`);
  const texto = j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  const u = j.usageMetadata ?? {};
  return {
    zonas: JSON.parse(texto).zonas,
    ms: Date.now() - t0,
    tokens: `${u.promptTokenCount ?? '?'} entrada / ${u.candidatesTokenCount ?? '?'} salida`,
  };
}

async function preguntarClaude(clave, png) {
  const t0 = Date.now();
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey: clave });
  const stream = client.messages.stream({
    model: MODELO_CLAUDE,
    max_tokens: 16000,
    output_config: { format: { type: 'json_schema', schema: ESQUEMA } },
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/png', data: png } },
          { type: 'text', text: PROMPT },
        ],
      },
    ],
  });
  const m = await stream.finalMessage();
  if (m.stop_reason === 'refusal') throw new Error('Claude se negó: ' + (m.stop_details?.explanation ?? ''));
  const texto = m.content
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('');
  return {
    zonas: JSON.parse(texto).zonas,
    ms: Date.now() - t0,
    tokens: `${m.usage.input_tokens} entrada / ${m.usage.output_tokens} salida`,
  };
}

/** En la página: lámina sin guía (como una imagen subida), color del ilustrador por zona y dibujo marcado. */
async function prepararEnPagina({ id, MAX_MARCAS }) {
  const { procesar, dimensionesTrabajo } = await import('/src/core/pipeline.ts');
  const bib = await (await fetch('/biblioteca/biblioteca.json')).json();
  const obra = (Array.isArray(bib) ? bib : bib.obras).find((o) => o.id === id);
  const cargar = async (f) => createImageBitmap(await (await fetch('/biblioteca/' + f)).blob());
  const bmp = await cargar(obra.archivo);
  const guiaBmp = await cargar(obra.colores);
  const { W, H } = dimensionesTrabajo(bmp.width, bmp.height, 'media', true);
  const rast = (b) => {
    const c = new OffscreenCanvas(W, H);
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, W, H);
    x.drawImage(b, 0, 0, W, H);
    return x.getImageData(0, 0, W, H).data;
  };
  const opc = { dificultad: 'auto', revelarOriginal: true, porBloques: true, lineasImpresas: true };
  const l = procesar(rast(bmp), W, H, opc, () => {}, 150, null);
  const guia = rast(guiaBmp);
  const R = l.colorDeZona.length;
  const suma = new Float64Array(R * 4);
  for (let q = 0; q < W * H; q++) {
    const r = guia[q * 4],
      g = guia[q * 4 + 1],
      b = guia[q * 4 + 2];
    if (0.3 * r + 0.59 * g + 0.11 * b < 70) continue; // sin la tinta negra de la guía
    const z = l.zonaDePixel[q];
    suma[z * 4] += r;
    suma[z * 4 + 1] += g;
    suma[z * 4 + 2] += b;
    suma[z * 4 + 3]++;
  }
  const orden = Array.from({ length: R }, (_, z) => z).sort((a, b) => l.areaDeZona[b] - l.areaDeZona[a]);
  const elegidas = orden
    .filter((z) => l.areaDeZona[z] >= W * H * 0.0015 && l.etiquetas.radio[z] >= 6)
    .slice(0, MAX_MARCAS);
  let areaTot = 0,
    areaSel = 0;
  for (let z = 0; z < R; z++) areaTot += l.areaDeZona[z];
  const zonas = elegidas.map((z, i) => {
    areaSel += l.areaDeZona[z];
    const c = suma[z * 4 + 3] || 1;
    return {
      n: i + 1,
      z,
      area: l.areaDeZona[z],
      guia: [suma[z * 4] / c, suma[z * 4 + 1] / c, suma[z * 4 + 2] / c].map(Math.round),
      actual: l.paleta[l.colorDeZona[z]],
    };
  });
  const c = new OffscreenCanvas(W, H);
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, W, H);
  window.__lineas(x, l.trazos, '#222');
  x.fillStyle = '#E00000';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  for (const zz of zonas) {
    x.font = `bold ${Math.max(11, Math.min(26, l.etiquetas.radio[zz.z] * 1.1))}px sans-serif`;
    x.fillText(String(zz.n), l.etiquetas.x[zz.z], l.etiquetas.y[zz.z]);
  }
  window.__l = window.__l ?? {};
  window.__l[id] = { l, W, H, zonas };
  return { png: await window.__png(c), W, H, R, zonas, cobertura: areaSel / areaTot, titulo: obra.titulo };
}

/** En la página: ΔE2000 contra el ilustrador (ponderado por área) y vista con esos colores. */
async function compararEnPagina({ id, colores }) {
  const { rgbaALab, deltaE2000 } = await import('/src/core/color.ts');
  const { l, W, H, zonas } = window.__l[id];
  const lab = (rgb) => {
    const d = rgbaALab(new Uint8ClampedArray([...rgb, 255]), 1);
    return [d.L[0], d.A[0], d.B[0]];
  };
  let pesoTot = 0,
    sumaDE = 0,
    parecido = 0,
    faltan = 0;
  const color = new Map();
  for (const zz of zonas) {
    const c = colores[zz.n];
    if (!c) {
      faltan++;
      continue;
    }
    color.set(zz.z, c);
    const de = deltaE2000(...lab(zz.guia), ...lab(c));
    pesoTot += zz.area;
    sumaDE += de * zz.area;
    if (de < 20) parecido += zz.area;
  }
  const c = new OffscreenCanvas(W, H);
  const x = c.getContext('2d');
  const im = x.createImageData(W, H);
  for (let q = 0; q < W * H; q++) {
    const v = color.get(l.zonaDePixel[q]) ?? [236, 236, 236];
    im.data.set([v[0], v[1], v[2], 255], q * 4);
  }
  x.putImageData(im, 0, 0);
  window.__lineas(x, l.trazos, '#262A34');
  return {
    png: await window.__png(c),
    deltaE: sumaDE / (pesoTot || 1),
    parecido: parecido / (pesoTot || 1),
    faltan,
  };
}

const hex = (h) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(h).trim());
  if (!m) return null;
  const v = parseInt(m[1], 16);
  return [v >> 16, (v >> 8) & 255, v & 255];
};

const claves = leerClaves();
const servicios = [];
if (claves.GEMINI_API_KEY)
  for (const m of MODELOS_GEMINI)
    servicios.push([m, (png) => preguntarGemini(claves.GEMINI_API_KEY, png, m)]);
if (claves.ANTHROPIC_API_KEY)
  servicios.push(['claude', (png) => preguntarClaude(claves.ANTHROPIC_API_KEY, png)]);
console.info(
  'Servicios con clave:',
  servicios.map((s) => s[0]).join(', ') || 'ninguno (solo se preparan los dibujos)',
);

const nav = await chromium.launch();
const p = await nav.newPage();
await p.goto('http://localhost:5173/');
await p.evaluate(() => {
  window.__lineas = (x, tr, color) => {
    x.lineCap = 'round';
    x.lineJoin = 'round';
    x.strokeStyle = color;
    for (let k = 0; k + 1 < tr.inicio.length; k++) {
      const a = tr.inicio[k],
        e = tr.inicio[k + 1];
      x.beginPath();
      x.moveTo(tr.puntos[a * 2], tr.puntos[a * 2 + 1]);
      if (e - a === 1) x.lineTo(tr.puntos[a * 2] + 0.01, tr.puntos[a * 2 + 1]);
      for (let j = a + 1; j < e; j++) x.lineTo(tr.puntos[j * 2], tr.puntos[j * 2 + 1]);
      x.lineWidth = tr.ancho[k];
      x.stroke();
    }
  };
  window.__png = async (c) => {
    const buf = new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer());
    let s = '';
    for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode(...buf.subarray(i, i + 8192));
    return btoa(s);
  };
});

const resumen = [];
for (const id of OBRAS) {
  const prep = await p.evaluate(prepararEnPagina, { id, MAX_MARCAS });
  writeFileSync(`${OUT}${id}-marcada.png`, Buffer.from(prep.png, 'base64'));
  console.info(
    `\n${id} (${prep.titulo}): ${prep.W}×${prep.H}, ${prep.R} zonas, ${prep.zonas.length} marcadas = ${(prep.cobertura * 100).toFixed(0)} % del área`,
  );
  const fila = {
    id,
    titulo: prep.titulo,
    marcadas: prep.zonas.length,
    cobertura: prep.cobertura,
    servicios: {},
  };
  const conjuntos = [
    ['ilustrador', Object.fromEntries(prep.zonas.map((z) => [z.n, z.guia]))],
    ['actual', Object.fromEntries(prep.zonas.map((z) => [z.n, z.actual]))],
  ];
  for (const [nombre, preguntar] of servicios) {
    try {
      const r = await preguntar(prep.png);
      writeFileSync(`${OUT}${id}-${nombre}.json`, JSON.stringify(r, null, 1));
      conjuntos.push([
        nombre,
        Object.fromEntries(r.zonas.map((z) => [z.n, hex(z.color)]).filter((e) => e[1])),
      ]);
      fila.servicios[nombre] = { ms: r.ms, tokens: r.tokens };
    } catch (e) {
      console.info(`  ${nombre}: ERROR ${e.message}`);
      fila.servicios[nombre] = { error: e.message };
    }
  }
  for (const [nombre, colores] of conjuntos) {
    const r = await p.evaluate(compararEnPagina, { id, colores });
    writeFileSync(`${OUT}${id}-vista-${nombre}.png`, Buffer.from(r.png, 'base64'));
    const s = (fila.servicios[nombre] = {
      ...fila.servicios[nombre],
      deltaE: r.deltaE,
      parecido: r.parecido,
      faltan: r.faltan,
    });
    console.info(
      `  ${nombre.padEnd(22)} ΔE medio ${r.deltaE.toFixed(1).padStart(5)}  parecido ${(r.parecido * 100).toFixed(0).padStart(3)} %  sin respuesta ${r.faltan}` +
        (s.ms ? `  ${(s.ms / 1000).toFixed(1)} s  ${s.tokens}` : ''),
    );
  }
  resumen.push(fila);
}
writeFileSync(OUT + 'resumen.json', JSON.stringify(resumen, null, 1));
await nav.close();
