// Gera static/ui/map/map.webp a partir do terreno e das referências do mundo.
// Uso: node scripts/build-map.mjs <pasta static com os .glb sem compressão>
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { TREE_POSITION } from '../sources/data/posicoes.js'

const source = process.argv[2]
if(!source)
    throw new Error('Informe a pasta static de origem: node scripts/build-map.mjs <pasta>')

const output = path.join(path.dirname(fileURLToPath(import.meta.url)), '../static/ui/map/map.webp')

const SIZE = 1200
const WORLD = 192 // mesmo valor de Terrain.size, usado por Map.worldToMap
const SCALE = SIZE / WORLD
const toPixel = (x, z) => [ (x / WORLD + 0.5) * SIZE, (z / WORLD + 0.5) * SIZE ]
const fixed = (value) => value.toFixed(1)

/* Base: neve, areia e água a partir dos canais do terreno (G = grama, B = profundidade) */

const terrain = await sharp(path.join(source, 'terrain/terrain.png'))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })

const sampleTerrain = (x, y, channel) =>
{
    const { width, height } = terrain.info
    const u = Math.min(Math.max(x / SIZE * width - 0.5, 0), width - 1.001)
    const v = Math.min(Math.max(y / SIZE * height - 0.5, 0), height - 1.001)
    const u0 = Math.floor(u), v0 = Math.floor(v)
    const fu = u - u0, fv = v - v0
    const at = (i, j) => terrain.data[(j * width + i) * 3 + channel] / 255

    return (at(u0, v0) * (1 - fu) + at(u0 + 1, v0) * fu) * (1 - fv)
        + (at(u0, v0 + 1) * (1 - fu) + at(u0 + 1, v0 + 1) * fu) * fv
}

const smoothstep = (min, max, value) =>
{
    const t = Math.min(Math.max((value - min) / (max - min), 0), 1)
    return t * t * (3 - 2 * t)
}

const hex = (value) => [ 1, 3, 5 ].map((i) => parseInt(value.slice(i, i + 2), 16))
const blend = (a, b, t) => a.map((channel, i) => channel + (b[i] - channel) * t)

const waterRamp = [
    [ 0.00, '#eea766' ],
    [ 0.07, '#f3bd84' ],
    [ 0.11, '#fbf8ff' ],
    [ 0.17, '#e4f5f8' ],
    [ 0.22, '#63b7bb' ],
    [ 0.40, '#2b8592' ],
    [ 0.70, '#1b5d72' ],
    [ 1.00, '#143f59' ],
].map(([ stop, color ]) => [ stop, hex(color) ])

const rampColor = (depth) =>
{
    for(let i = 1; i < waterRamp.length; i++)
    {
        const [ stop, color ] = waterRamp[i]
        const [ previousStop, previousColor ] = waterRamp[i - 1]

        if(depth <= stop)
            return blend(previousColor, color, Math.max(0, (depth - previousStop) / (stop - previousStop)))
    }

    return waterRamp.at(-1)[1]
}

// Ruído suave e determinístico, para a neve não ficar chapada
const hash = (x, y) =>
{
    const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
    return value - Math.floor(value)
}
const noise = (x, y) =>
{
    const x0 = Math.floor(x), y0 = Math.floor(y)
    const fx = smoothstep(0, 1, x - x0), fy = smoothstep(0, 1, y - y0)

    return (hash(x0, y0) * (1 - fx) + hash(x0 + 1, y0) * fx) * (1 - fy)
        + (hash(x0, y0 + 1) * (1 - fx) + hash(x0 + 1, y0 + 1) * fx) * fy
}

const snowAt = (x, y) => smoothstep(0.38, 0.62, sampleTerrain(x, y, 1))

const snowLight = hex('#f6f4fd')
const snowShade = hex('#d9d3f0')
const snowRim = hex('#aea4d8')
const sandShadow = hex('#8a5a78')

const pixels = Buffer.alloc(SIZE * SIZE * 3)

