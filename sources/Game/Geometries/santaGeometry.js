import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Tudo montado com formas simples e cor por vértice: um único material e nenhum arquivo a mais para baixar.
// A frente é +x, e a unidade é o metro.

const COLORS = {
    red: '#d6203a',
    darkRed: '#8f1230',
    gold: '#ffb52e',
    white: '#fff4ea',
    skin: '#f2b08a',
    black: '#2a2230',
    fur: '#9a5a35',
    darkFur: '#5f3524',
    sack: '#a8713d',
    green: '#2f9e5b',
}

const part = (geometry, colorName, [ x, y, z ], { rotation = [ 0, 0, 0 ], scale = [ 1, 1, 1 ], intensity = 1 } = {}) =>
{
    const result = geometry.index ? geometry.toNonIndexed() : geometry
    const matrix = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
        new THREE.Vector3(...scale)
    )
    result.applyMatrix4(matrix)
    result.deleteAttribute('uv')

    const color = new THREE.Color(COLORS[colorName]).multiplyScalar(intensity)
    const count = result.attributes.position.count
    const colors = new Float32Array(count * 3)
    for(let i = 0; i < count; i++)
        color.toArray(colors, i * 3)
    result.setAttribute('color', new THREE.BufferAttribute(colors, 3))

    return result
}

const box = (width, height, depth) => new THREE.BoxGeometry(width, height, depth)
const ball = (radius) => new THREE.IcosahedronGeometry(radius, 1)

export const createSleighGeometry = (bannerHeight) =>
{
    const parts = [
        // Trenó
        part(box(1.7, 0.42, 0.9), 'red', [ 0, 0.42, 0 ]),
        part(box(0.22, 0.75, 0.9), 'red', [ - 0.85, 0.72, 0 ], { rotation: [ 0, 0, 0.2 ] }),
        part(box(0.2, 0.5, 0.9), 'red', [ 0.88, 0.62, 0 ], { rotation: [ 0, 0, - 0.35 ] }),
        part(box(1.72, 0.08, 0.96), 'gold', [ 0, 0.64, 0 ]),
        part(box(0.26, 0.09, 0.96), 'gold', [ - 0.93, 1.1, 0 ], { rotation: [ 0, 0, 0.2 ] }),
        part(box(0.24, 0.09, 0.96), 'gold', [ 0.97, 0.87, 0 ], { rotation: [ 0, 0, - 0.35 ] }),

        // Papai Noel
        part(ball(0.4), 'red', [ 0.12, 0.98, 0 ], { scale: [ 0.95, 1.1, 1 ] }),
        part(new THREE.CylinderGeometry(0.4, 0.4, 0.1, 12), 'black', [ 0.12, 0.88, 0 ]),
        part(box(0.06, 0.12, 0.14), 'gold', [ 0.53, 0.88, 0 ]),
        part(ball(0.24), 'skin', [ 0.17, 1.56, 0 ]),
        part(ball(0.23), 'white', [ 0.3, 1.42, 0 ], { scale: [ 0.75, 1.15, 1.05 ] }),
        part(ball(0.055), 'skin', [ 0.42, 1.58, 0 ]),
        part(new THREE.CylinderGeometry(0.27, 0.27, 0.11, 12), 'white', [ 0.13, 1.7, 0 ], { rotation: [ 0, 0, 0.15 ] }),
        part(new THREE.ConeGeometry(0.23, 0.5, 10), 'red', [ 0.05, 1.95, 0 ], { rotation: [ 0, 0, 0.45 ] }),
        part(ball(0.09), 'white', [ - 0.09, 2.18, 0 ]),

        // Saco de presentes
        part(ball(0.42), 'sack', [ - 0.5, 0.98, 0 ], { scale: [ 0.9, 1.1, 1 ] }),
        part(box(0.26, 0.26, 0.26), 'green', [ - 0.5, 1.44, 0.14 ], { rotation: [ 0.3, 0.4, 0.2 ] }),
        part(box(0.22, 0.22, 0.22), 'gold', [ - 0.45, 1.42, - 0.2 ], { rotation: [ 0.2, 0.9, 0.4 ] }),

        // Mastro e cordas da faixa
        part(box(0.07, bannerHeight + 0.2, 0.07), 'gold', [ - 2.1, 0.75, 0 ]),
        part(box(1.35, 0.035, 0.035), 'black', [ - 1.45, 1.1, 0 ], { rotation: [ 0, 0, - 0.35 ] }),
        part(box(1.3, 0.035, 0.035), 'black', [ - 1.45, 0.33, 0 ], { rotation: [ 0, 0, 0.3 ] }),
    ]

    for(const side of [ - 1, 1 ])
    {
        parts.push(
            // Esquis
            part(box(2.1, 0.07, 0.08), 'gold', [ 0, 0, side * 0.38 ]),
            part(box(0.42, 0.07, 0.08), 'gold', [ 1.18, 0.14, side * 0.38 ], { rotation: [ 0, 0, 0.75 ] }),
            part(box(0.07, 0.24, 0.07), 'gold', [ - 0.55, 0.12, side * 0.38 ]),
            part(box(0.07, 0.24, 0.07), 'gold', [ 0.55, 0.12, side * 0.38 ]),

            // Braços e luvas
            part(box(0.5, 0.17, 0.17), 'red', [ 0.42, 1.12, side * 0.34 ], { rotation: [ 0, side * 0.25, - 0.15 ] }),
            part(ball(0.12), 'black', [ 0.7, 1.08, side * 0.28 ]),

            // Rédeas até a rena da frente
            part(box(3.6, 0.035, 0.035), 'black', [ 2.5, 1, side * 0.28 ], { rotation: [ 0, 0, - 0.02 ] }),
        )
    }

    return mergeGeometries(parts)
}

