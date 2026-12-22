// Gera static/areas/areas-compressed.glb e static/respawns/respawnsReferences-compressed.glb
// a partir dos modelos originais sem compressão (que não ficam no repositório).
// Uso: node scripts/build-areas.mjs <pasta static do folio-2025>
import path from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { draco, prune } from '@gltf-transform/functions'
import draco3d from 'draco3dgltf'
import sharp from 'sharp'

const source = process.argv[2]
const target = path.resolve(import.meta.dirname, '../static')

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'draco3d.encoder': await draco3d.createEncoderModule(),
    'draco3d.decoder': await draco3d.createDecoderModule(),
})

const compression = {
    method: 'edgebreaker',
    quantizationVolume: 'mesh',
    quantizePosition: 12,
    quantizeNormal: 6,
    quantizeTexcoord: 6,
    quantizeColor: 2,
    quantizeGeneric: 2,
}

// Matrizes 4x4 em ordem de coluna, como no glTF
const applyMatrix = (m, [ x, y, z ]) => [ 0, 1, 2 ].map(i => m[i] * x + m[i + 4] * y + m[i + 8] * z + m[i + 12])
const multiplyMatrices = (a, b) => [ 0, 4, 8, 12 ].flatMap(c => [ 0, 1, 2, 3 ].map(r => a[r] * b[c] + a[r + 4] * b[c + 1] + a[r + 8] * b[c + 2] + a[r + 12] * b[c + 3]))
// As áreas só têm deslocamento, sem giro nem escala
const invertMatrix = (m) => [ 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, - m[12], - m[13], - m[14], 1 ]

const disposeTree = (node) =>
{
    for(const child of node.listChildren())
        disposeTree(child)
    node.dispose()
}

/**
 * Remove de uma malha as peças soltas que cabem inteiras em uma caixa (coordenadas da área)
 */
const removeIslands = (area, { min, max }) =>
{
    const toArea = invertMatrix(area.getWorldMatrix())
    let removed = 0

    area.traverse((node) =>
    {
        const mesh = node.getMesh()
        if(!mesh)
            return

        const matrix = multiplyMatrices(toArea, node.getWorldMatrix())

        for(const primitive of mesh.listPrimitives())
        {
            const position = primitive.getAttribute('POSITION')
            const indices = primitive.getIndices()
            if(!indices)
                continue

            // Vértices na mesma posição pertencem à mesma peça
            const parents = Array.from({ length: position.getCount() }, (_, i) => i)
            const find = (i) => { while(parents[i] !== i) i = parents[i] = parents[parents[i]]; return i }
            const byPosition = new Map()
            const points = parents.map((_, i) =>
            {
                const point = position.getElement(i, [])
                const key = point.map(value => value.toFixed(4)).join()
                if(byPosition.has(key))
                    parents[find(i)] = find(byPosition.get(key))
                else
                    byPosition.set(key, i)
                return applyMatrix(matrix, point)
            })

            const array = indices.getArray()
            for(let i = 0; i < array.length; i += 3)
            {
                parents[find(array[i + 1])] = find(array[i])
                parents[find(array[i + 2])] = find(array[i])
            }

            const outside = new Set()
            points.forEach((point, i) =>
            {
                if(point.some((value, axis) => value < min[axis] || value > max[axis]))
                    outside.add(find(i))
            })

            const kept = []
            for(let i = 0; i < array.length; i += 3)
            {
                if(outside.has(find(array[i])))
                    kept.push(array[i], array[i + 1], array[i + 2])
                else
                    removed++
            }

            if(kept.length !== array.length)
                indices.setArray(new array.constructor(kept))
        }
    })

    return removed
}