for(let y = 0; y < SIZE; y++)
{
    for(let x = 0; x < SIZE; x++)
    {
        const depth = sampleTerrain(x, y, 2)
        const snow = snowAt(x, y)
        let color = rampColor(depth)

        // Sombra projetada pela neve (luz vinda do noroeste)
        const cast = Math.max(0, snowAt(x - 8, y - 8) - snow)
        color = blend(color, sandShadow, cast * 0.45)

        if(snow > 0)
        {
            let snowColor = blend(snowLight, snowShade, smoothstep(0.35, 0.75, noise(x / 46, y / 46)))
            const lowerEdge = Math.max(0, snow - snowAt(x + 9, y + 9))
            const upperEdge = Math.max(0, snow - snowAt(x - 9, y - 9))
            snowColor = blend(snowColor, snowRim, lowerEdge * 0.8)
            snowColor = blend(snowColor, [ 255, 255, 255 ], upperEdge * 0.9)
            color = blend(color, snowColor, snow)
        }

        // Escurece de leve as bordas do mapa
        const distance = Math.max(Math.abs(x - SIZE / 2), Math.abs(y - SIZE / 2)) / (SIZE / 2)
        color = blend(color, [ 16, 24, 44 ], smoothstep(0.88, 1, distance) * 0.45)

        const offset = (y * SIZE + x) * 3
        for(let i = 0; i < 3; i++)
            pixels[offset + i] = Math.round(color[i])
    }
}

/* Geometria do cenário: pista, zebras e pontes */

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const scenery = await io.read(path.join(source, 'scenery/scenery.glb'))

// Triângulos de um nó (e filhos) projetados de cima
const triangles = (node) =>
{
    const result = []
    const matrix = node.getWorldMatrix()

    for(const primitive of node.getMesh()?.listPrimitives() ?? [])
    {
        const position = primitive.getAttribute('POSITION')
        const indices = primitive.getIndices()
        const count = indices ? indices.getCount() : position.getCount()
        const vertex = (i) =>
        {
            const [ x, y, z ] = position.getElement(indices ? indices.getScalar(i) : i, [])
            return [
                matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12],
                matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14],
            ]
        }

        for(let i = 0; i < count; i += 3)
            result.push([ vertex(i), vertex(i + 1), vertex(i + 2) ])
    }

    for(const child of node.listChildren())
        result.push(...triangles(child))

    return result
}

const meshPath = (list) => list
    .map((triangle) => 'M' + triangle.map(([ x, z ]) => toPixel(x, z).map(fixed).join(' ')).join('L') + 'Z')
    .join('')

const sceneNodes = scenery.getRoot().listScenes()[0].listChildren()
const road = meshPath(sceneNodes.filter((node) => node.getName() === 'refRoad').flatMap(triangles))
// As zebras são os blocos Cube.0xx espalhados pelo circuito
const kerbs = meshPath(sceneNodes.filter((node) => /^Cube\.0(49|59|6\d|7\d)$/.test(node.getName())).flatMap(triangles))

/* Vegetação e objetos: só as posições das referências */

const readPositions = (file) =>
{
    const buffer = readFileSync(path.join(source, file))
    const json = JSON.parse(buffer.subarray(20, 20 + buffer.readUInt32LE(12)))

    return json.scenes[0].nodes
        .map((index) => json.nodes[index].translation)
        .filter(Boolean)
        .map(([ x, , z ]) => toPixel(x, z))
}

const circle = (x, y, radius, fill, extra = '') => `<circle cx="${fixed(x)}" cy="${fixed(y)}" r="${fixed(radius)}" fill="${fill}" ${extra}/>`
const shadow = (x, y, rx, ry, opacity = 0.28) => `<ellipse cx="${fixed(x)}" cy="${fixed(y)}" rx="${rx}" ry="${ry}" fill="#2c1f4a" opacity="${opacity}"/>`

const canopy = ([ x, y ], dark, main, light, index) =>
{
    const radius = 10.5 + hash(index, 3) * 3

    return shadow(x + radius * 0.6, y + radius * 0.65, radius * 1.15, radius * 0.95)
        + circle(x - radius * 0.45, y + radius * 0.2, radius * 0.75, dark)
        + circle(x + radius * 0.5, y + radius * 0.25, radius * 0.7, dark)
        + circle(x, y - radius * 0.2, radius * 0.9, main)
        + circle(x - radius * 0.3, y - radius * 0.45, radius * 0.45, light)
}

