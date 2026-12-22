import * as THREE from 'three/webgpu'
import { InteractivePoints } from '../../InteractivePoints.js'
import gsap from 'gsap'
import { TextCanvas } from '../../TextCanvas.js'
import { color, float, Fn, If, luminance, mix, step, texture, uniform, uv, vec4 } from 'three/tsl'
import { Inputs } from '../../Inputs/Inputs.js'
import { MeshDefaultMaterial } from '../../Materials/MeshDefaultMaterial.js'
import { Area } from './Area.js'
import { showNotice } from '../../utilities/messages.js'
import { convites, final } from '../../../data/textos.js'

const INVITE_ICONS = {
    // Broto
    'comece-pequeno': (context) =>
    {
        context.beginPath()
        context.moveTo(0, 70)
        context.lineTo(0, -10)
        context.stroke()

        for(const side of [ -1, 1 ])
        {
            context.beginPath()
            context.moveTo(0, -5)
            context.quadraticCurveTo(side * 20, -70, side * 80, -55)
            context.quadraticCurveTo(side * 65, 5, 0, -5)
            context.fill()
        }
    },
    // Avião de papel
    'tire-do-papel': (context) =>
    {
        context.beginPath()
        context.moveTo(-80, -10)
        context.lineTo(85, -70)
        context.lineTo(30, 70)
        context.lineTo(-5, 20)
        context.closePath()
        context.moveTo(-5, 20)
        context.lineTo(85, -70)
        context.stroke()
    },
    // Balão de pergunta
    'aprenda': (context) =>
    {
        context.beginPath()
        context.roundRect(-85, -70, 170, 115, 35)
        context.moveTo(-40, 45)
        context.lineTo(-55, 75)
        context.lineTo(-5, 45)
        context.stroke()

        context.font = '700 80px "Nunito"'
        context.fillText('?', 0, -10)
    },
    // Relógio
    'ganhe-tempo': (context) =>
    {
        context.beginPath()
        context.arc(0, 0, 70, 0, Math.PI * 2)
        context.moveTo(0, -45)
        context.lineTo(0, 0)
        context.lineTo(35, 20)
        context.stroke()
    },
    // Duas pessoas
    'crie-junto': (context) =>
    {
        for(const side of [ -1, 1 ])
        {
            context.beginPath()
            context.arc(side * 45, -35, 27, 0, Math.PI * 2)
            context.fill()

            context.beginPath()
            context.arc(side * 45, 62, 43, Math.PI, Math.PI * 2)
            context.fill()
        }
    },
}

const drawInvite = (context, invite, seed) =>
{
    const { width, height } = context.canvas

    // Céu
    const gradient = context.createLinearGradient(0, 0, 0, height)
    gradient.addColorStop(0, '#1b0b36')
    gradient.addColorStop(1, '#14346e')
    context.fillStyle = gradient
    context.fillRect(0, 0, width, height)

    // Estrelas: a mesma semente dá sempre o mesmo céu
    let state = seed * 7919 + 1
    const random = () =>
    {
        state = (state * 48271) % 2147483647
        return state / 2147483647
    }

    context.fillStyle = '#ffffff'
    for(let i = 0; i < 70; i++)
    {
        context.globalAlpha = 0.25 + random() * 0.6
        context.beginPath()
        context.arc(random() * width, random() * height, 1 + random() * 2.5, 0, Math.PI * 2)
        context.fill()
    }
    context.globalAlpha = 1

    context.textAlign = 'center'
    context.textBaseline = 'middle'

    // Ícone
    context.save()
    context.translate(width / 2, 130)
    context.strokeStyle = '#ffd76a'
    context.fillStyle = '#ffd76a'
    context.lineWidth = 12
    context.lineCap = 'round'
    context.lineJoin = 'round'
    INVITE_ICONS[invite.id]?.(context)
    context.restore()

    // Texto, reduzido se a linha mais longa não couber
    const maxWidth = width * 0.88
    let fontSize = 72
    context.font = `700 ${fontSize}px "Nunito"`

    const widest = Math.max(...invite.linhas.map((line) => context.measureText(line).width))
    if(widest > maxWidth)
    {
        fontSize = Math.floor(fontSize * maxWidth / widest)
        context.font = `700 ${fontSize}px "Nunito"`
    }

    context.fillStyle = '#ffffff'
    invite.linhas.forEach((line, i) =>
    {
        context.fillText(line, width / 2, 290 + i * 95)
    })
}

export class ProjectsArea extends Area
{
    static DIRECTION_PREVIOUS = 1
    static DIRECTION_NEXT = 2
    static STATE_OPEN = 3
    static STATE_OPENING = 4
    static STATE_CLOSED = 5
    static STATE_CLOSING = 6

    constructor(model)
    {
        super(model)

        // Debug
        if(this.game.debug.active)
        {
            this.debugPanel = this.game.debug.panel.addFolder({
                title: '🔨 Portal',
                expanded: false,
            })
        }
        
        this.state = ProjectsArea.STATE_CLOSED

        this.setSounds()
        this.setInteractivePoint()
        this.setInputs()
        this.setCinematic()
        this.setShadeMix()
        this.setTexts()
        this.setHover()
        this.setNavigation()
        this.setImages()
        this.setPagination()
        this.setAdjacents()
        this.setTitle()
        this.setBanner()
        this.setBlackBoard()
        this.setOven()
        this.setGrinder()
        this.setAnvil()
        this.setAchievement()

        this.showInvite(0, ProjectsArea.DIRECTION_NEXT, true)

        // Debug
        if(this.game.debug.active)
        {
            this.debugPanel.addButton({ title: 'open', label: 'open' }).on('click', () => { this.open() })
            this.debugPanel.addButton({ title: 'close', label: 'close' }).on('click', () => { this.close() })
        }
    }

