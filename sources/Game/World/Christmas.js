import * as THREE from 'three/webgpu'
import { color, Fn, hash, mix, positionGeometry, sin, uniform, vec4 } from 'three/tsl'
import gsap from 'gsap'
import { Game } from '../Game.js'
import { InstancedGroup } from '../InstancedGroup.js'
import { MeshDefaultMaterial } from '../Materials/MeshDefaultMaterial.js'
import { Menu } from '../Menu.js'
import { Modals } from '../Modals.js'
import { showMessage, showNotice } from '../utilities/messages.js'
import { Santa } from './Santa.js'
import { natal } from '../../data/textos.js'
import { GIFT_POSITIONS, TREE_POSITION } from '../../data/posicoes.js'

const GIFT_SCALE = 0.7
const DELIVERED_SCALE = GIFT_SCALE * 0.65
const GIFT_REACH = 2.4
const TREE_REACH = 7
const TREE_TOP = 6.1

const createStarGeometry = (radius, depth) =>
{
    const points = Array.from({ length: 10 }, (_, i) =>
    {
        const angle = Math.PI / 2 + i * Math.PI / 5
        const distance = i % 2 ? radius * 0.45 : radius
        return new THREE.Vector2(Math.cos(angle) * distance, Math.sin(angle) * distance)
    })

    const geometry = new THREE.ExtrudeGeometry(new THREE.Shape(points), { depth, bevelEnabled: false })
    geometry.center()

    return geometry
}

