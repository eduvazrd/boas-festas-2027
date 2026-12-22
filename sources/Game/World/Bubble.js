import * as THREE from 'three/webgpu'
import { color, Fn, mix, texture, uniform, uv, vec2, vec4 } from 'three/tsl'
import gsap from 'gsap'
import { Game } from '../Game.js'

export class Bubble
{
    constructor()
    {
        this.game = Game.getInstance()

        this.visible = false
        this.text = ''
        this.pending = null

        this.lineHeight = 64
        this.lineLength = 26 // Letras por linha, para caber em tela de celular
        this.maxLines = 3
        this.width = 1024
        this.height = this.lineHeight * this.maxLines + 16
        this.padding = 16
        this.unitsPerPixel = 0.5 / this.lineHeight
        this.size = { width: 1, height: 1 }

        this.group = new THREE.Group()
        this.group.rotation.reorder('YXZ')
        this.group.rotation.x = - Math.PI * 0.25
        this.group.rotation.y = Math.PI * 0.25
        this.group.visible = false
        this.game.scene.add(this.group)

        this.setCanvas()
        this.setMessage()
    }

    setCanvas()
    {
        const element = document.createElement('canvas')
        element.width = this.width
        element.height = this.height

        this.texture = new THREE.Texture(element)
        this.texture.minFilter = THREE.LinearFilter
        this.texture.magFilter = THREE.LinearFilter
        this.texture.generateMipmaps = false

        this.context = element.getContext('2d')
    }

    setMessage()
    {
        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false })

        // Parte do canvas ocupada pelo texto, a partir do canto superior esquerdo
        this.usedRatio = uniform(vec2(1, 1))

        material.outputNode = Fn(() =>
        {
            const textUv = vec2(uv().x.mul(this.usedRatio.x), uv().y.oneMinus().mul(this.usedRatio.y).oneMinus())
            const textMask = texture(this.texture, textUv).r
            const baseColor = mix(color(0x222222), color(0xffffff), textMask)
            const foggedColor = this.game.fog.strength.mix(baseColor, this.game.fog.color)

            return vec4(foggedColor.rgb, 1)
        })()

        this.message = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material)
        this.message.scale.setScalar(0.01)
        this.message.renderOrder = 4
        this.group.add(this.message)
    }

    tryShow(text, position)
    {
        // Já visível: esconde antes e mostra o novo em seguida
        if(this.visible)
        {
            this.pending = { text, position }
            this.playHide()
        }
        else
        {
            this.show(text, position)
        }
    }

    hide()
    {
        this.pending = null

        if(this.visible)
            this.playHide()
    }

    playHide()
    {
        gsap.to(this.message.scale, {
            overwrite: true,
            duration: 0.3,
            x: 0.01, y: 0.01, z: 0.01,
            onComplete: () =>
            {
                this.visible = false
                this.group.visible = false

                if(this.pending)
                {
                    const { text, position } = this.pending
                    this.pending = null
                    this.show(text, position)
                }
            }
        })
    }

    show(text, position)
    {
        this.visible = true
        this.group.visible = true

        this.updateText(text)
        this.group.position.copy(position)
        this.group.position.y += this.size.height * 0.5 // Cresce para cima, sem cobrir a chama

        gsap.to(this.message.scale, {
            overwrite: true,
            duration: 0.5,
            ease: 'back.out(3)',
            x: this.size.width, y: this.size.height, z: 1
        })
    }

    wrap(text)
    {
        const lines = [ '' ]

        for(const word of text.split(' '))
        {
            const candidate = `${lines.at(-1)} ${word}`.trim()

            if(candidate.length > this.lineLength && lines.at(-1) !== '')
                lines.push(word)
            else
                lines[lines.length - 1] = candidate
        }

        return lines
    }

    updateText(text)
    {
        if(text === this.text)
            return

        this.text = text

        const lines = this.wrap(text)
        const context = this.context
        context.font = `700 ${this.lineHeight * 0.95}px "Amatic SC"`

        const textWidth = Math.max(...lines.map(line => context.measureText(line).width))
        const usedWidth = Math.min(Math.ceil(textWidth) + this.padding * 2, this.width)
        const usedHeight = Math.min(lines.length * this.lineHeight + 8, this.height)

        context.fillStyle = '#000000'
        context.fillRect(0, 0, this.width, this.height)
        context.fillStyle = '#ffffff'
        context.textAlign = 'center'
        context.textBaseline = 'middle'
        lines.forEach((line, i) => context.fillText(line, usedWidth / 2, 6 + (i + 0.5) * this.lineHeight))

        this.usedRatio.value.set(usedWidth / this.width, usedHeight / this.height)
        this.size.width = usedWidth * this.unitsPerPixel
        this.size.height = usedHeight * this.unitsPerPixel
        this.texture.needsUpdate = true
    }
}