    setSounds()
    {
        this.sounds = {}
        this.sounds.anvil = this.game.audio.register({
            path: 'sounds/anvil/METLImpt_Anvil Single Hammer Strike Hammers_GENHD1-01372.mp3',
            autoplay: false,
            loop: false,
            volume: 0.5,
            antiSpam: 0.1,
            positions: this.references.items.get('anvil')[0].position,
            distanceFade: 18,
            onPlay: (item) =>
            {
                item.volume = 0.1 + Math.random() * 0.1
                item.rate = 1 + Math.random() * 0.02
            }
        })
    }

    setInteractivePoint()
    {
        this.interactivePoint = this.game.interactivePoints.create(
            this.references.items.get('interactivePoint')[0].position,
            'Portal 2027',
            InteractivePoints.ALIGN_RIGHT,
            InteractivePoints.STATE_CONCEALED,
            () =>
            {
                this.open()
            },
            () =>
            {
                this.game.inputs.interactiveButtons.addItems(['interact'])
            },
            () =>
            {
                this.game.inputs.interactiveButtons.removeItems(['interact'])
            },
            () =>
            {
                this.game.inputs.interactiveButtons.removeItems(['interact'])
            }
        )
    }

    setInputs()
    {
        // this.game.inputs.events.on('backward', () =>
        // {
        //     this.close()
        // })

        this.game.inputs.events.on('left', (action) =>
        {
            if(action.active)
                this.previous()
        })

        this.game.inputs.events.on('right', (action) =>
        {
            if(action.active)
                this.next()
        })

        this.game.inputs.events.on('forward', (action) =>
        {
            if(action.active && !action.activeKeys.has('Gamepad.r2'))
                this.previous()
        })

        this.game.inputs.events.on('backward', (action) =>
        {
            if(action.active && !action.activeKeys.has('Gamepad.l2'))
                this.next()
        })

        this.game.inputs.events.on('interact', (action) =>
        {
            if(!action.active && this.state === ProjectsArea.STATE_OPEN)
            {
                this.banner.activate()
            }
        })

        this.game.inputs.interactiveButtons.events.on('previous', () =>
        {
            if(this.state === ProjectsArea.STATE_OPEN)
                this.previous()
        })

        this.game.inputs.interactiveButtons.events.on('next', () =>
        {
            if(this.state === ProjectsArea.STATE_OPEN)
                this.next()
        })

        this.game.inputs.interactiveButtons.events.on('open', () =>
        {
            if(this.state === ProjectsArea.STATE_OPEN)
                this.banner.activate()
        })

        this.game.inputs.interactiveButtons.events.on('close', () =>
        {
            if(this.state === ProjectsArea.STATE_OPEN)
                this.close()
        })
    }

    setCinematic()
    {
        this.cinematic = {}
        
        this.cinematic.position = new THREE.Vector3()
        this.cinematic.positionOffset = new THREE.Vector3(4.65, 4, 4.85)
        
        this.cinematic.target = new THREE.Vector3()
        this.cinematic.targetOffset = new THREE.Vector3(-3.0, 1.60, -4.60)

        const applyPositionAndTarget = () =>
        {
            const flatPosition = this.references.items.get('interactivePoint')[0].position.clone()
            flatPosition.y = 0
            this.cinematic.position.copy(flatPosition).add(this.cinematic.positionOffset)
            this.cinematic.target.copy(flatPosition).add(this.cinematic.targetOffset)
        }
        applyPositionAndTarget()

        // Debug
        if(this.game.debug.active)
        {
            const debugPanel = this.debugPanel.addFolder({
                title: 'cinematic',
                expanded: false,
            })
            debugPanel.addBinding(this.cinematic.positionOffset, 'x', { label: 'positionX', min: - 10, max: 10, step: 0.05 }).on('change', applyPositionAndTarget)
            debugPanel.addBinding(this.cinematic.positionOffset, 'y', { label: 'positionY', min: 0, max: 10, step: 0.05 }).on('change', applyPositionAndTarget)
            debugPanel.addBinding(this.cinematic.positionOffset, 'z', { label: 'positionZ', min: - 10, max: 10, step: 0.05 }).on('change', applyPositionAndTarget)
            debugPanel.addBinding(this.cinematic.targetOffset, 'x', { label: 'targetX', min: - 10, max: 10, step: 0.05 }).on('change', applyPositionAndTarget)
            debugPanel.addBinding(this.cinematic.targetOffset, 'y', { label: 'targetY', min: 0, max: 10, step: 0.05 }).on('change', applyPositionAndTarget)
            debugPanel.addBinding(this.cinematic.targetOffset, 'z', { label: 'targetZ', min: - 10, max: 10, step: 0.05 }).on('change', applyPositionAndTarget)
        }
    }

