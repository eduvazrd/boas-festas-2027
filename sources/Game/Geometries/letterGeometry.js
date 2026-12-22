import * as THREE from 'three/webgpu'

// Contornos em uma caixa de 1 x 1.3. O segundo contorno, quando existe, é o furo da letra.
const OUTLINES = {
    E: [ [ [0,0],[1,0],[1,.28],[.32,.28],[.32,.51],[.9,.51],[.9,.79],[.32,.79],[.32,1.02],[1,1.02],[1,1.3],[0,1.3] ] ],
    D: [ [ [0,0],[.65,0],[1,.35],[1,.95],[.65,1.3],[0,1.3] ], [ [.32,.28],[.32,1.02],[.53,1.02],[.68,.85],[.68,.45],[.53,.28] ] ],
    U: [ [ [0,1.3],[0,.3],[.3,0],[.7,0],[1,.3],[1,1.3],[.68,1.3],[.68,.42],[.58,.3],[.42,.3],[.32,.42],[.32,1.3] ] ],
    V: [ [ [0,1.3],[.34,0],[.66,0],[1,1.3],[.67,1.3],[.5,.55],[.33,1.3] ] ],
    A: [ [ [0,0],[.34,1.3],[.66,1.3],[1,0],[.68,0],[.62,.26],[.38,.26],[.32,0] ], [ [.44,.52],[.5,.8],[.56,.52] ] ],
    Z: [ [ [0,0],[1,0],[1,.28],[.42,.28],[1,1.02],[1,1.3],[0,1.3],[0,1.02],[.58,1.02],[0,.28] ] ],
}

const BEVEL = 0.05

export const createLetterGeometry = (letter, scale = 1, depth = 0.45) =>
{
    const toPoints = (outline) => outline.map(([ x, y ]) => new THREE.Vector2(x * scale, y * scale))
    const [ outline, hole ] = OUTLINES[letter]

    const shape = new THREE.Shape(toPoints(outline))
    if(hole)
        shape.holes.push(new THREE.Path(toPoints(hole)))

    const geometry = new THREE.ExtrudeGeometry(shape, {
        depth: depth - BEVEL * 2,
        bevelEnabled: true,
        bevelThickness: BEVEL,
        bevelSize: BEVEL,
        bevelOffset: - BEVEL,
        bevelSegments: 2
    })
    geometry.center()

    return geometry
}
