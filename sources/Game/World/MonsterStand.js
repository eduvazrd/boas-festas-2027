import * as THREE from 'three/webgpu'
import { color, float, Fn, mix, normalWorld, step, texture, uniform, uv, vec4, vertexColor } from 'three/tsl'
import gsap from 'gsap'
import { Game } from '../Game.js'
import { InstancedGroup } from '../InstancedGroup.js'
import { InteractivePoints } from '../InteractivePoints.js'
import { MeshDefaultMaterial } from '../Materials/MeshDefaultMaterial.js'
import { createCanCapsGeometry, createKioskGeometry, createNeonGeometry } from '../Geometries/monsterGeometry.js'
import { Liquid } from '../utilities/Liquid.js'
import { showNotice } from '../utilities/messages.js'
import { monster } from '../../data/textos.js'
import { MONSTER_POSITION } from '../../data/posicoes.js'

const GREEN = '#7dff2b'

const BASIN = { x: 0.2, z: 1.25, halfWidth: 1.05, halfDepth: 0.62, floor: 0.55, rim: 1.2 }
const PARTICLES_COUNT = 190
const PARTICLES_SPACING = 0.17
const POOL_COUNT = 80 // Quanto a bacia guarda quando ninguém está bebendo
const DOSE_COUNT = 26
const SPOUT = { x: BASIN.x, y: 2.08, z: BASIN.z - 0.1 }

const DOSES_FOR_TURBO = 5
const TURBO_DURATION = 10
const DRINK_REACH = 6
const SIMULATION_REACH = 32
const STEP = 1 / 60

const CAN = { radius: 0.19, height: 0.52 }