    setShadeMix()
    {
        this.shadeMix = {}

        this.shadeMix.images = {}
        this.shadeMix.images.min = 0.1
        this.shadeMix.images.max = 0.65
        this.shadeMix.images.mixUniform = uniform(this.shadeMix.images.min)

        this.shadeMix.texts = {}
        this.shadeMix.texts.min = 0.1
        this.shadeMix.texts.max = 0.3
        this.shadeMix.texts.mixUniform = uniform(this.shadeMix.texts.min)

        // Debug
        if(this.game.debug.active)
        {
            const debugPanel = this.debugPanel.addFolder({
                title: 'Shader mix',
                expanded: true,
            })

            const debugUpdate = () =>
            {
                if(this.state === ProjectsArea.STATE_OPEN || this.state === ProjectsArea.STATE_OPENING)
                {
                    this.shadeMix.images.mixUniform.value = this.shadeMix.images.max
                    this.shadeMix.texts.mixUniform.value = this.shadeMix.texts.max
                }
                else
                {
                    this.shadeMix.images.mixUniform.value = this.shadeMix.images.min
                    this.shadeMix.texts.mixUniform.value = this.shadeMix.texts.min
                }
            }
            
            debugPanel.addBinding(this.shadeMix.images, 'min', { label: 'imagesMin', min: 0, max: 1, step: 0.001 }).on('change', debugUpdate)
            debugPanel.addBinding(this.shadeMix.images, 'max', { label: 'imagesMax', min: 0, max: 1, step: 0.001 }).on('change', debugUpdate)
            debugPanel.addBinding(this.shadeMix.texts, 'min', { label: 'textsMin', min: 0, max: 1, step: 0.001 }).on('change', debugUpdate)
            debugPanel.addBinding(this.shadeMix.texts, 'max', { label: 'textsMax', min: 0, max: 1, step: 0.001 }).on('change', debugUpdate)
        }
    }

    setTexts()
    {
        this.texts = {}
        
        this.texts.density = 200
        this.texts.fontFamily = 'Amatic SC'
        this.texts.fontWeight = 700
        this.texts.fontSizeMultiplier = 1
        this.texts.baseColor = color('#ffffff')

        this.texts.createMaterialOnMesh = (mesh, textTexture) =>
        {
            const material = new MeshDefaultMaterial({
                hasWater: false,
                alphaNode: texture(textTexture).r,
                transparent: true
            })
            
            const baseOutput = material.outputNode
            
            material.outputNode = Fn(() =>
            {
                return vec4(
                    mix(
                        baseOutput.rgb,
                        this.texts.baseColor,
                        this.shadeMix.texts.mixUniform
                    ),
                    baseOutput.a
                )
            })()

            // Mesh
            mesh.castShadow = false
            mesh.receiveShadow = false
            mesh.material = material
        }
    }

    setHover()
    {
        this.hover = {}
        this.hover.baseColor = color('#ffffff')

        // Default
        this.hover.inactiveMaterial = new MeshDefaultMaterial({
            colorNode: this.hover.baseColor,
            hasWater: false
        })
        
        const baseOutput = this.hover.inactiveMaterial.outputNode
        
        this.hover.inactiveMaterial.outputNode = Fn(() =>
        {
            return vec4(
                mix(
                    baseOutput.rgb,
                    this.texts.baseColor,
                    this.shadeMix.texts.mixUniform
                ),
                1
            )
        })()

        // Active
        this.hover.activeMaterial = new THREE.MeshBasicNodeMaterial({ transparent: true })
        this.hover.activeMaterial.outputNode = vec4(this.hover.baseColor.mul(1.5), float(1))
    }

    setNavigation()
    {
        this.navigation = {}
        this.navigation.index = 0
        this.navigation.current = null
        this.navigation.next = null
        this.navigation.previous = null
    }

    setImages()
    {
        this.images = {}
        this.images.width = 1024
        this.images.height = 576
        this.images.animationProgress = uniform(0)
        this.images.animationDirection = uniform(0)

        const createSurface = () =>
        {
            const canvas = document.createElement('canvas')
            canvas.width = this.images.width
            canvas.height = this.images.height

            const canvasTexture = new THREE.CanvasTexture(canvas)
            canvasTexture.colorSpace = THREE.SRGBColorSpace
            canvasTexture.flipY = false
            canvasTexture.magFilter = THREE.LinearFilter
            canvasTexture.minFilter = THREE.LinearFilter
            canvasTexture.generateMipmaps = false

            return { canvas, context: canvas.getContext('2d'), texture: canvasTexture }
        }

        this.images.old = createSurface()
        this.images.new = createSurface()

        // Color node
        const colorNode = Fn(() =>
        {
            const uvOld = uv().toVar()
            const uvNew = uv().toVar()

            // Parallax (add an offset according to progress)
            uvNew.x.addAssign(this.images.animationProgress.oneMinus().mul(-0.25).mul(this.images.animationDirection))
            uvOld.x.addAssign(this.images.animationProgress.mul(0.25).mul(this.images.animationDirection))

            // Textures
            const textureOldColor = texture(this.images.old.texture, uvOld).rgb
            const textureNewColor = texture(this.images.new.texture, uvNew).rgb

            // Reveal
            const reveal = uv().x.toVar()
            If(this.images.animationDirection.greaterThan(0), () =>
            {
                reveal.assign(reveal.oneMinus())
            })
            const threshold = step(this.images.animationProgress, reveal)

            return mix(textureNewColor, textureOldColor, threshold)
        })()

        // Material
        const material = new MeshDefaultMaterial({
            colorNode: colorNode,
            hasWater: false
        })

        const baseOutput = material.outputNode

        material.outputNode = Fn(() =>
        {
            return vec4(
                mix(
                    baseOutput.rgb,
                    colorNode,
                    this.shadeMix.images.mixUniform
                ),
                baseOutput.a
            )
        })()

        // Mesh
        const mesh = this.references.items.get('images')[0]
        mesh.receiveShadow = true
        mesh.castShadow = false
        mesh.material = material

        // Update
        this.images.update = (direction) =>
        {
            this.images.old.context.drawImage(this.images.new.canvas, 0, 0)
            drawInvite(this.images.new.context, this.navigation.current, this.navigation.index)

            this.images.old.texture.needsUpdate = true
            this.images.new.texture.needsUpdate = true

            gsap.fromTo(this.images.animationProgress, { value: 0 }, { value: 1, duration: 1, ease: 'power2.inOut', overwrite: true })
            this.images.animationDirection.value = direction === ProjectsArea.DIRECTION_NEXT ? 1 : -1
        }
    }

