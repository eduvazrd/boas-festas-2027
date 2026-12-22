import * as THREE from 'three/webgpu'
import { Fn, instancedArray, uniform, vec3, vec4 } from 'three/tsl'
import gsap from 'gsap'
import { Game } from '../Game.js'
import { Menu } from '../Menu.js'
import { Modals } from '../Modals.js'
import { showMessage } from '../utilities/messages.js'
import { final } from '../../data/textos.js'

export class Fireworks
{
    constructor()
    {
        this.game = Game.getInstance()

        this.isRunning = false
        this.poolSize = 5
        this.particlesCount = 120
        this.startDelay = 1.2
        this.burstsCount = 18
        this.burstsInterval = 0.5
        this.burstDuration = 1.8
        this.next = 0

        this.setColors()
        this.setPool()
    }

    setColors()
    {
        const intensity = 1.8

        this.colors = [ '#ffc93c', '#ff3b30', '#35e06a', '#3d7bff', '#ff5fb8' ].map((hex) =>
        {
            const color = new THREE.Color(hex)

            // Mesma luminância para todas: sem isso o azul e o vermelho não chegam ao limiar do bloom
            const luminance = color.r * 0.2126 + color.g * 0.7152 + color.b * 0.0722
            return color.multiplyScalar(Math.min(intensity / luminance, 2.4)) // O teto evita que vermelho e azul virem branco
        })
    }

    setPool()
    {
        const directions = new Float32Array(this.particlesCount * 3)
        const sizes = new Float32Array(this.particlesCount)
        const goldenAngle = Math.PI * (3 - Math.sqrt(5))

        // Espiral de Fibonacci: cobre a esfera sem aglomerados
        for(let i = 0; i < this.particlesCount; i++)
        {
            const y = 1 - (i + 0.5) / this.particlesCount * 2
            const ringRadius = Math.sqrt(1 - y * y)
            const speed = 0.7 + Math.random() * 0.3

            directions[i * 3 + 0] = Math.cos(goldenAngle * i) * ringRadius * speed
            directions[i * 3 + 1] = y * speed
            directions[i * 3 + 2] = Math.sin(goldenAngle * i) * ringRadius * speed

            sizes[i] = 0.14 + Math.random() * 0.14
        }

        const directionAttribute = instancedArray(directions, 'vec3').toAttribute()
        const sizeAttribute = instancedArray(sizes, 'float').toAttribute()
        const geometry = new THREE.CircleGeometry(0.5, 8)

        this.pool = []

        for(let i = 0; i < this.poolSize; i++)
        {
            const burst = {}
            burst.progress = uniform(0)
            burst.radius = uniform(3)
            burst.color = uniform(new THREE.Color())

            const material = new THREE.SpriteNodeMaterial()
            material.outputNode = vec4(burst.color, 1)

            material.positionNode = Fn(() =>
            {
                // Saída rápida com desaceleração, mais a queda
                const expansion = burst.progress.oneMinus().pow(3).oneMinus()
                const fall = burst.progress.pow(2).mul(1.5)

                return directionAttribute.mul(expansion).mul(burst.radius).sub(vec3(0, fall, 0))
            })()

            material.scaleNode = Fn(() =>
            {
                return sizeAttribute.mul(burst.progress.remapClamp(0.45, 1, 1, 0))
            })()

            burst.mesh = new THREE.Mesh(geometry, material)
            burst.mesh.count = this.particlesCount
            burst.mesh.visible = false
            burst.mesh.frustumCulled = false
            this.game.scene.add(burst.mesh)

            this.pool.push(burst)
        }
    }

    launch()
    {
        if(this.isRunning)
            return

        this.isRunning = true

        // Anoitece durante o show, para as cores aparecerem
        this.game.dayCycles.override.start(this.game.dayCycles.presets.night, 1.5)

        for(let i = 0; i < this.burstsCount; i++)
            gsap.delayedCall(this.startDelay + i * this.burstsInterval, () => { this.explode() })

        gsap.delayedCall(this.startDelay + 1, () =>
        {
            this.game.achievements.setProgress('fireworks', 1)
        })

        gsap.delayedCall(this.startDelay + (this.burstsCount - 1) * this.burstsInterval + this.burstDuration, () =>
        {
            this.finish()
        })
    }

    getBurstPosition()
    {
        const { spherical, camera } = this.game.view
        const height = 4 + Math.random() * 3

        // A câmera olha de cima: um ponto alto exatamente sobre o jogador sairia pelo topo da tela.
        // Sorteia o lugar na metade de cima da tela e calcula o quanto puxar a explosão para a câmera.
        const halfFov = THREE.MathUtils.degToRad(camera.fov / 2)
        const angle = Math.PI / 2 - spherical.phi - Math.random() * halfFov * 0.65
        const cameraHeight = spherical.radius.current * Math.cos(spherical.phi)
        const cameraDistance = spherical.radius.current * Math.sin(spherical.phi)
        const forward = cameraDistance - (cameraHeight - height) / Math.tan(angle)

        const halfWidth = spherical.radius.current * Math.tan(halfFov) * camera.aspect
        const side = (Math.random() * 2 - 1) * Math.min(halfWidth * 0.7, 7)

        const sin = Math.sin(spherical.theta)
        const cos = Math.cos(spherical.theta)

        return new THREE.Vector3(
            this.game.player.position.x + sin * forward + cos * side,
            height,
            this.game.player.position.z + cos * forward - sin * side
        )
    }

    explode()
    {
        const burst = this.pool[this.next % this.poolSize]
        const color = this.colors[this.next % this.colors.length]
        this.next++

        const position = this.getBurstPosition()

        burst.mesh.position.copy(position)
        burst.mesh.rotation.y = Math.random() * Math.PI * 2
        burst.mesh.visible = true
        burst.radius.value = 2.8 + Math.random() * 1.6
        burst.color.value.copy(color)

        gsap.fromTo(burst.progress, { value: 0 }, { value: 1, duration: this.burstDuration, ease: 'none', overwrite: true, onComplete: () =>
        {
            burst.mesh.visible = false
        } })

        const sounds = this.game.world.explosiveCrates?.sounds?.explosions
        if(sounds?.length)
            sounds[Math.floor(Math.random() * sounds.length)].play(position)
    }

    finish()
    {
        // Não passa por cima de um menu ou modal aberto
        if(this.game.menu.state !== Menu.CLOSED || this.game.modals.state !== Modals.CLOSED)
        {
            gsap.delayedCall(0.5, () => { this.finish() })
            return
        }

        this.isRunning = false
        this.game.dayCycles.override.end(6)
        showMessage(final)
    }
}