const bushes = readPositions('bushes/bushesReferences.glb')
    .map(([ x, y ]) => shadow(x + 3, y + 3, 6, 5, 0.2) + circle(x, y, 5.5, '#4f7d78') + circle(x - 1.5, y - 2, 3.2, '#dfeaf2'))
    .join('')

const trees = [
    [ 'oakTrees/oakTreesReferences.glb', '#c63a1e', '#f2632c', '#ff9a55' ],
    [ 'birchTrees/birchTreesReferences.glb', '#c99316', '#f2c02e', '#ffe27a' ],
    [ 'cherryTrees/cherryTreesReferences.glb', '#c93f78', '#f2689e', '#ffabc9' ],
].map(([ file, ...colors ]) => readPositions(file).map((point, i) => canopy(point, ...colors, i)).join('')).join('')

const fences = readPositions('fences/fences.glb')
    .map(([ x, y ]) => circle(x, y, 3.2, '#8b5a45'))
    .join('')

const lanterns = [ ...readPositions('lanterns/lanterns.glb'), ...readPositions('poleLights/poleLights.glb') ]
    .map(([ x, y ]) => circle(x, y, 8, '#ffc93c', 'opacity="0.35"') + circle(x, y, 3, '#ffd966', 'stroke="#5a3d4f" stroke-width="1.5"'))
    .join('')

// Pontes: tabuleiro de madeira sobre a área ocupada por cada uma
const bridges = sceneNodes
    .filter((node) => node.getName().startsWith('bridgePhysicalFixed'))
    .map((node) =>
    {
        const list = triangles(node)
        const points = list.flat()
        const [ left, top ] = toPixel(Math.min(...points.map((p) => p[0])), Math.min(...points.map((p) => p[1])))
        const [ right, bottom ] = toPixel(Math.max(...points.map((p) => p[0])), Math.max(...points.map((p) => p[1])))

        return shadow((left + right) / 2 + 7, (top + bottom) / 2 + 9, (right - left) / 2, (bottom - top) / 2.4)
            + `<path d="${meshPath(list)}" fill="#c4713f" stroke="#7a3f2c" stroke-width="1.2" stroke-linejoin="round"/>`
    })
    .join('')

/* Desenhos das áreas (coordenadas em unidades do mundo) */

const place = (x, z, content) =>
{
    const [ px, py ] = toPixel(x, z)
    return `<g transform="translate(${fixed(px)} ${fixed(py)})">${content}</g>`
}

const star = (radius, fill) =>
{
    const points = Array.from({ length: 10 }, (_, i) =>
    {
        const angle = -Math.PI / 2 + i * Math.PI / 5
        const length = i % 2 ? radius * 0.45 : radius
        return `${fixed(Math.cos(angle) * length)},${fixed(Math.sin(angle) * length)}`
    })

    return `<polygon points="${points.join(' ')}" fill="${fill}" stroke="#7a4a12" stroke-width="1.2" stroke-linejoin="round"/>`
}

const christmasTree = place(TREE_POSITION.x, TREE_POSITION.z,
    shadow(10, 22, 34, 13, 0.3)
    + '<rect x="-6" y="14" width="12" height="14" rx="2" fill="#7a4634"/>'
    + [ [ 22, 34, -6 ], [ 4, 28, -22 ], [ -13, 21, -37 ] ].map(([ base, half, tip ]) =>
        `<path d="M${-half} ${base}L0 ${tip}L${half} ${base}Q0 ${base + 9} ${-half} ${base}Z" fill="#1f7a55" stroke="#0f4a3a" stroke-width="2" stroke-linejoin="round"/>`
        + `<path d="M0 ${tip}L${half} ${base}Q${half / 2} ${base + 4} 0 ${base + 4}Z" fill="#17634a"/>`).join('')
    + [ [ -18, 19, '#ff3b30' ], [ 14, 21, '#ffc93c' ], [ -4, 10, '#3d9bff' ], [ 11, 1, '#ff3b30' ], [ -10, -5, '#ffc93c' ], [ 3, -18, '#ff5fb8' ] ]
        .map(([ x, y, fill ]) => circle(x, y, 4, fill, 'stroke="#ffffff" stroke-width="1"')).join('')
    + `<g transform="translate(0 -40)">${star(12, '#ffd23f')}</g>`)