    setPagination()
    {
        this.pagination = {}
        this.pagination.inter = 0.2
        this.pagination.group = this.references.items.get('pagination')[0].children[0]
        this.pagination.items = []

        // List
        let i = 0
        const intersectPagination = this.references.items.get('intersectPagination')

        for(const child of this.pagination.group.children)
        {
            if(child instanceof THREE.Mesh)
            {
                const item = {}
                
                item.index = i
                
                // Mesh
                item.mesh = child
                item.mesh.position.x = this.pagination.inter * i    
                item.mesh.material = this.hover.inactiveMaterial

                // Intersect
                item.intersectReference = intersectPagination[i]

                item.intersect = this.game.rayCursor.addIntersect({
                    active: false,
                    shape: new THREE.Sphere(new THREE.Vector3(), item.intersectReference.scale.x),
                    onClick: () =>
                    {
                        if(item.index !== this.navigation.index)
                            this.showInvite(item.index, item.index > this.navigation.index ? ProjectsArea.DIRECTION_NEXT : ProjectsArea.DIRECTION_PREVIOUS)
                    },
                    onEnter: () =>
                    {
                        item.mesh.material = this.hover.activeMaterial
                    },
                    onLeave: () =>
                    {
                        item.mesh.material = item.index === this.navigation.index ? this.hover.activeMaterial : this.hover.inactiveMaterial
                    }
                })

                this.pagination.items.push(item)

                i++
            }
        }

        // Centraliza e só então lê as posições de clique
        this.pagination.group.position.x = - (this.pagination.items.length - 1) * this.pagination.inter / 2

        for(const item of this.pagination.items)
            item.intersectReference.getWorldPosition(item.intersect.shape.center)

        // Adjacents
        const intersectPrevious = this.references.items.get('intersectPreviousImage')[0]
        const intersectPreviousPosition = new THREE.Vector3()
        intersectPrevious.getWorldPosition(intersectPreviousPosition)
        const arrowPrevious = this.references.items.get('arrowPreviousImage')[0]
        arrowPrevious.material = this.hover.inactiveMaterial
 
        this.pagination.previousIntersect = this.game.rayCursor.addIntersect({
            active: false,
            shape: new THREE.Sphere(intersectPreviousPosition, intersectPrevious.scale.x),
            onClick: () =>
            {
                this.previous()
            },
            onEnter: () =>
            {
                arrowPrevious.material = this.hover.activeMaterial
            },
            onLeave: () =>
            {
                arrowPrevious.material = this.hover.inactiveMaterial
            }
        })

        const intersectNext = this.references.items.get('intersectNextImage')[0]
        const intersectNextPosition = new THREE.Vector3()
        intersectNext.getWorldPosition(intersectNextPosition)
        const arrowNext = this.references.items.get('arrowNextImage')[0]
        arrowNext.material = this.hover.inactiveMaterial
        this.pagination.nextIntersect = this.game.rayCursor.addIntersect({
            active: false,
            shape: new THREE.Sphere(intersectNextPosition, intersectNext.scale.x),
            onClick: () =>
            {
                this.next()
            },
            onEnter: () =>
            {
                arrowNext.material = this.hover.activeMaterial
            },
            onLeave: () =>
            {
                arrowNext.material = this.hover.inactiveMaterial
            }
        })

        // Update
        this.pagination.update = () =>
        {
            for(const item of this.pagination.items)
            {
                const isCurrent = item.index === this.navigation.index

                item.mesh.rotation.z = isCurrent ? 0 : Math.PI
                item.mesh.material = isCurrent ? this.hover.activeMaterial : this.hover.inactiveMaterial
            }
        }
    }