const svg = (width, height, content) => sharp(Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${content}</svg>`
)).png().toBuffer()

const boardColor = '#463f35'
const star = (cx, cy, r, fill) =>
{
    const points = Array.from({ length: 10 }, (_, i) =>
    {
        const angle = - Math.PI / 2 + i * Math.PI / 5
        const radius = i % 2 ? r * 0.45 : r
        return `${(cx + Math.cos(angle) * radius).toFixed(1)},${(cy + Math.sin(angle) * radius).toFixed(1)}`
    })
    return `<polygon points="${points.join(' ')}" fill="${fill}"/>`
}
const board = (width, height, content) => svg(width, height, `<rect width="100%" height="100%" fill="${boardColor}"/>${content}`)
const text = (value, x, y, size, fill, width, family = 'Arial Black, Arial', anchor = 'middle') =>
    `<text x="${x}" y="${y}" font-family="${family}" font-weight="900" font-size="${size}" fill="${fill}" text-anchor="${anchor}" textLength="${width}" lengthAdjust="spacingAndGlyphs">${value}</text>`

/**
 * Áreas
 */
{
    const document = await io.read(path.join(source, 'areas/areas.glb'))
    const root = document.getRoot()
    const scene = root.listScenes()[0]

    const kept = [ 'achievements', 'bowling', 'career', 'circuit', 'cookie', 'landing', 'projects' ]
    for(const node of scene.listChildren())
    {
        if(!kept.some(name => node.getName().startsWith(name)))
            disposeTree(node)
    }

    // Placas de função/prêmios do portfólio original e letras (o jogo cria as novas)
    const removed = [ /^refAttributes/, /^refDistinctions/, /^refel\.003/, /^refLettersPhysicalDynamic/ ]
    for(const node of root.listNodes())
    {
        if(!node.isDisposed() && removed.some(pattern => pattern.test(node.getName())))
            disposeTree(node)
    }

    // Palavras em inglês esculpidas no circuito: o título vira só um marcador, o jogo escreve em português
    const title = root.listNodes().find(node => node.getName() === 'Text.002')
    title.setMesh(null)
    title.setName('refLeaderboardTitle')

    const circuit = scene.listChildren().find(node => node.getName().startsWith('circuit'))
    const resetWord = { min: [ - 2, - 2.49, 10.6 ], max: [ - 0.3, - 1.6, 13.4 ] }
    const removedTriangles = removeIslands(circuit, resetWord)
    if(removedTriangles === 0)
        throw new Error('A palavra RESET não foi encontrada no circuito')
    console.log('triângulos da palavra RESET removidos:', removedTriangles)

    // Sobras do currículo original na linha do tempo
    for(const material of root.listMaterials())
    {
        if(material.getName().startsWith('careerText'))
            material.setName('careerText')
    }
    for(const node of root.listNodes())
    {
        const { texture: _texture, size: _size, hasEnd: _hasEnd, ...extras } = node.getExtras()
        if(node.getName().startsWith('refLine'))
            node.setExtras(extras)
    }

    // Imagens com texto em inglês ou marcas
    const texture = (name) => root.listTextures().find(item => item.getName() === name)

    texture('circuitBrand').setImage(await board(512, 128,
        star(58, 64, 40, '#ffb95a') + text('BOAS FESTAS', 302, 81, 48, '#ffffff', 370)))
    texture('circuitLogoWebgl').setImage(await board(256, 128, text('2027', 128, 94, 86, '#ff7a63', 220)))
    texture('circuitLogoWebgpu').setImage(await board(128, 128,
        '<polygon points="64,26 94,68 78,68 104,102 24,102 50,68 34,68" fill="#7ce38b"/><rect x="56" y="102" width="16" height="14" fill="#c98b5a"/>' + star(64, 22, 13, '#ffd35a')))
    texture('circuitLogoThreejs').setImage(await board(128, 128,
        '<rect x="22" y="52" width="84" height="60" fill="#ff5a6e"/><rect x="16" y="38" width="96" height="20" fill="#ff7a8a"/><rect x="56" y="38" width="16" height="74" fill="#ffffff"/><path d="M64 38C40 8 22 30 64 38C106 30 88 8 64 38Z" fill="none" stroke="#ffffff" stroke-width="7"/>'))

    // Quadro de teclas: troca só as palavras; os ícones ficam onde estavam
    const labels = texture('blackboardLabels')
    const { width, height } = await sharp(labels.getImage()).metadata()
    const row = (value, index, textWidth, coverWidth) =>
        `<rect x="0" y="${index * 51}" width="${coverWidth}" height="${index === 4 ? 52 : 51}" fill="#000"/>` +
        text(value, 2, index * 51 + 40, 40, '#fff', textWidth, 'Bahnschrift, Arial Narrow, Arial', 'start')
    labels.setImage(await sharp(labels.getImage()).composite([ { input: await svg(width, height,
        row('PRÓX.', 0, 108, 122) + row('ANT.', 1, 76, 122) + row('ABRIR', 2, 108, 126) + row('SAIR', 3, 92, 126) + row('Rolar', 4, 112, 134)
    ) } ]).png().toBuffer())

    // Tapete do Portal: mesma flâmula, com 2027 no lugar da bigorna
    texture('projectsCarpet').setImage(await svg(314, 451, `
        <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff3a3a"/><stop offset="1" stop-color="#721551"/></linearGradient></defs>
        <rect width="100%" height="100%" fill="url(#g)"/>
        <g fill="none" stroke="#ffb95a"><path d="M22 22H292V310L157 418L22 310Z" stroke-width="10"/><path d="M40 40H274V302L157 394L40 302Z" stroke-width="5"/></g>
        ${text('2027', 157, 150, 80, '#ffb95a', 190)}${star(157, 250, 62, '#ffb95a')}`))

    for(const item of root.listTextures())
        item.setMimeType('image/png')

    // Os marcadores (pontos de interação e zonas) são nós vazios, e os shaders do jogo usam UVs que o arquivo parece não usar
    await document.transform(prune({ keepLeaves: true, keepExtras: true, keepAttributes: true }), draco(compression))
    await io.write(path.join(target, 'areas/areas-compressed.glb'), document)

    for(const name of [ 'circuitBrand', 'circuitLogoWebgl', 'circuitLogoWebgpu', 'circuitLogoThreejs', 'blackboardLabels', 'projectsCarpet' ])
    {
        if(process.argv[3])
            await sharp(texture(name).getImage()).toFile(path.join(process.argv[3], `${name}.png`))
    }
    console.log('areas:', scene.listChildren().map(node => node.getName()).join(', '))
    console.log('texturas:', root.listTextures().map(item => item.getName()).join(', '))
}

/**
 * Pontos de retorno: saem os das áreas removidas que ficam fora de caminho
 */
{
    const document = await io.read(path.join(source, 'respawns/respawnsReferences.glb'))
    const renames = { respawnOnlyFans: 'respawnClareira', respawnSocial: 'respawnTree', respawnAltar: 'respawnMirante', respawnLab: 'respawnCrossroads', respawnToilet: 'respawnIsland', respawnBehindTheScene: 'respawnLake' }
    for(const node of document.getRoot().listNodes())
    {
        const name = node.getName()
        if(name === 'respawnTest' || name === 'respawnTimeMachine')
            node.dispose()
        else if(renames[name])
            node.setName(renames[name])
    }
    await io.write(path.join(target, 'respawns/respawnsReferences-compressed.glb'), document)
    console.log('retornos:', document.getRoot().listNodes().map(node => node.getName()).join(', '))
}