// Letras desenhadas como traços, para não depender de fonte instalada
const glyphs = {
    E: 'M8 0H0V16H8M0 8H6',
    D: 'M0 0V16H3Q9 16 9 8Q9 0 3 0Z',
    U: 'M0 0V11Q0 16 4.5 16Q9 16 9 11V0',
    V: 'M0 0L4.5 16L9 0',
    A: 'M0 16L4.5 0L9 16M1.8 10H7.2',
    Z: 'M0 0H9L0 16H9',
}
const lettersStart = toPixel(39.8, 43.6)
const lettersEnd = toPixel(49.5, 39)
const lettersAngle = Math.atan2(lettersEnd[1] - lettersStart[1], lettersEnd[0] - lettersStart[0]) * 180 / Math.PI
const lettersWidth = Math.hypot(lettersEnd[0] - lettersStart[0], lettersEnd[1] - lettersStart[1])
const lettersPath = [ ...'EDU VAZ' ].map((letter, i) => letter === ' ' ? '' : `<path transform="translate(${i * 13} 0)" d="${glyphs[letter]}"/>`).join('')
const letters = `<g transform="translate(${lettersStart.map(fixed).join(' ')}) rotate(${fixed(lettersAngle)}) scale(${(lettersWidth / 87).toFixed(3)}) translate(0 -8)" fill="none" stroke-linecap="round" stroke-linejoin="round">`
    + `<g stroke="#ffffff" stroke-width="7">${lettersPath}</g><g stroke="#b3202a" stroke-width="3.6">${lettersPath}</g></g>`

// Largada: arco de partida e fogueira
const landing = place(52, 31,
    shadow(6, 20, 32, 8)
    + '<path d="M-26 20V-8Q-26 -30 0 -30Q26 -30 26 -8V20" fill="none" stroke="#c21515" stroke-width="9" stroke-linecap="round"/>'
    + '<path d="M-26 20V-8Q-26 -30 0 -30Q26 -30 26 -8V20" fill="none" stroke="#ffffff" stroke-width="9" stroke-dasharray="7 9"/>'
    + `<g transform="translate(0 -32)">${star(9, '#ffd23f')}</g>`)
    + place(55.6, 47.3,
        circle(0, 0, 24, '#ffb347', 'opacity="0.35"')
        + '<path d="M-13 9L13 2M-13 2L13 9" stroke="#6d3b2a" stroke-width="5" stroke-linecap="round"/>'
        + '<path d="M0 -20Q13 -5 8 2Q4 8 -4 6Q-12 2 -7 -7Q-5 -2 -2 -4Q-5 -12 0 -20Z" fill="#ff5a24"/>'
        + '<path d="M1 -8Q7 0 2 4Q-5 5 -3 -2Z" fill="#ffd23f"/>')

// Circuito: faixa quadriculada e pórtico sobre a largada da pista
const checkers = Array.from({ length: 20 }, (_, i) =>
    `<rect x="${-35 + (i % 10) * 7}" y="${i < 10 ? -7 : 0}" width="7" height="7" fill="${(i + Math.floor(i / 10)) % 2 ? '#1d1721' : '#ffffff'}"/>`).join('')
const circuit = place(-11, 0.5,
    checkers
    + shadow(6, -14, 42, 6)
    + '<rect x="-43" y="-30" width="8" height="34" rx="2" fill="#f2632c"/><rect x="35" y="-30" width="8" height="34" rx="2" fill="#f2632c"/>'
    + '<rect x="-44" y="-38" width="88" height="14" rx="3" fill="#c21515" stroke="#ffffff" stroke-width="2"/>'
    + [ -28, -14, 0, 14, 28 ].map((x) => circle(x, -31, 3.5, '#ffd23f')).join(''))