    setAdjacents()
    {
        this.adjacents = {}
        this.adjacents.status = 'hidden'

        /**
         * Previous
         */
        this.adjacents.previous = {}
        this.adjacents.previous.group = this.references.items.get('previous')[0]
        this.adjacents.previous.inner = this.adjacents.previous.group.children[0]

        // Text
        this.adjacents.previous.textMesh = this.adjacents.previous.inner.children.find(_child => _child.name.startsWith('text'))
        this.adjacents.previous.textCanvas = new TextCanvas(
            this.texts.fontFamily,
            this.texts.fontWeight,
            this.texts.fontSizeMultiplier * 0.27,
            1.25,
            0.75,
            this.texts.density,
            'center',
            0.3
        )
        this.texts.createMaterialOnMesh(this.adjacents.previous.textMesh, this.adjacents.previous.textCanvas.texture)

        // Arrow
        const arrowPrevious = this.references.items.get('arrowPreviousProject')[0]
        arrowPrevious.material = this.hover.inactiveMaterial
        
        // Intersect
        const intersectPrevious = this.references.items.get('intersectPreviousProject')[0]
        const intersectPreviousPosition = new THREE.Vector3()
        intersectPrevious.getWorldPosition(intersectPreviousPosition)

        this.adjacents.previous.intersect = this.game.rayCursor.addIntersect({
            active: false,
            shape: new THREE.Sphere(intersectPreviousPosition, intersectPrevious.scale.x),
            onClick: () =>
            {
                this.previous()
            },
            onEnter: () =>
            {
                arrowPrevious.material = this.hover.activeMaterial
            },
            onLeave: () =>
            {
                arrowPrevious.material = this.hover.inactiveMaterial
            }
        })

        /**
         * Next
         */
        this.adjacents.next = {}
        this.adjacents.next.group = this.references.items.get('next')[0]
        this.adjacents.next.inner = this.adjacents.next.group.children[0]

        // Text
        this.adjacents.next.textMesh = this.adjacents.next.inner.children.find(_child => _child.name.startsWith('text'))
        this.adjacents.next.textCanvas = new TextCanvas(
            this.texts.fontFamily,
            this.texts.fontWeight,
            this.texts.fontSizeMultiplier * 0.27,
            1.25,
            0.75,
            this.texts.density,
            'center',
            0.3
        )
        this.texts.createMaterialOnMesh(this.adjacents.next.textMesh, this.adjacents.next.textCanvas.texture)

        // Arrow
        const arrowNext = this.references.items.get('arrowNextProject')[0]
        arrowNext.material = this.hover.inactiveMaterial
        
        // Intersect
        const intersectNext = this.references.items.get('intersectNextProject')[0]

        const intersectNextPosition = new THREE.Vector3()
        intersectNext.getWorldPosition(intersectNextPosition)

        this.adjacents.next.intersect = this.game.rayCursor.addIntersect({
            active: false,
            shape: new THREE.Sphere(intersectNextPosition, intersectNext.scale.x),
            onClick: () =>
            {
                this.next()
            },
            onEnter: () =>
            {
                arrowNext.material = this.hover.activeMaterial
            },
            onLeave: () =>
            {
                arrowNext.material = this.hover.inactiveMaterial
            }
        })

        /**
         * Update
         */
        this.adjacents.update = () =>
        {
            if(this.adjacents.status === 'hiding')
                return

            this.adjacents.status = 'hiding'

            gsap.to(this.adjacents.previous.inner.rotation, { z: Math.PI * 0.5, duration: 0.5, delay: 0, ease: 'power2.in', overwrite: true })
            gsap.to(this.adjacents.next.inner.rotation, { z: - Math.PI * 0.5, duration: 0.5, delay: 0.2, ease: 'power2.in', overwrite: true })

            gsap.delayedCall(1, () =>
            {
                this.adjacents.status = 'visible'

                gsap.to(this.adjacents.previous.inner.rotation, { z: 0, duration: 1, delay: 0, ease: 'back.out(2)', overwrite: true })
                gsap.to(this.adjacents.next.inner.rotation, { z: 0, duration: 1, delay: 0.4, ease: 'back.out(2)', overwrite: true })

                this.adjacents.previous.textCanvas.updateText(this.navigation.previous.curto)
                this.adjacents.next.textCanvas.updateText(this.navigation.next.curto)
            })
        }
    }

    setTitle()
    {
        this.title = {}
        this.title.status = 'hidden'
        this.title.group = this.references.items.get('title')[0]
        this.title.inner = this.title.group.children[0]
        this.title.textMesh = this.title.inner.children.find(_child => _child.name.startsWith('text'))
        this.title.textCanvas = new TextCanvas(
            this.texts.fontFamily,
            this.texts.fontWeight,
            this.texts.fontSizeMultiplier * 0.4,
            4,
            0.6,
            this.texts.density,
            'center'
        )
        this.texts.createMaterialOnMesh(this.title.textMesh, this.title.textCanvas.texture)

        this.title.update = (direction) =>
        {
            if(this.title.status === 'hiding')
                return

            this.title.status = 'hiding'

            const rotationDirection = direction === ProjectsArea.DIRECTION_NEXT ? - 1 : 1

            this.title.inner.rotation.x = 0
            gsap.to(this.title.inner.rotation, { x: Math.PI * rotationDirection, duration: 1, delay: 0, ease: 'power2.in', overwrite: true, onComplete: () =>
            {
                this.title.status = 'visible'

                gsap.to(this.title.inner.rotation, { x: Math.PI * 2 * rotationDirection, duration: 1, delay: 0, ease: 'back.out(2)', overwrite: true })

                this.title.textCanvas.updateText(this.navigation.current.titulo)
            } })
        }
    }