// Presentes espalhados pelo mapa: cada um achado vai para o pé da árvore, que acende na visita com os 10.
// Com a árvore acesa, toda nova visita chama o Papai Noel.
// O que já foi achado mora nas conquistas, então "Zerar conquistas" também devolve os presentes.
export class Christmas
{
    constructor()
    {
        this.game = Game.getInstance()

        this.setSounds()
        this.setTree()
        this.setGifts()
        this.santa = new Santa()
        this.restore()

        this.game.achievements.events.on('reset', () => this.restore())

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 10)
    }

    get found()
    {
        return this.game.achievements.groups.get('gifts').progress
    }

    get isLit()
    {
        return this.game.achievements.groups.get('treeLit').progress > 0
    }

    setSounds()
    {
        this.sounds = {}

        this.sounds.gift = this.game.audio.register({
            path: 'sounds/ding/Cash Register 03.mp3',
            autoplay: false,
            loop: false,
            volume: 0.35,
            antiSpam: 0.1,
            onPlay: (item) =>
            {
                item.rate = 1 + this.found.size * 0.04
            }
        })

        this.sounds.light = this.game.audio.register({
            path: 'sounds/reveal/reveal-1.mp3',
            autoplay: false,
            loop: false,
            volume: 0.5
        })
    }

    setTree()
    {
        this.tree = {}
        this.tree.isIn = false
        this.tree.light = uniform(0)

        const model = this.game.resources.christmasTreeModel.scene
        const body = model.children.find(child => child.name.startsWith('christmasTreeBody'))
        const bulbs = model.children.find(child => child.name.startsWith('emissive'))

        // No modelo, a árvore está longe da origem
        const position = new THREE.Vector3(TREE_POSITION.x, 0, TREE_POSITION.z)
        model.position.copy(position).sub(body.position)

        // No modelo original a ponta é um símbolo de eixos: fica só a parte das bolinhas, e a estrela entra no lugar
        const bulbsGeometry = bulbs.geometry.clone()
        const { index, attributes } = bulbsGeometry
        const keptIndices = []
        for(let i = 0; i < index.count; i += 3)
        {
            const triangle = [ index.getX(i), index.getX(i + 1), index.getX(i + 2) ]
            if(triangle.every(vertex => attributes.position.getY(vertex) < 14))
                keptIndices.push(...triangle)
        }
        bulbsGeometry.setIndex(keptIndices)
        bulbs.geometry = bulbsGeometry

        const bulbMaterial = new THREE.MeshBasicNodeMaterial()
        bulbMaterial.outputNode = Fn(() =>
        {
            const random = hash(positionGeometry.y.mul(0.5).floor().add(100))
            const twinkle = sin(this.game.ticker.elapsedScaledUniform.mul(3).add(random.mul(6.28))).mul(0.35).add(1)
            const lit = mix(color('#ffc14d'), color('#ff5a4d'), random.step(0.35)).mul(3.5).mul(twinkle)
            const outputColor = vec4(mix(color('#5b4a3a'), lit, this.tree.light), 1)

            return vec4(MeshDefaultMaterial.revealDiscardNodeBuilder(this.game, outputColor), 1)
        })()
        bulbs.material = bulbMaterial
        bulbs.castShadow = false

        const star = new THREE.Mesh(createStarGeometry(0.75, 0.25), new THREE.MeshBasicNodeMaterial())
        star.material.outputNode = Fn(() =>
        {
            const outputColor = vec4(mix(color('#c98a2b'), color('#ffcf5a').mul(3), this.tree.light), 1)

            return vec4(MeshDefaultMaterial.revealDiscardNodeBuilder(this.game, outputColor), 1)
        })()
        star.position.copy(body.position)
        star.position.y = TREE_TOP
        star.rotation.y = Math.PI * 0.25 // De frente para a câmera
        model.add(star)

        this.game.materials.updateObject(body)
        body.castShadow = true
        body.receiveShadow = true

        this.game.scene.add(model)

        this.game.objects.add(null, {
            type: 'fixed',
            position,
            friction: 0.2,
            colliders: [
                { shape: 'cylinder', parameters: [ 2.5, 1.2 ], position: { x: 0, y: 2.5, z: 0 } },
            ]
        })

        this.tree.position = position
    }

    setGifts()
    {
        const base = this.game.resources.christmasGiftModel.scene
        this.game.materials.updateObject(base)

        base.traverse(child =>
        {
            if(child.isMesh)
            {
                child.castShadow = true
                child.receiveShadow = true
                child.frustumCulled = false
            }
        })

        this.gifts = GIFT_POSITIONS.map(({ x, z }, id) =>
        {
            // Lugar em volta da árvore, depois de achado
            const angle = id / GIFT_POSITIONS.length * Math.PI * 2 + 0.4
            const radius = 2.6 + (id % 2) * 0.7

            return {
                id,
                collected: false,
                position: new THREE.Vector3(x, 0, z),
                deliveredPosition: this.tree.position.clone().add(new THREE.Vector3(Math.cos(angle) * radius, 0.35, Math.sin(angle) * radius)),
                reference: new THREE.Object3D()
            }
        })

        this.giftsGroup = new InstancedGroup(this.gifts.map(gift => gift.reference), base)
    }

    // Deixa a cena igual ao progresso salvo
    restore()
    {
        const lit = this.isLit

        gsap.killTweensOf(this.tree.light)
        this.tree.light.value = lit ? 1 : 0

        for(const gift of this.gifts)
        {
            const { reference } = gift
            gsap.killTweensOf([ reference.position, reference.rotation, reference.scale ])

            gift.collected = lit || this.found.has(gift.id)
            reference.position.copy(gift.collected ? gift.deliveredPosition : gift.position)
            reference.rotation.set(0, gift.id, 0)
            reference.scale.setScalar(gift.collected ? DELIVERED_SCALE : GIFT_SCALE)
            reference.needsUpdate = true
        }
    }

    collect(gift)
    {
        gift.collected = true

        const { reference } = gift
        const markForUpdate = () => { reference.needsUpdate = true }
        gsap.to(reference.position, { y: 3.5, duration: 0.8, ease: 'back.in(1.5)', onUpdate: markForUpdate })
        gsap.to(reference.scale, { x: 0.0001, y: 0.0001, z: 0.0001, duration: 0.8, ease: 'power3.in', onUpdate: markForUpdate, onComplete: () => this.deliver(gift) })

        this.game.world.confetti.pop(gift.position.clone(), 2, 4)
        this.game.achievements.setProgress('gifts', gift.id)
        this.sounds.gift.play()

        const count = this.found.size
        const total = this.gifts.length
        showNotice('Presente de Natal', count === total ? natal.todosPresentes : natal.presente(count, total))
    }

    // Reaparece no pé da árvore
    deliver({ reference, deliveredPosition })
    {
        reference.position.copy(deliveredPosition)
        gsap.to(reference.scale, {
            x: DELIVERED_SCALE, y: DELIVERED_SCALE, z: DELIVERED_SCALE,
            duration: 0.6,
            ease: 'back.out(2.5)',
            onUpdate: () => { reference.needsUpdate = true }
        })
    }

    visitTree()
    {
        if(this.isLit)
        {
            this.santa.fly()
            return
        }

        const missing = this.gifts.length - this.found.size

        if(missing > 0)
        {
            showNotice('Árvore de Natal', natal.faltamPresentes(missing), 'tree')
            return
        }

        this.lightTree()
    }

    lightTree()
    {
        this.game.achievements.setProgress('treeLit', 1)
        this.sounds.light.play()

        gsap.to(this.tree.light, { value: 1, duration: 2, ease: 'power2.inOut' })

        for(const { id, reference, deliveredPosition } of this.gifts)
        {
            // Um pulinho de cada presente, em sequência. O tween por cima cobre quem ainda estava a caminho.
            gsap.killTweensOf([ reference.position, reference.scale ])
            reference.scale.setScalar(DELIVERED_SCALE)
            gsap.fromTo(reference.position, { ...deliveredPosition }, {
                y: deliveredPosition.y + 0.9,
                duration: 0.3,
                delay: 0.3 + id * 0.12,
                ease: 'power2.out',
                repeat: 1,
                yoyo: true,
                onUpdate: () => { reference.needsUpdate = true }
            })
        }

        gsap.delayedCall(1.6, () => this.game.world.confetti.pop(this.tree.position.clone(), 6, 8))
        gsap.delayedCall(2.4, () => this.santa.fly(() => this.showTreeMessage()))
    }

    showTreeMessage()
    {
        // Não passa por cima de um menu ou modal aberto
        if(this.game.menu.state !== Menu.CLOSED || this.game.modals.state !== Modals.CLOSED)
        {
            gsap.delayedCall(0.5, () => this.showTreeMessage())
            return
        }

        showMessage({ titulo: natal.arvoreTitulo, texto: natal.arvoreTexto })
    }

    update()
    {
        if(this.game.reveal.step < 2)
            return

        const player = this.game.player.position
        const time = this.game.ticker.elapsedScaled

        for(const gift of this.gifts)
        {
            if(gift.collected)
                continue

            gift.reference.position.y = 0.9 + Math.sin(time * 2 + gift.id) * 0.15
            gift.reference.rotation.y = gift.id + time * 0.8
            gift.reference.needsUpdate = true

            if(Math.hypot(player.x - gift.position.x, player.z - gift.position.z) < GIFT_REACH && player.y < 4)
                this.collect(gift)
        }

        const isIn = Math.hypot(player.x - this.tree.position.x, player.z - this.tree.position.z) < TREE_REACH

        if(isIn && !this.tree.isIn)
            this.visitTree()

        this.tree.isIn = isIn
    }
}