// Boliche: pista de madeira, pinos e bola
const [ laneLeft, laneTop ] = toPixel(-13, 64.3)
const [ laneRight, laneBottom ] = toPixel(17, 71.7)
const laneMiddle = (laneTop + laneBottom) / 2
const pin = (x, y) => shadow(x + 3, y + 4, 7, 4)
    + `<path d="M${x - 3} ${y - 12}Q${x} ${y - 17} ${x + 3} ${y - 12}Q${x + 4} ${y - 8} ${x + 2} ${y - 5}Q${x + 8} ${y + 1} ${x + 5} ${y + 7}H${x - 5}Q${x - 8} ${y + 1} ${x - 2} ${y - 5}Q${x - 4} ${y - 8} ${x - 3} ${y - 12}Z" fill="#ffffff" stroke="#3a2a4a" stroke-width="1.6"/>`
    + `<path d="M${x - 2.5} ${y - 6}H${x + 2.5}" stroke="#e0262f" stroke-width="2.4"/>`
const bowling = `<rect x="${fixed(laneLeft)}" y="${fixed(laneTop)}" width="${fixed(laneRight - laneLeft)}" height="${fixed(laneBottom - laneTop)}" rx="6" fill="#7a4634"/>`
    + `<rect x="${fixed(laneLeft + 4)}" y="${fixed(laneTop + 7)}" width="${fixed(laneRight - laneLeft - 8)}" height="${fixed(laneBottom - laneTop - 14)}" fill="#f1c27d"/>`
    + [ 1, 2, 3 ].map((i) => `<path d="M${fixed(laneLeft + 4)} ${fixed(laneTop + 7 + i * (laneBottom - laneTop - 14) / 4)}H${fixed(laneRight - 4)}" stroke="#d99a5b" stroke-width="1.2"/>`).join('')
    + [ [ 30, -11 ], [ 30, 9 ], [ 45, -1 ], [ 60, 12 ], [ 17, -1 ] ].map(([ x, y ]) => pin(Math.round(laneLeft + x), Math.round(laneMiddle + y))).join('')
    + shadow(laneRight - 24, laneMiddle + 8, 15, 10)
    + circle(laneRight - 28, laneMiddle, 15, '#c21515', 'stroke="#5d0d18" stroke-width="2"')
    + [ [ -33, -5 ], [ -26, -7 ], [ -29, 1 ] ].map(([ x, y ]) => circle(laneRight + x, laneMiddle + y, 2.2, '#3a0810')).join('')

// Biscoitos: um biscoito grande e um bengala doce
const cookie = place(12.3, 31.5,
    shadow(7, 8, 33, 27)
    + circle(0, 0, 31, '#d98a45', 'stroke="#8a4b25" stroke-width="3"')
    + '<path d="M-24 -6Q-20 -27 2 -25Q24 -24 24 -3Q17 3 12 -3Q6 6 -2 0Q-9 8 -15 0Q-21 3 -24 -6Z" fill="#ffffff"/>'
    + [ [ -15, 12 ], [ 5, 17 ], [ 18, 9 ], [ -3, 8 ] ].map(([ x, y ]) => circle(x, y, 4, '#5d2f1c')).join('')
    + [ [ -10, -14, '#e0262f' ], [ 8, -15, '#1f9a62' ], [ 14, -6, '#e0262f' ] ].map(([ x, y, fill ]) => circle(x, y, 3.2, fill)).join(''))

// Conquistas: pódio com troféu
const achievements = place(70.6, 10,
    shadow(8, 30, 42, 11)
    + '<path d="M-36 30V14H-12V6H12V18H36V30Z" fill="#6f7fc4" stroke="#343c73" stroke-width="2.5" stroke-linejoin="round"/>'
    + '<path d="M-17 -34H17V-22Q17 -6 0 -5Q-17 -6 -17 -22Z M-17 -30Q-29 -30 -27 -22Q-24 -14 -14 -16 M17 -30Q29 -30 27 -22Q24 -14 14 -16" fill="#ffc93c" stroke="#8a5a12" stroke-width="2.5" stroke-linejoin="round"/>'
    + '<path d="M-4 -5H4V2H10V7H-10V2H-4Z" fill="#e8a520" stroke="#8a5a12" stroke-width="2"/>'
    + `<g transform="translate(0 -22)">${star(8, '#ffffff')}</g>`)