    setBanner()
    {
        this.banner = {}
        this.banner.status = 'hidden'
        this.banner.group = this.references.items.get('url')[0]
        this.banner.inner = this.banner.group.children[0]

        // Text
        this.banner.textMesh = this.banner.inner.children.find(_child => _child.name.startsWith('text'))
        this.banner.panel = this.banner.inner.children.find(_child => _child.name.startsWith('panel'))
        this.banner.textCanvas = new TextCanvas(
            this.texts.fontFamily,
            this.texts.fontWeight,
            this.texts.fontSizeMultiplier * 0.23,
            4,
            0.2,
            this.texts.density,
            'center'
        )
        this.banner.mixStrength = uniform(0)

        // Material
        const material = new MeshDefaultMaterial({
            colorNode: this.texts.baseColor,
            hasWater: false,
            alphaNode: texture(this.banner.textCanvas.texture).r,
            transparent: true
        })
        
        const baseOutput = material.outputNode
        
        material.outputNode = Fn(() =>
        {
            return vec4(
                mix(
                    mix(
                        baseOutput.rgb,
                        this.texts.baseColor,
                        this.shadeMix.texts.mixUniform
                    ),
                    this.texts.baseColor.mul(1.5),
                    this.banner.mixStrength
                ),
                baseOutput.a
            )
        })()

        // Mesh
        this.banner.textMesh.castShadow = false
        this.banner.textMesh.receiveShadow = false
        this.banner.textMesh.material = material

        // Intersect
        const intersect = this.references.items.get('intersectUrl')[0]
        intersect.visible = false
 
        this.banner.intersect = this.game.rayCursor.addIntersect({
            active: false,
            shape: intersect,
            onClick: () =>
            {
                this.banner.activate()
            },
            onEnter: () =>
            {
                this.banner.mixStrength.value = 1
            },
            onLeave: () =>
            {
                this.banner.mixStrength.value = 0
            }
        })

        // Update
        this.banner.update = (direction) =>
        {
            if(this.banner.status === 'hiding')
                return

            this.banner.status = 'hiding'

            const rotationDirection = direction === ProjectsArea.DIRECTION_NEXT ? - 1 : 1

            this.banner.inner.rotation.x = 0
            gsap.to(this.banner.inner.rotation, { x: Math.PI * rotationDirection, duration: 1, delay: 0.3, ease: 'power2.in', overwrite: true, onComplete: () =>
            {
                this.banner.status = 'visible'

                gsap.to(this.banner.inner.rotation, { x: Math.PI * 2 * rotationDirection, duration: 1, delay: 0, ease: 'back.out(2)', overwrite: true })

                this.banner.refresh()
            } })
        }

        // Redesenha sem animar
        this.banner.refresh = () =>
        {
            const text = this.getMissingCount() ? `Convite ${this.navigation.index + 1} de ${convites.length}` : 'Soltar os fogos'
            this.banner.textCanvas.updateText(text)

            const ratio = this.banner.textCanvas.getMeasure().width / this.texts.density
            this.banner.panel.scale.x = ratio + 0.2
        }

        // Activate
        this.banner.activate = () =>
        {
            const missing = this.getMissingCount()

            if(missing)
            {
                showNotice('Portal 2027', final.bloqueado(missing), 'invites')
                return
            }

            this.close()
            gsap.delayedCall(1.5, () =>
            {
                this.game.world.fireworks.launch()
            })
        }

        this.game.achievements.events.on('reset', () =>
        {
            this.banner.refresh()
        })
    }

