import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { coloredPart as part } from './coloredPart.js'

const BLACK = '#1d1a26'
const DARK = '#2d2938'
const METAL = '#6c6a7c'
const CHROME = '#c9ccd6'
const RUG = '#1fa53a'

const box = (width, height, depth) => new THREE.BoxGeometry(width, height, depth)

const tracePath = (path, width, height, radius) =>
{
    const x = width / 2
    const y = height / 2
    path.moveTo(- x + radius, - y)
    path.lineTo(x - radius, - y)
    path.absarc(x - radius, - y + radius, radius, - Math.PI / 2, 0)
    path.lineTo(x, y - radius)
    path.absarc(x - radius, y - radius, radius, 0, Math.PI / 2)
    path.lineTo(- x + radius, y)
    path.absarc(- x + radius, y - radius, radius, Math.PI / 2, Math.PI)
    path.lineTo(- x, - y + radius)
    path.absarc(- x + radius, - y + radius, radius, Math.PI, Math.PI * 1.5)
    return path
}

// Moldura retangular de cantos redondos, com a frente em +z
const createFrame = (width, height, thickness, radius, depth) =>
{
    const shape = tracePath(new THREE.Shape(), width, height, radius)
    shape.holes.push(tracePath(new THREE.Path(), width - thickness * 2, height - thickness * 2, Math.max(radius - thickness, 0.05)))
    return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 5 })
}

// Tudo no espaço do quiosque: +x é a direita de quem olha de frente e +z é a frente
export const createKioskGeometry = (basin) => mergeGeometries([
    // Tapete e base
    part(box(7, 0.05, 5), RUG, [ 0, 0.04, 0.9 ]),
    part(box(6.2, 0.18, 1.9), BLACK, [ 0, 0.1, - 0.5 ]),

    // Nicho central
    part(createFrame(2.7, 3.1, 0.26, 0.45, 1.5), BLACK, [ 0.2, 1.72, - 1.2 ]),
    part(box(2.5, 2.9, 0.12), DARK, [ 0.2, 1.72, - 1.2 ]),

    // Parede da esquerda e colunas
    part(box(0.16, 3.3, 0.16), BLACK, [ - 2.95, 1.75, - 1.2 ]),
    part(box(0.16, 3.3, 0.16), BLACK, [ 2.95, 1.75, - 1.2 ]),
    part(box(1.8, 3.2, 0.06), DARK, [ - 2.05, 1.7, - 1.28 ]),
    part(box(1.4, 3.2, 0.06), DARK, [ 2.25, 1.7, - 1.28 ]),

    // Letreiro
    part(box(6.3, 0.95, 1.1), BLACK, [ 0, 3.8, - 0.75 ]),
    part(box(1.5, 0.65, 0.08), DARK, [ - 2.35, 3.85, - 0.18 ]),
    part(box(1.5, 0.65, 0.08), DARK, [ 2.35, 3.85, - 0.18 ]),

    // Torneira
    part(box(0.5, 0.3, 0.5), METAL, [ basin.x, 2.5, - 0.75 ]),
    part(new THREE.CylinderGeometry(0.11, 0.11, 1.9, 10), CHROME, [ basin.x, 2.5, 0.25 ], { rotation: [ Math.PI / 2, 0, 0 ] }),
    part(new THREE.CylinderGeometry(0.13, 0.17, 0.45, 10), CHROME, [ basin.x, 2.33, basin.z - 0.1 ]),
    part(box(0.1, 0.4, 0.1), METAL, [ basin.x, 2.77, basin.z - 0.25 ]),
    part(new THREE.IcosahedronGeometry(0.13, 1), '#5fe02a', [ basin.x, 3, basin.z - 0.25 ]),

    // Bacia: pé, fundo e aro
    part(box(basin.halfWidth * 2 - 0.3, basin.floor - 0.1, basin.halfDepth * 2 - 0.3), BLACK, [ basin.x, (basin.floor - 0.1) / 2 + 0.05, basin.z ]),
    part(box(basin.halfWidth * 2 + 0.16, 0.12, basin.halfDepth * 2 + 0.16), METAL, [ basin.x, basin.floor - 0.06, basin.z ]),
    ...[ - 1, 1 ].flatMap(side => [
        part(box(basin.halfWidth * 2 + 0.16, 0.09, 0.09), CHROME, [ basin.x, basin.rim, basin.z + side * (basin.halfDepth + 0.04) ]),
        part(box(0.09, 0.09, basin.halfDepth * 2 + 0.16), CHROME, [ basin.x + side * (basin.halfWidth + 0.04), basin.rim, basin.z ]),
        ...[ - 1, 1 ].map(end => part(box(0.09, basin.rim - basin.floor, 0.09), CHROME, [ basin.x + side * (basin.halfWidth + 0.04), (basin.rim + basin.floor) / 2, basin.z + end * (basin.halfDepth + 0.04) ])),
    ]),

    // Caixote das latinhas
    part(box(1.35, 0.7, 0.9), DARK, [ 2.5, 0.5, 0.35 ]),
    part(box(1.4, 0.08, 0.95), METAL, [ 2.5, 0.85, 0.35 ]),
])

// Tubos de luz: brilham sozinhos, então ficam em uma malha separada
export const createNeonGeometry = () => mergeGeometries([
    createFrame(2.78, 3.18, 0.09, 0.47, 0.08).toNonIndexed().translate(0.2, 1.72, 0.3),
    box(0.08, 3, 0.08).toNonIndexed().translate(- 2.75, 1.75, - 1.18),
    box(0.08, 3, 0.08).toNonIndexed().translate(- 1.35, 1.75, - 1.18),
    box(1.4, 0.08, 0.08).toNonIndexed().translate(- 2.05, 3, - 1.18),
    box(1.4, 0.08, 0.08).toNonIndexed().translate(- 2.05, 2.2, - 1.18),
    box(6.3, 0.05, 0.05).toNonIndexed().translate(0, 3.34, - 0.2),
])

export const createCanCapsGeometry = (radius, height) => mergeGeometries([ - 1, 1 ].flatMap(side => [
    part(new THREE.CylinderGeometry(radius * (side > 0 ? 0.86 : 1), radius * (side > 0 ? 1 : 0.86), height * 0.05, 16), CHROME, [ 0, side * height * 0.475, 0 ]),
]))