// Linha do tempo: trilhas coloridas com marcos
const career = [ [ 23, -0.5, 7, '#7b4fd6' ], [ 25.6, -8, 4, '#e8457f' ], [ 28.2, -11, 7, '#f08a1d' ] ]
    .map(([ x, start, end, color ]) =>
    {
        const [ px, top ] = toPixel(x, start)
        const [ , bottom ] = toPixel(x, end)

        return `<path d="M${fixed(px)} ${fixed(top)}V${fixed(bottom)}" stroke="#ffffff" stroke-width="11" stroke-linecap="round"/>`
            + `<path d="M${fixed(px)} ${fixed(top)}V${fixed(bottom)}" stroke="${color}" stroke-width="6" stroke-linecap="round"/>`
            + circle(px, top, 6.5, '#ffffff', `stroke="${color}" stroke-width="3.5"`)
            + circle(px, bottom, 6.5, '#ffffff', `stroke="${color}" stroke-width="3.5"`)
    })
    .join('')

// Portal 2027: anel luminoso sobre uma base
const portal = place(36, 12,
    shadow(8, 30, 40, 11)
    + '<ellipse cx="0" cy="28" rx="38" ry="11" fill="#8d86ad" stroke="#4a4270" stroke-width="2.5"/>'
    + circle(0, -5, 37, '#c38bff', 'opacity="0.35"')
    + circle(0, -5, 27, '#3b1d6e', 'stroke="#ffc93c" stroke-width="9"')
    + '<path d="M-16 -5Q-15 -21 2 -20Q17 -18 16 -4Q15 10 1 9Q-9 8 -8 -3Q-6 -11 2 -10Q9 -8 6 -1" fill="none" stroke="#d9a8ff" stroke-width="3.5" stroke-linecap="round"/>'
    + `<g transform="translate(0 -36)">${star(9, '#ffffff')}</g>`)

// Rampa do salto, no vão da pista
const ramp = place(-38.2, -34.5,
    `<rect x="-35" y="-20" width="70" height="40" rx="4" fill="#8d86ad" stroke="#f1eefb" stroke-width="3"/>`
    + [ -10, 4 ].map((y) => `<path d="M-18 ${y + 8}L0 ${y - 4}L18 ${y + 8}" fill="none" stroke="#ffc93c" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`).join(''))

// Flocos de neve soltos sobre a água
const flakes = Array.from({ length: 500 }, (_, i) => [ hash(i, 11) * SIZE, hash(i, 29) * SIZE ])
    .filter(([ x, y ]) => sampleTerrain(x, y, 2) > 0.5)
    .map(([ x, y ], i) => circle(x, y, 1.2 + hash(i, 5) * 1.6, '#dff4ff', 'opacity="0.55"'))
    .join('')

const overlay = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}">
    <defs><pattern id="stripes" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="16" height="16" fill="#ffffff"/><rect width="8" height="16" fill="#d92f3a"/></pattern></defs>
    ${flakes}
    <path d="${road}" fill="none" stroke="#f1eefb" stroke-width="7" stroke-linejoin="round"/>
    <path d="${road}" fill="#3d3a4d" stroke="#3d3a4d" stroke-width="0.8"/>
    <path d="${kerbs}" fill="url(#stripes)"/>
    ${ramp}
    ${bridges}${fences}${bushes}
    ${career}${circuit}${bowling}${cookie}${achievements}${portal}${landing}${letters}
    ${trees}${lanterns}${christmasTree}
</svg>`

const { data: composed, info } = await sharp(pixels, { raw: { width: SIZE, height: SIZE, channels: 3 } })
    .composite([ { input: Buffer.from(overlay) } ])
    .raw()
    .toBuffer({ resolveWithObject: true })

// Baixa a qualidade só o necessário para caber no orçamento de peso
let webp
for(let quality = 88; quality >= 50; quality -= 4)
{
    webp = await sharp(composed, { raw: { width: SIZE, height: SIZE, channels: info.channels } })
        .removeAlpha()
        .webp({ quality, effort: 6, smartSubsample: true })
        .toBuffer()

    if(webp.length <= 150_000)
    {
        console.log('qualidade', quality)
        break
    }
}

mkdirSync(path.dirname(output), { recursive: true })
writeFileSync(output, webp)
console.log(output, `${(webp.length / 1000).toFixed(1)} kB`)