    setBlackBoard()
    {
        this.blackBoard = {}
        this.blackBoard.active = true
        this.blackBoard.group = this.references.items.get('blackBoard')[0]
        this.blackBoard.parent = this.blackBoard.group.parent

        // Jump timeline
        this.blackBoard.timeline = gsap.timeline({
            repeat: -1,
            repeatDelay: 5,
            paused: true,
            onRepeat: () =>
            {
                if(this.state === ProjectsArea.STATE_CLOSED || this.state === ProjectsArea.STATE_CLOSING || !this.blackBoard.active)
                    this.blackBoard.timeline.pause()
            }
        })

        this.blackBoard.timeline.to(this.blackBoard.group.position, { y: 0.25, ease: 'power2.out', duration: 0.7 }, 0 + 2)
        this.blackBoard.timeline.to(this.blackBoard.group.position, { y: 0, ease: 'power2.in', duration: 0.7 }, 0.7 + 2)

        this.blackBoard.timeline.to(this.blackBoard.group.rotation, { x: 0.1, duration: 0.15 }, 0 + 2)
        this.blackBoard.timeline.to(this.blackBoard.group.rotation, { x: -0.1, duration: 0.3 }, 0.15 + 2)
        this.blackBoard.timeline.to(this.blackBoard.group.rotation, { x: 0.1, duration: 0.3 }, 0.45 + 2)
        this.blackBoard.timeline.to(this.blackBoard.group.rotation, { x: -0.1, duration: 0.3 }, 0.75 + 2)
        this.blackBoard.timeline.to(this.blackBoard.group.rotation, { x: 0, duration: 0.3 }, 1.05 + 2)

        // Labels
        this.blackBoard.labelsGamepadPlaystation = this.references.items.get('blackboardLabelsGamepadPlaystation')[0]
        this.blackBoard.labelsGamepadXbox = this.references.items.get('blackboardLabelsGamepadXbox')[0]
        this.blackBoard.labelsMouseKeyboard = this.references.items.get('blackboardLabelsMouseKeyboard')[0]
        this.blackBoard.labelsGamepadPlaystation.castShadow = false
        this.blackBoard.labelsGamepadXbox.castShadow = false
        this.blackBoard.labelsMouseKeyboard.castShadow = false
        this.blackBoard.labelsGamepadPlaystation.visible = false
        this.blackBoard.labelsGamepadXbox.visible = false
        
        this.game.inputs.events.on('modeChange', () =>
        {
            if(this.game.inputs.mode === Inputs.MODE_GAMEPAD)
            {
                if(this.game.inputs.gamepad.type === 'xbox')
                {
                    this.blackBoard.labelsGamepadXbox.visible = true
                    this.blackBoard.labelsGamepadPlaystation.visible = false
                }
                else
                {
                    this.blackBoard.labelsGamepadXbox.visible = false
                    this.blackBoard.labelsGamepadPlaystation.visible = true
                }
                this.blackBoard.labelsMouseKeyboard.visible = false

                this.blackBoard.parent.add(this.blackBoard.group)
            }
            else if(this.game.inputs.mode === Inputs.MODE_MOUSEKEYBOARD)
            {
                this.blackBoard.labelsGamepadXbox.visible = false
                this.blackBoard.labelsGamepadPlaystation.visible = false
                this.blackBoard.labelsMouseKeyboard.visible = true
                this.blackBoard.parent.add(this.blackBoard.group)
            }
            else if(this.game.inputs.mode === Inputs.MODE_TOUCH)
            {
                this.blackBoard.parent.remove(this.blackBoard.group)
            }
        })

        this.game.inputs.gamepad.events.on('typeChange', () =>
        {
            if(this.game.inputs.mode === Inputs.MODE_GAMEPAD)
            {
                if(this.game.inputs.gamepad.type === 'xbox')
                {
                    this.blackBoard.labelsGamepadXbox.visible = true
                    this.blackBoard.labelsGamepadPlaystation.visible = false
                }
                else
                {
                    this.blackBoard.labelsGamepadXbox.visible = false
                    this.blackBoard.labelsGamepadPlaystation.visible = true
                }
            }
        })
    }

    setOven()
    {
        this.oven = {}

        // Blower
        this.oven.blower = this.references.items.get('blower')[0]

        // Charcoal
        this.oven.charcoal = this.references.items.get('charcoal')[0]

        this.oven.threshold = uniform(0.2)

        const alphaNode = Fn(() =>
        {
            const baseUv = uv()

            const voronoi = texture(
                this.game.noises.voronoi,
                baseUv
            ).g

            voronoi.subAssign(this.oven.threshold)

            return voronoi
        })()

        const material = new MeshDefaultMaterial({
            colorNode: color(0x6F6A87),
            alphaNode: alphaNode,
            hasWater: false,
            hasLightBounce: false
        })

        this.oven.charcoal.material = material

        // Debug
        this.oven.thresholdBinding = this.game.debug.addManualBinding(
            this.debugPanel,
            this.oven.threshold,
            'value',
            { label: 'ovenThreshold', min: 0, max: 1, step: 0.001 },
            () => - Math.sin(this.game.ticker.elapsedScaled - 0.5) * 0.1 + 0.25
        )
    }

    setGrinder()
    {
        this.grinder = this.references.items.get('grinder')[0]
    }

    setAnvil()
    {
        this.anvil = {}
        this.anvil.frequency = 1
        this.anvil.loopTime = 0
        
        // Hammer
        this.anvil.hammer = this.references.items.get('hammer')[0]
        this.anvil.hammer.rotation.reorder('ZXY')

        // Blade
        this.anvil.blade = this.references.items.get('blade')[0]

        const material = new MeshDefaultMaterial({
            colorNode: color('#a88c7f')
        })
        
        const colorA = uniform(color('#ff8641'))
        const colorB = uniform(color('#ff3e00'))
        const intensity = uniform(1.7)

        const baseOutput = material.outputNode
        material.outputNode = Fn(() =>
        {
            const baseUv = uv(1).toVar()

            const emissiveColor = mix(colorA, colorB, uv().sub(0.5).length().mul(10))
            const emissiveOutput = emissiveColor.div(luminance(emissiveColor)).mul(intensity)

            const mixStrength = baseUv.y.smoothstep(0.4, 0.9)
            const output = mix(baseOutput.rgb, emissiveOutput, mixStrength)

            return vec4(output.rgb, 1)
        })()

        this.anvil.blade.material = material
    }

    setAchievement()
    {
        this.events.on('boundingIn', () =>
        {
            this.game.achievements.setProgress('areas', 'projects')
        })
    }

