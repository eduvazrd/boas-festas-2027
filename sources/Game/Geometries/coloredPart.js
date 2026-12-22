import * as THREE from 'three/webgpu'

// Prepara uma forma simples para ser unida a outras: aplica posição e pinta todos os vértices de uma cor.
// Assim um objeto inteiro usa uma única malha e um único material.
export const coloredPart = (geometry, hex, [ x, y, z ], { rotation = [ 0, 0, 0 ], scale = [ 1, 1, 1 ], intensity = 1 } = {}) =>
{
    const result = geometry.index ? geometry.toNonIndexed() : geometry
    const matrix = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
        new THREE.Vector3(...scale)
    )
    result.applyMatrix4(matrix)
    result.deleteAttribute('uv')

    const color = new THREE.Color(hex).multiplyScalar(intensity)
    const count = result.attributes.position.count
    const colors = new Float32Array(count * 3)
    for(let i = 0; i < count; i++)
        color.toArray(colors, i * 3)
    result.setAttribute('color', new THREE.BufferAttribute(colors, 3))

    return result
}
