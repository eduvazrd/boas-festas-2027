import * as THREE from 'three/webgpu'
import { Fn, hash, instanceIndex, positionLocal, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'
import gsap from 'gsap'
import { Game } from '../Game.js'
import { Bubble } from './Bubble.js'
import { agradecimentos } from '../../data/textos.js'
import { THANK_POSITIONS } from '../../data/posicoes.js'

// Luzes espalhadas pelo mapa: ao chegar perto, cada uma mostra um agradecimento
export class ThankLights
{
    constructor()
    {
        this.game = Game.getInstance()
        this.minDistance = 3
        this.current = null
        this.bubble = new Bubble()

        this.items = agradecimentos.map((text, i) => (
        {
            id: i,
            text,
            position: new THREE.Vector3(THANK_POSITIONS[i].x, 1, THANK_POSITIONS[i].z)
        }))

        // Das mais distantes da câmera para as mais próximas, para a transparência compor certo
        this.items.sort((a, b) => (a.position.x + a.position.z) - (b.position.x + b.position.z))

        this.setSounds()
        this.setFlames()

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 10)
    }

    setSounds()
    {
        this.sounds = {}

        this.sounds.ignite = this.game.audio.register({
            path: 'sounds/fire/ignite-1.mp3',
            autoplay: false,
            loop: false,
            volume: 0.4,
            antiSpam: 0.1
        })

        this.sounds.flicker = this.game.audio.register({
            path: 'sounds/fire/Cloth_Movement_Hung_Clothes_Blowing_in_Wind_ODY-1520-031.mp3',
            autoplay: true,
            loop: true,
            volume: 0.5,
            positions: new THREE.Vector3(),
            distanceFade: 10
        })
    }

    setFlames()
    {
        const reveal = uniform(0)
        gsap.to(reveal, { value: 1, duration: 1.5 })

        const geometry = new THREE.PlaneGeometry(2.4, 4.4, 1, 16)
        geometry.rotateY(Math.PI * 0.25)

        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
        material.positionNode = Fn(() =>
        {
            const newPosition = positionLocal.toVar()

            const random = hash(instanceIndex)
            const noiseStrength = uv().y.remapClamp(0.25, 1, 0, 1).mul(0.6)
            const noiseUv = vec2(random, uv().y.mul(0.5).sub(this.game.ticker.elapsedScaledUniform.mul(0.1)))
            const noise = texture(this.game.noises.perlin, noiseUv).r.sub(0.5).mul(noiseStrength)
            newPosition.x.addAssign(noise)

            return newPosition
        })()

        material.outputNode = Fn(() =>
        {
            const baseUv = vec2(uv().x, uv().y.oneMinus())
            const mask = texture(this.game.resources.whisperFlameTexture, baseUv).r.sub(reveal.oneMinus())
            const flameColor = texture(this.game.materials.gradientTexture, vec2(0, mask))
            const alpha = smoothstep(0.05, 0.3, mask)

            return vec4(vec3(flameColor.mul(2)), alpha.mul(reveal))
        })()

        this.flames = new THREE.InstancedMesh(geometry, material, this.items.length)
        this.flames.renderOrder = 3
        this.flames.frustumCulled = false
        this.flames.position.y = 0.7

        const matrix = new THREE.Matrix4()
        this.items.forEach((item, i) => this.flames.setMatrixAt(i, matrix.setPosition(item.position)))

        this.game.scene.add(this.flames)
    }

    update()
    {
        let closest = null
        let closestDistance = Infinity

        for(const item of this.items)
        {
            const distance = this.game.player.position.distanceTo(item.position)

            if(distance < closestDistance)
            {
                closestDistance = distance
                closest = item
            }
        }

        this.sounds.flicker.positions[0].copy(closest.position)

        const next = closestDistance < this.minDistance ? closest : null

        if(next === this.current)
            return

        this.current = next

        if(!next)
        {
            this.bubble.hide()
            return
        }

        const position = next.position.clone()
        position.y += 2.2

        this.bubble.tryShow(next.text, position)
        this.sounds.ignite.play()
        this.game.achievements.setProgress('thanks', next.id)
    }
}