// Quiosque de energético: a torneira enche a bacia, o carro bebe, e 5 doses ligam o turbo.
// O grupo fica de frente para a câmera. Nele, +x é a direita da tela e +z vem na direção de quem joga.
export class MonsterStand
{
    constructor()
    {
        this.game = Game.getInstance()

        this.rotation = Math.PI * 0.25
        this.position = new THREE.Vector3(MONSTER_POSITION.x, 0, MONSTER_POSITION.z)

        this.group = new THREE.Group()
        this.group.position.copy(this.position)
        this.group.rotation.y = this.rotation
        this.game.scene.add(this.group)
        this.group.updateMatrixWorld()

        this.doses = 0
        this.toPour = 0
        this.pourTime = 0
        this.stepTime = 0

        this.setSounds()
        this.setKiosk()
        this.setSign()
        this.setGauge()
        this.setCans()
        this.setLiquid()
        this.setPhysical()
        this.setInteractivePoint()

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 10)
    }

    setSounds()
    {
        this.sounds = {}

        this.sounds.glug = this.game.audio.register({
            path: 'sounds/monster/glug.wav',
            autoplay: false,
            loop: false,
            volume: 0.5,
            antiSpam: 0.1,
            onPlay: (item) => { item.rate = 0.9 + Math.random() * 0.25 }
        })

        this.sounds.turbo = this.game.audio.register({
            path: 'sounds/swoosh/Swoosh 05.mp3',
            autoplay: false,
            loop: false,
            volume: 0.7
        })
    }

    // Cor que brilha sozinha e respeita a revelação do mapa
    createGlowMaterial(outputColor, parameters = {})
    {
        const material = new THREE.MeshBasicNodeMaterial(parameters)
        material.outputNode = vec4(MeshDefaultMaterial.revealDiscardNodeBuilder(this.game, vec4(outputColor, 1)), 1)
        return material
    }

    addMesh(geometry, material, castShadow = true)
    {
        const mesh = new THREE.Mesh(geometry, material)
        mesh.castShadow = castShadow
        mesh.receiveShadow = true
        this.group.add(mesh)
        return mesh
    }

    setKiosk()
    {
        this.solidMaterial = new MeshDefaultMaterial({ colorNode: vertexColor().rgb, hasWater: false })
        this.addMesh(createKioskGeometry(BASIN), this.solidMaterial)

        this.neonIntensity = uniform(1)
        this.addMesh(createNeonGeometry(), this.createGlowMaterial(color(GREEN).mul(1.9).mul(this.neonIntensity)), false)

        // Vidro da bacia
        const glassMaterial = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })
        glassMaterial.outputNode = vec4(color('#c8ffd0'), 0.16)
        const glass = new THREE.Mesh(
            new THREE.BoxGeometry(BASIN.halfWidth * 2 + 0.08, BASIN.rim - BASIN.floor, BASIN.halfDepth * 2 + 0.08),
            [ glassMaterial, glassMaterial, new THREE.MeshBasicNodeMaterial({ visible: false }), new THREE.MeshBasicNodeMaterial({ visible: false }), glassMaterial, glassMaterial ]
        )
        glass.position.set(BASIN.x, (BASIN.rim + BASIN.floor) / 2, BASIN.z)
        glass.renderOrder = 2
        this.group.add(glass)
    }

    createCanvasTexture(width, height, draw)
    {
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const context = canvas.getContext('2d')

        const canvasTexture = new THREE.CanvasTexture(canvas)
        canvasTexture.colorSpace = THREE.SRGBColorSpace
        canvasTexture.anisotropy = 4

        const redraw = () =>
        {
            context.clearRect(0, 0, width, height)
            draw(context)
            canvasTexture.needsUpdate = true
        }

        redraw()
        document.fonts.load('900 100px "Nunito"').then(redraw)

        return canvasTexture
    }

    // Raio desenhado aqui: o logotipo oficial da marca não é usado
    drawBolt(context, x, y, size, fill = GREEN)
    {
        context.save()
        context.translate(x, y)
        context.scale(size, size)
        context.fillStyle = fill
        context.beginPath()
        for(const [ pointX, pointY ] of [ [ 0.18, - 0.5 ], [ - 0.32, 0.08 ], [ - 0.04, 0.08 ], [ - 0.16, 0.5 ], [ 0.32, - 0.12 ], [ 0.05, - 0.12 ] ])
            context.lineTo(pointX, pointY)
        context.fill()
        context.restore()
    }

    drawName(context, x, y, size, fill = '#ffffff')
    {
        context.save()
        context.translate(x, y)
        context.transform(1, 0, - 0.18, 1, 0, 0)
        context.font = `900 ${size}px "Nunito"`
        context.textAlign = 'center'
        context.textBaseline = 'middle'
        context.fillStyle = fill
        context.fillText(monster.nome, 0, 0)
        context.restore()
    }

    setSign()
    {
        const signTexture = this.createCanvasTexture(1024, 256, (context) =>
        {
            context.fillStyle = '#14121b'
            context.fillRect(0, 0, 1024, 256)
            this.drawBolt(context, 130, 128, 220)
            this.drawName(context, 610, 138, 158)
        })

        const sign = this.addMesh(new THREE.PlaneGeometry(2.8, 0.7), this.createGlowMaterial(texture(signTexture).rgb.mul(1.6)), false)
        sign.position.set(0, 3.9, - 0.17)
    }

    // Cinco luzes embaixo do letreiro e na frente da bacia, uma por dose
    setGauge()
    {
        this.gauge = uniform(0)

        const outputColor = Fn(() =>
        {
            const cell = uv().x.mul(DOSES_FOR_TURBO)
            const gap = step(0.08, cell.fract()).mul(step(cell.fract(), 0.92))
            const lit = step(cell.floor().add(0.5), this.gauge)
            const cellColor = mix(color('#2b3a2a'), color(GREEN).mul(2.4), lit)
            return mix(color('#14121b'), cellColor, gap)
        })()

        const material = this.createGlowMaterial(outputColor)
        this.addMesh(new THREE.PlaneGeometry(2.8, 0.13), material, false).position.set(0, 3.45, - 0.17)
        this.addMesh(new THREE.PlaneGeometry(1.7, 0.2), material, false).position.set(BASIN.x, 0.3, BASIN.z + BASIN.halfDepth - 0.13)
    }

    setCans()
    {
        const labelTexture = this.createCanvasTexture(768, 384, (context) =>
        {
            context.fillStyle = '#1a1722'
            context.fillRect(0, 0, 768, 384)
            for(let i = 0; i < 3; i++)
            {
                const x = 128 + i * 256
                this.drawBolt(context, x, 145, 230)
                this.drawName(context, x, 312, 48)
            }
        })

        const labelMaterial = new MeshDefaultMaterial({ colorNode: texture(labelTexture).rgb, hasWater: false })

        const createCan = (radius, height) =>
        {
            const can = new THREE.Group()
            const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height * 0.9, 20, 1, true), labelMaterial)
            const caps = new THREE.Mesh(createCanCapsGeometry(radius, height), this.solidMaterial)
            for(const mesh of [ body, caps ])
            {
                mesh.castShadow = true
                mesh.receiveShadow = true
                can.add(mesh)
            }
            return can
        }

        // Latão ao lado do nicho
        const giant = createCan(0.8, 2.2)
        giant.position.set(- 2.15, 1.25, 0.35)
        giant.rotation.y = 0.35
        this.group.add(giant)

        // Latinhas empilhadas, que caem se o carro bater
        const references = []
        this.cans = []

        for(const [ row, column ] of [ [ 0, 0 ], [ 0, 1 ], [ 0, 2 ], [ 1, 0.5 ], [ 1, 1.5 ], [ 2, 1 ] ])
        {
            const position = new THREE.Vector3(2.5 + (column - 1) * (CAN.radius * 2 + 0.03), 0.89 + CAN.height * (row + 0.5) + 0.005 * row, 0.35)
            const reference = new THREE.Object3D()
            reference.position.copy(this.group.localToWorld(position))
            reference.quaternion.copy(this.group.quaternion)
            reference.needsUpdate = true
            references.push(reference)

            this.cans.push(this.game.objects.add(
                { model: reference, updateMaterials: false, castShadow: false, receiveShadow: false, parent: null },
                {
                    type: 'dynamic',
                    position: reference.position,
                    rotation: reference.quaternion,
                    friction: 0.6,
                    sleeping: true,
                    mass: 0.02,
                    colliders: [ { shape: 'cylinder', parameters: [ CAN.height / 2, CAN.radius ], category: 'object' } ],
                    waterGravityMultiplier: - 1
                }
            ))

            // Lata pequena e rápida atravessaria o chão entre um passo e outro da física
            this.cans.at(-1).physical.body.enableCcd(true)
        }

        const base = createCan(CAN.radius, CAN.height)
        base.children.forEach(child => { child.frustumCulled = false })
        this.cansGroup = new InstancedGroup(references, base)
    }

    setLiquid()
    {
        this.liquid = new Liquid({ count: PARTICLES_COUNT, spacing: PARTICLES_SPACING, basin: BASIN, ground: 0.07 })

        // Já começa cheio e assentado
        for(let i = 0; i < POOL_COUNT; i++)
        {
            this.liquid.emit(
                BASIN.x + ((i % 11) / 10 - 0.5) * (BASIN.halfWidth * 2 - 0.2),
                BASIN.floor + 0.1 + Math.floor(i / 55) * PARTICLES_SPACING,
                BASIN.z + ((Math.floor(i / 11) % 5) / 4 - 0.5) * (BASIN.halfDepth * 2 - 0.2)
            )
        }

        const outputColor = Fn(() =>
        {
            const light = normalWorld.y.mul(0.5).add(0.5)
            return mix(color('#45c916'), color('#8dfa2c'), light.smoothstep(0.3, 0.95)).mul(1.3)
        })()

        this.particles = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), this.createGlowMaterial(outputColor), PARTICLES_COUNT)
        this.particles.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
        this.particles.frustumCulled = false
        this.particles.castShadow = false
        this.group.add(this.particles)

        this.dummy = new THREE.Object3D()
        this.velocity = new THREE.Vector3()
        this.up = new THREE.Vector3(0, 1, 0)
        this.localVehicle = new THREE.Vector3()
        this.vehicleVelocity = new THREE.Vector3()
        this.updateParticles()
    }

    setPhysical()
    {
        const quaternion = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.rotation)

        this.game.objects.add(null, {
            type: 'fixed',
            position: this.position,
            rotation: quaternion,
            friction: 0.2,
            colliders: [
                { shape: 'cuboid', parameters: [ 3.1, 2.15, 0.75 ], position: { x: 0, y: 2.15, z: - 0.6 } },
                { shape: 'cylinder', parameters: [ 1.15, 0.82 ], position: { x: - 2.15, y: 1.2, z: 0.35 } },
                { shape: 'cuboid', parameters: [ 0.7, 0.445, 0.47 ], position: { x: 2.5, y: 0.445, z: 0.35 } },
                { shape: 'cuboid', parameters: [ BASIN.halfWidth + 0.08, 0.6, BASIN.halfDepth + 0.08 ], position: { x: BASIN.x, y: 0.6, z: BASIN.z } },
            ]
        })
    }

    setInteractivePoint()
    {
        this.interactivePoint = this.game.interactivePoints.create(
            this.group.localToWorld(new THREE.Vector3(BASIN.x, 1, 3.9)),
            monster.acao,
            InteractivePoints.ALIGN_RIGHT,
            InteractivePoints.STATE_CONCEALED,
            () => { this.pour() },
            () => { this.game.inputs.interactiveButtons.addItems([ 'interact' ]) },
            () => { this.game.inputs.interactiveButtons.removeItems([ 'interact' ]) },
            () => { this.game.inputs.interactiveButtons.removeItems([ 'interact' ]) }
        )
    }

    // A torneira solta uma dose e o carro bebe logo depois
    pour()
    {
        // Sem partículas livres, espera a dose anterior terminar
        if(this.toPour > DOSE_COUNT)
            return

        this.toPour += DOSE_COUNT
        this.sounds.glug.play()
        gsap.delayedCall(1.3, () => { this.drink() })
    }

    drink()
    {
        // Foi embora antes de beber: a dose fica na bacia
        if(Math.hypot(this.game.player.position.x - this.position.x, this.game.player.position.z - this.position.z) > DRINK_REACH + 1)
            return

        if(!this.liquid.drink(DOSE_COUNT))
            return

        this.doses++
        this.sounds.glug.play()
        gsap.to(this.gauge, { value: this.doses, duration: 0.4, overwrite: true })

        if(this.doses >= DOSES_FOR_TURBO)
        {
            this.doses = 0
            gsap.delayedCall(0.6, () => { this.startTurbo() })
        }
    }

    startTurbo()
    {
        this.game.player.startTurbo(TURBO_DURATION)
        this.sounds.turbo.play()
        this.game.world.confetti?.pop(this.game.player.position.clone(), 2, 4)
        showNotice(monster.turboTitulo, monster.turboTexto, 'monster')
        this.game.achievements.setProgress('monster', 1)

        // As luzes descem junto com o tempo que resta
        gsap.to(this.gauge, { value: 0, duration: TURBO_DURATION, ease: 'none', overwrite: true })
        gsap.fromTo(this.neonIntensity, { value: 2.2 }, { value: 1, duration: 1.5 })
    }

    updatePour(delta)
    {
        // Repõe devagar o que respingou para fora
        this.refillTime = (this.refillTime ?? 0) + delta
        if(this.toPour <= 0 && this.refillTime > 0.25)
        {
            this.refillTime = 0
            if(this.liquid.getCount() < POOL_COUNT)
                this.toPour = 1
        }

        this.pourTime += delta
        while(this.toPour > 0 && this.pourTime > 0.024)
        {
            this.pourTime -= 0.024
            this.toPour--
            this.liquid.emit(SPOUT.x + (Math.random() - 0.5) * 0.06, SPOUT.y, SPOUT.z + (Math.random() - 0.5) * 0.06, 0, - 4, 0.25)
        }

        if(this.toPour <= 0)
            this.pourTime = 0
    }

    updateVehicle()
    {
        const { position, forward } = this.game.physicalVehicle
        const local = this.group.worldToLocal(this.localVehicle.copy(position))

        // Direção do carro no espaço do quiosque
        const angle = Math.atan2(forward.z, forward.x) + this.rotation
        const cos = Math.cos(angle)
        const sin = Math.sin(angle)

        this.liquid.pusher = { x: local.x, y: local.y - 0.8, z: local.z, cos, sin, halfLength: 1.35, halfWidth: 0.85, height: 1.4 }

        // A boca é a frente do carro mais perto da bacia
        const side = (BASIN.x - local.x) * cos + (BASIN.z - local.z) * sin > 0 ? 1 : - 1
        this.liquid.mouth = { x: local.x + cos * side * 1.1, y: local.y + 0.25, z: local.z + sin * side * 1.1 }

        // Batida perto da bacia: o tranco do carro sacode o líquido
        const { x, y, z } = this.game.physicalVehicle.chassis.physical.body.linvel()
        const jerk = Math.hypot(x - this.vehicleVelocity.x, z - this.vehicleVelocity.z)
        const isNear = Math.hypot(local.x - BASIN.x, local.z - BASIN.z) < 3.2

        if(isNear && jerk > 2.5)
        {
            const strength = Math.min(jerk * 0.5, 4)
            const lost = this.vehicleVelocity
            const length = Math.max(Math.hypot(lost.x, lost.z), 0.001)
            const worldX = lost.x / length * strength
            const worldZ = lost.z / length * strength
            const cosGroup = Math.cos(this.rotation)
            const sinGroup = Math.sin(this.rotation)
            this.liquid.shake(worldX * cosGroup - worldZ * sinGroup, strength * 0.9, worldX * sinGroup + worldZ * cosGroup)
        }

        this.vehicleVelocity.set(x, y, z)
    }

    updateParticles()
    {
        const { liquid, dummy, velocity } = this

        for(let i = 0; i < liquid.count; i++)
        {
            const state = liquid.states[i]

            if(state === Liquid.FREE)
            {
                dummy.scale.setScalar(0)
            }
            else
            {
                dummy.position.fromArray(liquid.positions, i * 3)
                velocity.fromArray(liquid.velocities, i * 3)

                // Gota esticada na direção em que corre
                const speed = velocity.length()
                const stretch = 1 + Math.min(speed * 0.13, 1.1)
                const fade = Math.min(1, (5 - liquid.ages[i]) * 1.5)
                const size = PARTICLES_SPACING * (state === Liquid.DRUNK ? 0.65 : 1.15 * Math.max(fade, 0))

                if(speed > 0.5)
                    dummy.quaternion.setFromUnitVectors(this.up, velocity.divideScalar(speed))
                else
                    dummy.quaternion.identity()

                dummy.scale.set(size / Math.sqrt(stretch), size * stretch, size / Math.sqrt(stretch))
            }

            dummy.updateMatrix()
            this.particles.setMatrixAt(i, dummy.matrix)
        }

        this.particles.instanceMatrix.needsUpdate = true
    }

    update()
    {
        const { player, ticker } = this.game
        const distance = Math.hypot(player.position.x - this.position.x, player.position.z - this.position.z)

        this.group.visible = distance < SIMULATION_REACH * 1.6

        for(const can of this.cans)
        {
            if(!can.physical.body.isSleeping() && can.physical.body.isEnabled())
                can.visual.object3D.needsUpdate = true
        }

        if(distance > SIMULATION_REACH)
            return

        this.updateVehicle()
        this.updatePour(ticker.deltaScaled)

        // Passo fixo: o líquido se comporta igual em telas rápidas e lentas
        this.stepTime = Math.min(this.stepTime + ticker.deltaScaled, STEP * 3)
        while(this.stepTime >= STEP)
        {
            this.stepTime -= STEP
            this.liquid.step(STEP)
        }

        this.updateParticles()
    }
}
