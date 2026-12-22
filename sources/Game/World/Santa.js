import * as THREE from 'three/webgpu'
import { float, Fn, positionGeometry, sin, texture, uniform, uv, vec2, vec3, vertexColor } from 'three/tsl'
import gsap from 'gsap'
import { Game } from '../Game.js'
import { MeshDefaultMaterial } from '../Materials/MeshDefaultMaterial.js'
import { createLegsGeometry, createReindeerGeometry, createSleighGeometry } from '../Geometries/santaGeometry.js'
import { clamp } from '../utilities/maths.js'
import { natal } from '../../data/textos.js'

const BANNER_WIDTH = 6.4
const BANNER_HEIGHT = 1.35
const BANNER_OFFSET = 2.1 // Distância do trenó até o mastro
const BANNER_FONT = '700 170px "Amatic SC"'
const PASSES_COUNT = 3
const PASS_DURATION = 6.5
const TREE_CLEARANCE = 3

// Papai Noel que cruza a tela com o trenó, as renas e uma faixa.
// O grupo gira junto com a câmera: nele, +x é a direita da tela e +z vem na direção de quem joga.
export class Santa
{
    constructor()
    {
        this.game = Game.getInstance()

        this.isFlying = false
        this.direction = 1

        this.group = new THREE.Group()
        this.group.visible = false
        this.game.scene.add(this.group)

        this.setSounds()
        this.setSleigh()
        this.setBanner()

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 10)
    }

    setSounds()
    {
        this.bells = this.game.audio.register({
            path: 'sounds/jingleBells/Mountain Audio - Christmas Bells.mp3',
            autoplay: false,
            loop: true,
            volume: 0
        })
    }

    setSleigh()
    {
        const material = new MeshDefaultMaterial({
            colorNode: vertexColor().rgb,
            hasWater: false,
            hasLightBounce: false
        })

        const addMesh = (geometry, parent) =>
        {
            const mesh = new THREE.Mesh(geometry, material)
            mesh.castShadow = true
            mesh.frustumCulled = false
            parent.add(mesh)
            return mesh
        }

        this.sleigh = new THREE.Group()
        this.group.add(this.sleigh)
        addMesh(createSleighGeometry(BANNER_HEIGHT), this.sleigh)

        const legsGeometry = createLegsGeometry()
        const leaderGeometry = createReindeerGeometry(true)
        const reindeerGeometry = createReindeerGeometry(false)

        this.reindeers = [ [ 4, 0 ], [ 2.4, - 0.42 ], [ 2.4, 0.42 ] ].map(([ x, z ], i) =>
        {
            const body = addMesh(i === 0 ? leaderGeometry : reindeerGeometry, this.sleigh)
            body.position.set(x, 0, z)

            const legs = [ 0.36, - 0.36 ].map((legX) =>
            {
                const pair = addMesh(legsGeometry, body)
                pair.position.set(legX, 0.65, 0)
                return pair
            })

            return { body, legs, phase: i * 1.3 }
        })
    }

    setBanner()
    {
        const canvas = document.createElement('canvas')
        canvas.width = 1024
        canvas.height = Math.round(canvas.width * BANNER_HEIGHT / BANNER_WIDTH)

        const bannerTexture = new THREE.CanvasTexture(canvas)
        bannerTexture.colorSpace = THREE.SRGBColorSpace
        this.drawBanner(canvas)

        // Redesenha quando a fonte chegar
        document.fonts.load(BANNER_FONT).then(() =>
        {
            this.drawBanner(canvas)
            bannerTexture.needsUpdate = true
        })

        this.bannerDirection = uniform(1)

        const material = new MeshDefaultMaterial({
            colorNode: texture(bannerTexture, vec2(uv().x, uv().y)).rgb,
            side: THREE.DoubleSide,
            hasWater: false,
            hasLightBounce: false,
            hasCoreShadows: false,
            hasDropShadows: false
        })

        // Balança mais longe do mastro, que fica do lado do trenó
        material.positionNode = Fn(() =>
        {
            const fromPole = float(0.5).sub(positionGeometry.x.div(BANNER_WIDTH).mul(this.bannerDirection))
            const wave = sin(fromPole.mul(9).sub(this.game.ticker.elapsedScaledUniform.mul(7)))
            const amplitude = fromPole.smoothstep(0, 0.5)

            return positionGeometry.add(vec3(0, wave.mul(amplitude).mul(0.09), wave.mul(amplitude).mul(0.2)))
        })()

        this.banner = new THREE.Mesh(new THREE.PlaneGeometry(BANNER_WIDTH, BANNER_HEIGHT, 32, 1), material)
        this.banner.castShadow = true
        this.banner.frustumCulled = false
        this.group.add(this.banner)
    }

    drawBanner(canvas)
    {
        const context = canvas.getContext('2d')
        const { width, height } = canvas
        context.fillStyle = '#fff4ea'
        context.fillRect(0, 0, width, height)

        // Listras de bengala doce nas bordas de cima e de baixo
        const border = 22
        context.fillStyle = '#d6203a'
        for(let x = - 40; x < width + 40; x += 56)
        {
            for(const y of [ 0, height - border ])
            {
                context.beginPath()
                context.moveTo(x, y + border)
                context.lineTo(x + 28, y + border)
                context.lineTo(x + 44, y)
                context.lineTo(x + 16, y)
                context.fill()
            }
        }

        context.font = BANNER_FONT
        context.letterSpacing = '20px'
        context.textAlign = 'center'
        context.textBaseline = 'middle'
        context.fillText(natal.faixa, width / 2, height / 2 + 8, width - 80)
    }

    // Várias passadas, uma para cada lado. Devolve false se ele já estiver no ar.
    fly(onComplete = null)
    {
        if(this.isFlying)
            return false

        this.isFlying = true
        this.bells.play()
        gsap.to(this.bells, { volume: 0.5, duration: 1, overwrite: true })

        this.pass(0, () =>
        {
            this.isFlying = false
            this.group.visible = false
            gsap.to(this.bells, { volume: 0, duration: 1.5, overwrite: true, onComplete: () => { this.bells.howl.stop() } })
            onComplete?.()
        })

        return true
    }

    pass(index, onComplete)
    {
        this.direction = index % 2 ? - 1 : 1

        const { anchor, height, depth, halfWidth, scale } = this.getPath()
        const trainLength = (BANNER_OFFSET + BANNER_WIDTH) * scale
        const start = - (halfWidth + 5.5 * scale)
        const end = halfWidth + trainLength

        this.group.position.copy(anchor)
        this.group.rotation.y = this.game.view.spherical.theta
        this.group.scale.setScalar(scale)

        this.path = { height, depth, travel: start * this.direction }
        this.bannerDirection.value = this.direction

        this.sleigh.rotation.y = this.direction > 0 ? 0 : Math.PI
        this.banner.position.x = 0
        this.place()
        this.group.visible = true

        gsap.to(this.path, {
            travel: end * this.direction,
            duration: PASS_DURATION,
            ease: 'none',
            onComplete: () =>
            {
                if(index + 1 < PASSES_COUNT)
                    this.pass(index + 1, onComplete)
                else
                    onComplete()
            }
        })
    }

    // Escolhe altura e profundidade para o trenó aparecer na metade de cima da tela sem atravessar a árvore
    getPath()
    {
        const { spherical, camera } = this.game.view
        const radius = spherical.radius.current
        const anchor = new THREE.Vector3(this.game.player.position.x, 0, this.game.player.position.z)

        const { position: treePosition } = this.game.world.christmas.tree
        const treeDepth = (treePosition.x - anchor.x) * Math.sin(spherical.theta) + (treePosition.z - anchor.z) * Math.cos(spherical.theta)
        const depth = clamp(treeDepth < 0.5 ? treeDepth + TREE_CLEARANCE : treeDepth - TREE_CLEARANCE, - 3, 4)

        const halfFov = THREE.MathUtils.degToRad(camera.fov / 2)
        const angle = Math.PI / 2 - spherical.phi - halfFov * 0.45
        const height = clamp(radius * Math.cos(spherical.phi) - (radius * Math.sin(spherical.phi) - depth) * Math.tan(angle), 2.6, 6)

        // Em tela estreita o conjunto encolhe, para a faixa caber
        const halfWidth = radius * Math.tan(halfFov) * camera.aspect
        const scale = clamp(halfWidth / 5, 0.6, 1)

        return { anchor, height, depth, halfWidth, scale }
    }

    place()
    {
        const { travel, height, depth } = this.path
        const scale = this.group.scale.x
        const time = this.game.ticker.elapsedScaled

        const x = travel / scale
        const y = height / scale + Math.sin(time * 1.8) * 0.2
        const z = depth / scale

        this.sleigh.position.set(x, y, z)
        this.sleigh.rotation.z = Math.cos(time * 1.8) * 0.04
        this.banner.position.set(x - (BANNER_OFFSET + BANNER_WIDTH / 2) * this.direction, y + 0.75, z)
    }

    update()
    {
        if(!this.isFlying)
            return

        this.place()

        const time = this.game.ticker.elapsedScaled
        for(const { body, legs, phase } of this.reindeers)
        {
            const gallop = time * 9 + phase
            body.position.y = Math.sin(gallop) * 0.07
            legs[0].rotation.z = Math.sin(gallop) * 0.7 + 0.2
            legs[1].rotation.z = Math.sin(gallop + 2.2) * 0.7 - 0.2
        }
    }
}