    open()
    {
        if(this.state === ProjectsArea.STATE_OPEN || this.state === ProjectsArea.STATE_OPENING)
            return

        // State
        this.state = ProjectsArea.STATE_OPENING

        if(this.stateTransition)
            this.stateTransition.kill()

        this.stateTransition = gsap.delayedCall(1.5, () =>
        {
            this.state = ProjectsArea.STATE_OPEN
            this.stateTransition = null
        })

        // Inputs filters
        this.game.inputs.filters.delete('wandering')
        this.game.inputs.filters.add('cinematic')

        // View cinematic
        this.game.view.cinematic.start(this.cinematic.position, this.cinematic.target)

        // Interactive point
        this.game.interactivePoints.temporaryHide()

        // Shade mix
        gsap.to(this.shadeMix.images.mixUniform, { value: this.shadeMix.images.max, duration: 2, ease: 'power2.inOut', overwrite: true })
        gsap.to(this.shadeMix.texts.mixUniform, { value: this.shadeMix.texts.max, duration: 2, ease: 'power2.inOut', overwrite: true })

        // Board
        if(this.blackBoard.active)
        {
            this.blackBoard.timeline.repeat(-1)
            this.blackBoard.timeline.resume()
        }

        // Cursor
        for(const item of this.pagination.items)
            item.intersect.active = true

        this.adjacents.next.intersect.active = true
        this.adjacents.previous.intersect.active = true
        this.pagination.previousIntersect.active = true
        this.pagination.nextIntersect.active = true
        this.banner.intersect.active = true

        // Deactivate physical vehicle
        this.game.physicalVehicle.deactivate()

        // Buttons
        this.game.inputs.interactiveButtons.clearItems()
        this.game.inputs.interactiveButtons.addItems(['previous', 'next', 'open', 'close'])

        // Sound
        const sound = this.game.audio.groups.get('click')
        if(sound)
            sound.play(true)

        // Achievements
        this.markAsSeen()
        this.banner.refresh()
    }

    close()
    {
        if(this.state === ProjectsArea.STATE_CLOSED || this.state === ProjectsArea.STATE_CLOSING)
            return

        // State
        this.state = ProjectsArea.STATE_CLOSING

        if(this.stateTransition)
            this.stateTransition.kill()

        this.stateTransition = gsap.delayedCall(1.5, () =>
        {
            this.state = ProjectsArea.STATE_CLOSED
            this.stateTransition = null
        })

        // Input filters
        this.game.inputs.filters.delete('cinematic')
        this.game.inputs.filters.add('wandering')

        // View cinematic
        this.game.view.cinematic.end()

        // Shade mix
        gsap.to(this.shadeMix.images.mixUniform, { value: this.shadeMix.images.min, duration: 1.5, ease: 'power2.inOut', overwrite: true })
        gsap.to(this.shadeMix.texts.mixUniform, { value: this.shadeMix.texts.min, duration: 1.5, ease: 'power2.inOut', overwrite: true })

        // Interactive point
        gsap.delayedCall(1, () =>
        {
            this.game.interactivePoints.recover()
        })

        // Cursor
        for(const item of this.pagination.items)
            item.intersect.active = false

        this.adjacents.next.intersect.active = false
        this.adjacents.previous.intersect.active = false
        this.pagination.previousIntersect.active = false
        this.pagination.nextIntersect.active = false
        this.banner.intersect.active = false

        // Activate physical vehicle
        this.game.physicalVehicle.activate()
            
        // Buttons
        this.game.inputs.interactiveButtons.clearItems([])

        // Sound
        const sound = this.game.audio.groups.get('click')
        if(sound)
            sound.play(false)
    }

    previous()
    {
        this.browse(-1, ProjectsArea.DIRECTION_PREVIOUS)
    }

    next()
    {
        this.browse(1, ProjectsArea.DIRECTION_NEXT)
    }

    browse(offset, direction)
    {
        if(this.state === ProjectsArea.STATE_CLOSED || this.state === ProjectsArea.STATE_CLOSING)
            return

        this.showInvite(this.navigation.index + offset, direction)
    }

    showInvite(index, direction, silent = false)
    {
        const count = convites.length

        // Save
        this.navigation.index = (index + count) % count
        this.navigation.current = convites[this.navigation.index]
        this.navigation.previous = convites[(this.navigation.index - 1 + count) % count]
        this.navigation.next = convites[(this.navigation.index + 1) % count]

        // Antes da faixa, para ela já contar este convite
        if(this.state === ProjectsArea.STATE_OPEN || this.state === ProjectsArea.STATE_OPENING)
        {
            this.markAsSeen()
            this.blackBoard.active = false
        }

        // Update components
        this.adjacents.update()
        this.title.update(direction)
        this.banner.update(direction)
        this.images.update(direction)
        this.pagination.update()

        // Sounds
        if(!silent)
        {
            this.game.audio.groups.get('click').play()
            this.game.audio.groups.get('assemble').play()
            this.game.audio.groups.get('slide').play()
        }
    }

    markAsSeen()
    {
        this.game.achievements.setProgress('invites', this.navigation.current.id)
    }

    getMissingCount()
    {
        // Lido na hora: zerar as conquistas troca o Set
        return Math.max(0, convites.length - this.game.achievements.groups.get('invites').progress.size)
    }

    update()
    {
        // Oven
        this.oven.blower.scale.y = (Math.sin(this.game.ticker.elapsedScaled) * 0.2 + 0.8)
        this.oven.thresholdBinding.update()

        // Grinder
        this.grinder.rotation.z = - this.game.ticker.elapsedScaled * 0.75

        // Anvil
        const time = this.game.ticker.elapsedScaled * this.anvil.frequency + Math.PI * 0.25
        this.anvil.hammer.rotation.x = Math.pow(1 - Math.abs(Math.sin(time)), 5) - 1

        // Anvil sound
        const loopTime = ((time) / Math.PI) % 1
        if(loopTime < this.anvil.loopTime)
            this.sounds.anvil.play()

        this.anvil.loopTime = loopTime
    }
}