export const createReindeerGeometry = (isLeader) =>
{
    const parts = [
        part(box(0.95, 0.4, 0.34), 'fur', [ 0, 0.78, 0 ]),
        part(box(0.14, 0.46, 0.38), 'darkRed', [ 0.12, 0.78, 0 ]),
        part(box(0.24, 0.55, 0.22), 'fur', [ 0.5, 1.08, 0 ], { rotation: [ 0, 0, - 0.5 ] }),
        part(box(0.42, 0.26, 0.26), 'fur', [ 0.75, 1.36, 0 ], { rotation: [ 0, 0, - 0.12 ] }),
        part(ball(0.12), 'white', [ - 0.52, 0.92, 0 ]),
        part(ball(isLeader ? 0.12 : 0.07), isLeader ? 'red' : 'black', [ 0.99, 1.35, 0 ], { intensity: isLeader ? 4 : 1 }),
    ]

    for(const side of [ - 1, 1 ])
    {
        parts.push(
            part(box(0.06, 0.12, 0.16), 'fur', [ 0.6, 1.5, side * 0.2 ], { rotation: [ side * 0.4, 0, 0 ] }),
            part(box(0.06, 0.5, 0.06), 'darkFur', [ 0.6, 1.72, side * 0.15 ], { rotation: [ side * 0.35, 0, 0.25 ] }),
            part(box(0.06, 0.26, 0.06), 'darkFur', [ 0.66, 1.84, side * 0.18 ], { rotation: [ side * 0.35, 0, - 0.8 ] }),
            part(box(0.05, 0.22, 0.05), 'darkFur', [ 0.5, 1.98, side * 0.26 ], { rotation: [ side * 0.9, 0, 0.2 ] }),
        )
    }

    return mergeGeometries(parts)
}

// Par de pernas com a origem no quadril, para poder balançar
export const createLegsGeometry = () => mergeGeometries([ - 1, 1 ].flatMap(side => [
    part(box(0.1, 0.55, 0.1), 'fur', [ 0, - 0.27, side * 0.11 ]),
    part(box(0.13, 0.11, 0.13), 'black', [ 0, - 0.58, side * 0.11 ]),
]))
