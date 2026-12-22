import * as THREE from 'three/webgpu'
import { Game } from '../../Game.js'
import { lerp, segmentCircleIntersection } from '../../utilities/maths.js'
import { InteractivePoints } from '../../InteractivePoints.js'
import gsap from 'gsap'
import { Player } from '../../Player.js'
import { MeshDefaultMaterial } from '../../Materials/MeshDefaultMaterial.js'
import { add, color, float, Fn, max, mix, normalGeometry, objectPosition, PI, positionGeometry, positionWorld, rotateUV, sin, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'
import { alea } from 'seedrandom'
import { Area } from './Area.js'
import { timeToRaceString } from '../../utilities/time.js'
import { storage } from '../../utilities/storage.js'
import { isFastFinish } from '../../utilities/achievementRules.js'

export class CircuitArea extends Area
{
    static STATE_PENDING = 1
    static STATE_STARTING = 2
    static STATE_RUNNING = 3
    static STATE_ENDING = 4

    constructor(model)
    {
        super(model)

        // Debug
        if(this.game.debug.active)
        {
            this.debugPanel = this.game.debug.panel.addFolder({
                title: '🛞 Circuit',
                expanded: false,
            })
        }

        this.state = CircuitArea.STATE_PENDING

        this.setSounds()
        this.setStartPosition()
        this.setStartingLights()
        this.setTimer()
        this.setCheckpoints()
        this.setResetObjects()
        this.setObstacles()
        this.setRoad()
        this.setRails()
        this.setInteractivePoint()
        this.setStartAnimation()
        this.setRespawn()
        this.setBounds()
        this.setAirDancers()
        this.setBanners()
        this.setRecords()
        this.setMenu()
        this.setEndModal()
        this.setLeaderboard()
        this.setLeaderboardLabel()
        this.setLeaderboardTitle()
        this.setPodium()
        this.setAchievement()

        this.game.materials.getFromName('circuitBrand').map.minFilter = THREE.LinearFilter
        this.game.materials.getFromName('circuitBrand').map.magFilter = THREE.LinearFilter
    }

    setSounds()
    {
        this.sounds = {}

        this.sounds.countdown1 = this.game.audio.register({
            path: 'sounds/circuit/countdown/Game Start Countdown 31-1.mp3',
            autoplay: false,
            loop: false,
            volume: 0.5,
            antiSpam: 0.1
        })

        this.sounds.countdown2 = this.game.audio.register({
            path: 'sounds/circuit/countdown/Game Start Countdown 31-2.mp3',
            autoplay: false,
            loop: false,
            volume: 0.5,
            antiSpam: 0.1
        })

        this.sounds.checkpoint = this.game.audio.register({
            path: 'sounds/circuit/checkpoint/Win Score 1.mp3',
            autoplay: false,
            loop: false,
            volume: 0.5,
            antiSpam: 0.1,
            onPlay: (item, reachedCount) =>
            {
                item.rate = 1 + (reachedCount - 1) * 0.06
            }
        })

        this.sounds.finish = this.game.audio.register({
            path: 'sounds/circuit/finish/Big Win Fanfare 2.mp3',
            autoplay: false,
            loop: false,
            volume: 0.5,
            antiSpam: 0.1
        })

        this.sounds.applause = this.game.audio.register({
            path: 'sounds/circuit/applause/huge win.mp3',
            autoplay: false,
            loop: false,
            volume: 0.5,
            antiSpam: 0.1
        })
    }

    setStartPosition()
    {
        const baseStart = this.references.items.get('start')[0]

        this.startPosition = {}
        this.startPosition.position = baseStart.position.clone()
        this.startPosition.rotation = baseStart.rotation.y
    }

    setStartingLights()
    {
        this.startingLights = {}
        this.startingLights.mesh = this.references.items.get('startingLights')[0]
        this.startingLights.mesh.visible = false
        this.startingLights.redMaterial = this.game.materials.getFromName('emissiveOrangeRadialGradient')
        this.startingLights.greenMaterial = this.game.materials.getFromName('emissiveGreenRadialGradient')
        this.startingLights.baseZ = this.startingLights.mesh.position.z

        // this.startingLights.mesh.visible = true
        // this.startingLights.mesh.position.z = this.startingLights.baseZ + 0.03
        // this.startingLights.mesh.material = this.startingLights.greenMaterial
        
        this.startingLights.reset = () =>
        {
            this.startingLights.mesh.visible = false
            this.startingLights.mesh.material = this.startingLights.redMaterial
        }
    }

    setTimer()
    {
        this.timer = {}

        this.timer.visible = true
        this.timer.startTime = 0
        this.timer.elapsedTime = 0
        this.timer.running = false
        this.timer.group = this.references.items.get('timer')[0]
        this.timer.group.rotation.y = Math.PI * 0.1
        this.timer.group.visible = false
        this.timer.defaultPosition = this.timer.group.position.clone()

        // Digits
        {
            this.timer.digits = {}
            this.timer.digits.ratio = 6
            this.timer.digits.height = 32
            this.timer.digits.width = 32 * 6
            
            // Canvas
            const font = `700 ${this.timer.digits.height}px "Nunito"`

            const canvas = document.createElement('canvas')
            canvas.style.position = 'fixed'
            canvas.style.zIndex = 999
            canvas.style.top = 0
            canvas.style.left = 0
            // document.body.append(canvas)

            const context = canvas.getContext('2d')
            context.font = font

            canvas.width = this.timer.digits.height * this.timer.digits.ratio
            canvas.height = this.timer.digits.height

            context.fillStyle = '#000000'
            context.fillRect(0, 0, canvas.width, canvas.height)

            context.font = font
            context.fillStyle = '#ffffff'
            context.textAlign = 'center'
            context.textBaseline = 'middle'
            context.fillText('00:00:000', this.timer.digits.width * 0.5, this.timer.digits.height * 0.5)
            this.timer.digits.context = context

            // Texture
            const texture = new THREE.Texture(canvas)
            texture.minFilter = THREE.LinearFilter
            texture.magFilter = THREE.LinearFilter
            texture.generateMipmaps = false

            this.timer.digits.texture = texture

            // Digits
            const geometry = new THREE.PlaneGeometry(this.timer.digits.ratio, 1)
            const material = new THREE.MeshBasicNodeMaterial({
                alphaMap: this.timer.digits.texture,
                alphaTest: 0.5
            })
            const mesh = new THREE.Mesh(geometry, material)
            mesh.scale.setScalar(0.5)
            this.timer.group.add(mesh)
        }

        // Write
        this.timer.write = (text) =>
        {
            this.timer.digits.context.fillStyle = '#000000'
            this.timer.digits.context.fillRect(0, 0, this.timer.digits.width, this.timer.digits.height)
            
            this.timer.digits.context.fillStyle = '#ffffff'
            this.timer.digits.context.fillText(text, this.timer.digits.width * 0.5, this.timer.digits.height * 0.5)

            this.timer.digits.texture.needsUpdate = true
        }

        // Show
        this.timer.show = () =>
        {
            this.timer.visible = true

            this.timer.write('00:00:000')

            this.timer.group.position.copy(this.game.player.position)
            this.timer.group.position.y = 2.5
            this.timer.group.scale.setScalar(1)

            this.timer.group.visible = true
        }

        // Hide
        this.timer.hide = () =>
        {
            const value = { scale: 1 }

            gsap.to(
                value,
                {
                    scale: 0,
                    duration: 1,
                    ease: 'back.in(2)',
                    onUpdate: () =>
                    {
                        this.timer.group.scale.setScalar(value.scale)
                    },
                    // onComplete: () =>
                    // {
                    //     this.timer.group.visible = false
                    // }
                }
            )
            
            this.timer.visible = false
        }

        // Start
        this.timer.start = () =>
        {
            this.timer.running = true

            this.timer.startTime = this.game.ticker.elapsed
        }

        // End
        this.timer.end = () =>
        {
            this.timer.running = false
            this.timer.elapsedTime = this.game.ticker.elapsed - this.timer.startTime

            const formatedTime = timeToRaceString(this.timer.elapsedTime)
            this.timer.write(formatedTime)
        }

        // Update
        this.timer.update = () =>
        {
            // Group > Follow car
            const target = new THREE.Vector3()

            if(this.state === CircuitArea.STATE_PENDING)
            {
                target.x = this.timer.defaultPosition.x
                target.y = 2.5
                target.z = this.timer.defaultPosition.z
            }
            else
            {
                target.x = this.game.player.position.x - 2
                target.y = 2.5
                target.z = this.game.player.position.z + 1
            }
            
            this.timer.group.position.lerp(target, this.game.ticker.deltaScaled * 5)
            // this.timer.group.position.z = this.game.player.position2.y

            // Digits
            if(this.timer.running)
            {
                this.timer.elapsedTime = this.game.ticker.elapsed - this.timer.startTime
                this.timer.write(timeToRaceString(this.timer.elapsedTime))
            }
        }
    }

    setCheckpoints()
    {
        this.checkpoints = {}
        this.checkpoints.items = []
        this.checkpoints.count = 0
        this.checkpoints.checkRadius = 2
        this.checkpoints.target = null
        this.checkpoints.last = null
        this.checkpoints.reachedCount = 0

        // Create checkpoints
        const baseCheckpoints = this.references.items.get('checkpoints').sort((a, b) => a.name.localeCompare(b.name))

        let i = 0
        for(const baseCheckpoint of baseCheckpoints)
        {
            const checkpoint = {}

            baseCheckpoint.rotation.reorder('YXZ')
            baseCheckpoint.visible = false

            checkpoint.index = i
            checkpoint.position = baseCheckpoint.position.clone()
            checkpoint.rotation = baseCheckpoint.rotation.y
            checkpoint.scale = baseCheckpoint.scale.x * 0.5
            
            // Respawn position
            checkpoint.respawnPosition = baseCheckpoint.position.clone()
            const direction = new THREE.Vector2(3, 0)
            direction.rotateAround(new THREE.Vector2(), checkpoint.rotation)
            checkpoint.respawnPosition.x += direction.y
            checkpoint.respawnPosition.y = 4
            checkpoint.respawnPosition.z += direction.x

            // Center
            checkpoint.center = new THREE.Vector2(checkpoint.position.x, checkpoint.position.z)

            // Segment
            checkpoint.a = new THREE.Vector2(checkpoint.position.x - checkpoint.scale, checkpoint.position.z)
            checkpoint.b = new THREE.Vector2(checkpoint.position.x + checkpoint.scale, baseCheckpoint.position.z)

            checkpoint.a.rotateAround(checkpoint.center, - checkpoint.rotation)
            checkpoint.b.rotateAround(checkpoint.center, - checkpoint.rotation)

            // // Helpers
            // const helperA = new THREE.Mesh(
            //     new THREE.CylinderGeometry(0.1, 0.1, 2, 8, 1),
            //     new THREE.MeshBasicNodeMaterial({ color: 'yellow', wireframe: true })
            // )
            // helperA.position.x = checkpoint.a.x
            // helperA.position.z = checkpoint.a.y
            // this.game.scene.add(helperA)

            // const helperB = new THREE.Mesh(
            //     new THREE.CylinderGeometry(0.1, 0.1, 2, 8, 1),
            //     new THREE.MeshBasicNodeMaterial({ color: 'yellow', wireframe: true })
            // )
            // helperB.position.x = checkpoint.b.x
            // helperB.position.z = checkpoint.b.y
            // this.game.scene.add(helperB)

            // Set target
            checkpoint.setTarget = () =>
            {
                this.checkpoints.target = checkpoint

                // Mesh
                this.checkpoints.doorTarget.scaleUniform.value = checkpoint.scale
                this.checkpoints.doorTarget.mesh.visible = true
                this.checkpoints.doorTarget.mesh.position.copy(checkpoint.position)
                this.checkpoints.doorTarget.mesh.rotation.y = checkpoint.rotation
                this.checkpoints.doorTarget.mesh.scale.x = checkpoint.scale
            }

            // Reach
            checkpoint.reach = () =>
            {
                // Not target
                if(checkpoint !== this.checkpoints.target)
                    return

                // Confetti
                if(this.game.world.confetti)
                {
                    this.game.world.confetti.pop(new THREE.Vector3(checkpoint.a.x, 0, checkpoint.a.y))
                    this.game.world.confetti.pop(new THREE.Vector3(checkpoint.b.x, 0, checkpoint.b.y))
                }

                // Mesh
                this.checkpoints.doorReached.scaleUniform.value = checkpoint.scale
                this.checkpoints.doorReached.mesh.visible = true
                this.checkpoints.doorReached.mesh.position.copy(checkpoint.position)
                this.checkpoints.doorReached.mesh.rotation.y = checkpoint.rotation
                this.checkpoints.doorReached.mesh.scale.x = checkpoint.scale
                
                // Update reach count and last
                this.checkpoints.last = checkpoint
                this.checkpoints.reachedCount++

                // Sound
                this.sounds.checkpoint.play(this.checkpoints.reachedCount)

                // Final checkpoint (start line)
                if(this.checkpoints.reachedCount === this.checkpoints.count + 2)
                {
                    this.finish()
                }

                // Next checkpoint
                else
                {
                    const newTarget = this.checkpoints.items[this.checkpoints.reachedCount % (this.checkpoints.count + 1)]
                    newTarget.setTarget()
                }
                
                // No more target
                this.checkpoints.target
            }

            this.checkpoints.count = this.checkpoints.items.length

            // Save
            this.checkpoints.items.push(checkpoint)

            i++
        }

        // Checkpoint doors
        const doorIntensity = uniform(2)
        const doorOutputColor = Fn(([doorColor, doorScale]) =>
        {
            const baseUv = uv()

            const squaredUV = baseUv.toVar()
            squaredUV.y.subAssign(this.game.ticker.elapsedScaledUniform.mul(0.2))
            squaredUV.mulAssign(vec2(
                doorScale,
                1
            ).mul(2))

            const stripes = squaredUV.x.add(squaredUV.y).fract().step(0.5)

            const alpha = baseUv.y.oneMinus().mul(stripes)

            return vec4(doorColor.mul(doorIntensity), alpha)
        })

        const doorGeometry = new THREE.PlaneGeometry(2, 2)

        {
            this.checkpoints.doorTarget = {}
            this.checkpoints.doorTarget.scaleUniform = uniform(2)
            this.checkpoints.doorTarget.color = uniform(color('#32ffc1'))

            const material = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide })
            material.outputNode = doorOutputColor(this.checkpoints.doorTarget.color, this.checkpoints.doorTarget.scaleUniform)
            
            const mesh = new THREE.Mesh(doorGeometry, material)
            mesh.scale.x = 1
            mesh.castShadow = false
            mesh.receiveShadow = false
            mesh.material = material
            mesh.visible = false
            this.game.scene.add(mesh)

            this.checkpoints.doorTarget.mesh = mesh
        }

        {
            this.checkpoints.doorReached = {}
            this.checkpoints.doorReached.scaleUniform = uniform(2)
            this.checkpoints.doorReached.color = uniform(color('#cbff62'))
            
            const material = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide })
            material.outputNode = doorOutputColor(this.checkpoints.doorReached.color, this.checkpoints.doorReached.scaleUniform)
            
            const mesh = new THREE.Mesh(doorGeometry, material)
            mesh.scale.x = 1
            mesh.castShadow = false
            mesh.receiveShadow = false
            mesh.material = material
            mesh.visible = false
            this.game.scene.add(mesh)

            this.checkpoints.doorReached.mesh = mesh
        }

        // Debug
        if(this.game.debug.active)
        {
            const debugPanel = this.debugPanel.addFolder({ title: 'checkpoints' })
            this.game.debug.addThreeColorBinding(debugPanel, this.checkpoints.doorTarget.color.value, 'targetColor')
            this.game.debug.addThreeColorBinding(debugPanel, this.checkpoints.doorReached.color.value, 'reachedColor')
            
            debugPanel.addBinding(doorIntensity, 'value', { label: 'intensity', min: 0, max: 5, step: 0.01 })
        }
    }

    setResetObjects()
    {
        this.resetObjects = {}
        this.resetObjects.items = []

        const baseObjects = this.references.items.get('objects')

        for(const baseObject of baseObjects)
        {

            this.resetObjects.items.push(baseObject.userData.object)
        }

        this.resetObjects.reset = () =>
        {
            for(const object of this.resetObjects.items)
                this.game.objects.resetObject(object)
        }
    }

    setObstacles()
    {
        this.obstacles = {}
        this.obstacles.items = []
        
        const baseObstacles = this.references.items.get('obstacles')

        let i = 0
        for(const baseObstacle of baseObstacles)
        {
            const obstacle = {}
            obstacle.object = baseObstacle.userData.object
            obstacle.osciliationOffset = - i * 1
            obstacle.basePosition = obstacle.object.visual.object3D.position.clone()

            this.obstacles.items.push(obstacle)

            i++
        }
    }
 
    setRoad()
    {
        this.roadBody = this.references.items.get('road')[0].userData.object.physical.body
        this.roadBody.setEnabled(false)
    }
    
    setRails()
    {
        this.rails = {}
        
        const railsMesh = this.references.items.get('rails')[0]
        railsMesh.material = railsMesh.material.clone()
        railsMesh.material.side = THREE.DoubleSide

        this.rails.object = railsMesh.userData.object
        
        this.rails.activate = () =>
        {
            this.game.objects.enable(this.rails.object)
        }
        
        this.rails.deactivate = () =>
        {
            this.game.objects.disable(this.rails.object)
        }

        this.rails.deactivate()
    }

    setInteractivePoint()
    {
        this.interactivePoint = this.game.interactivePoints.create(
            this.references.items.get('interactivePoint')[0].position,
            'Começar corrida!',
            InteractivePoints.ALIGN_RIGHT,
            InteractivePoints.STATE_CONCEALED,
            () =>
            {
                // Sound
                const sound = this.game.audio.groups.get('click')
                if(sound)
                    sound.play(true)

                this.restart()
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

    setStartAnimation()
    {
        this.startAnimation = {}
        this.startAnimation.timeline = gsap.timeline({ paused: true })
        this.startAnimation.interDuration = 2
        this.startAnimation.endCallback = null

        this.startAnimation.timeline.add(() =>
        {
            this.sounds.countdown1.play()
            this.startingLights.mesh.visible = true
            this.startingLights.mesh.position.z = this.startingLights.baseZ + 0.01
        })
        this.startAnimation.timeline.add(gsap.delayedCall(this.startAnimation.interDuration, () =>
        {
            this.sounds.countdown1.play()
            this.startingLights.mesh.position.z = this.startingLights.baseZ + 0.02
        }))
        this.startAnimation.timeline.add(gsap.delayedCall(this.startAnimation.interDuration, () =>
        {
            this.sounds.countdown1.play()
            this.startingLights.mesh.position.z = this.startingLights.baseZ + 0.03
        }))
        this.startAnimation.timeline.add(gsap.delayedCall(this.startAnimation.interDuration, () =>
        {
            this.sounds.countdown2.play()
            this.startingLights.mesh.material = this.startingLights.greenMaterial

            if(typeof this.startAnimation.endCallback === 'function')
                this.startAnimation.endCallback()
        }))
        this.startAnimation.timeline.add(gsap.delayedCall(this.startAnimation.interDuration, () =>
        {
        }))

        this.startAnimation.start = (endCallback) =>
        {
            this.startAnimation.endCallback = endCallback
            this.startAnimation.timeline.seek(0)
            this.startAnimation.timeline.play()
        }
    }

    setRespawn()
    {
        this.game.inputs.addActions([
            { name: 'circuitRestart', categories: [ 'racing' ], keys: [ 'Keyboard.KeyR', 'Gamepad.select' ] },
        ])

        // Reset
        this.game.inputs.events.on('circuitRestart', (action) =>
        {
            if(action.active)
                this.restart()
        })
    }

    respawn()
    {
        if(this.state !== CircuitArea.STATE_RUNNING)
            return

        // Player > Lock
        this.game.player.state = Player.STATE_LOCKED

        // Respawn position and rotation
        const position = new THREE.Vector3()
        let rotation = 0

        if(this.checkpoints.last)
        {
            position.copy(this.checkpoints.last.respawnPosition)
            rotation = this.checkpoints.last.rotation + Math.PI * 0.5
        }
        else
        {
            position.copy(this.startPosition.position)
            rotation = this.startPosition.rotation
        }
    
        this.game.overlay.show(() =>
        {
            // Player > Unlock
            gsap.delayedCall(2, () =>
            {
                this.game.player.state = Player.STATE_DEFAULT
            })

            // Update physical vehicle
            this.game.physicalVehicle.moveTo(
                position,
                rotation
            )
            
            this.game.overlay.hide()
        })
    }

    setBounds()
    {
        this.bounds = {}
        this.bounds.threshold = 0
        this.bounds.isOut = false
    }

    setAirDancers()
    {
        const baseAirDancers = this.references.items.get('airDancers')
        const height = 5
        const colorNode = uniform(color('#d684ff'))

        const material = baseAirDancers[0].material.clone()

        const rotation = float(0).toVarying()
        const intensity = float(0).toVarying()
        
        material.positionNode = Fn(() =>
        {
            const newPosition = positionGeometry.toVar()

            const localTime = this.game.ticker.elapsedScaledUniform

            intensity.assign(
                localTime
                    .mul(0.34)
                    .sub(positionGeometry.y.div(height * 2))
                    .fract()
                    .sub(0.5)
                    .mul(2)
                    .abs()
            )

            const heightFade = positionGeometry.y.div(height)

            const rotation1 = sin(localTime.mul(0.678)).mul(0.7)
            const rotation2 = sin(localTime.mul(1.4)).mul(0.35)
            const rotation3 = sin(localTime.mul(2.4)).mul(0.2)
            rotation.assign(add(rotation1, rotation2, rotation3).mul(heightFade).mul(intensity).mul(this.game.wind.strength.remap(0, 1, 0.25, 1)))

            const rotationCenter = vec2(0, 0)
            newPosition.xy.assign(rotateUV(newPosition.xy, rotation, rotationCenter))
            
            return newPosition
        })()

        material.normalNode = Fn(() =>
        {
            const newNormalGeometry = normalGeometry.toVar()
            newNormalGeometry.xy.assign(rotateUV(newNormalGeometry.xy, rotation, vec2(0)))
            return newNormalGeometry
        })()

        // material.outputNode = Fn(() =>
        // {
        //     return vec4(vec3(intensity), 1)
        // })()

        for(const baseAirDancer of baseAirDancers)
        {
            baseAirDancer.material = material
        }

        // Debug
        if(this.game.debug.active)
        {
            const debugPanel = this.debugPanel.addFolder({ title: 'airDancers' })
            this.game.debug.addThreeColorBinding(debugPanel, colorNode.value, 'color')
            
            // debugPanel.addBinding(doorIntensity, 'value', { label: 'intensity', min: 0, max: 5, step: 0.01 })
        }
    }

    setBanners()
    {
        this.banners = this.references.items.get('banners')
    }

    setRecords()
    {
        // Tempos em milissegundos; qualquer valor inválido conta como "sem tempo"
        const read = (key) =>
        {
            const value = Number(storage.get(key))
            return Number.isFinite(value) && value > 0 ? value : null
        }

        this.records = {}
        this.records.best = read('circuitBest')
        this.records.last = read('circuitLast')

        this.records.format = (time) => time === null ? 'SEM TEMPO AINDA' : timeToRaceString(time / 1000)

        // Retorna true quando o tempo é o novo recorde
        this.records.add = (seconds) =>
        {
            const time = Math.round(seconds * 1000)
            const isRecord = this.records.best === null || time < this.records.best

            this.records.last = time
            storage.set('circuitLast', time)

            if(isRecord)
            {
                this.records.best = time
                storage.set('circuitBest', time)
            }

            this.menu.updateRecords()
            this.leaderboard.update()

            return isRecord
        }
    }

    setLeaderboard()
    {
        this.leaderboard = {}
        const resolution = 512

        // Canvas
        const font = `700 ${resolution / 14}px "Nunito"`

        const canvas = document.createElement('canvas')
        canvas.width = resolution
        canvas.height = resolution

        const context = canvas.getContext('2d')

        // Texture
        const textTexture = new THREE.Texture(canvas)
        textTexture.minFilter = THREE.LinearFilter
        textTexture.magFilter = THREE.LinearFilter
        textTexture.colorSpace = THREE.SRGBColorSpace
        textTexture.generateMipmaps = false

        const material = new MeshDefaultMaterial({
            colorNode: color('#463F35'),
            hasWater: false,
        })

        const baseOutput = material.outputNode

        material.outputNode = Fn(() =>
        {
            const text = texture(textTexture, uv(1))

            return vec4(
                mix(
                    baseOutput.rgb,
                    text.rgb.mul(1.3),
                    text.a
                ),
                baseOutput.a
            )
        })()

        const mesh = this.references.items.get('leaderboard')[0]
        mesh.material = material

        this.leaderboard.update = () =>
        {
            context.clearRect(0, 0, canvas.width, canvas.height)
            context.font = font
            context.textAlign = 'center'
            context.textBaseline = 'middle'

            const write = (text, line, fillStyle = '#ffffff') =>
            {
                context.fillStyle = fillStyle
                context.fillText(text, resolution * 0.5, resolution * line, resolution * 0.95)
            }

            if(this.records.best === null && this.records.last === null)
            {
                write('SEM TEMPO AINDA', 0.5)
            }
            else
            {
                write('MELHOR TEMPO', 0.22, '#ff87a2')
                write(this.records.format(this.records.best), 0.36)
                write('ÚLTIMO TEMPO', 0.6, '#ff87a2')
                write(this.records.format(this.records.last), 0.74)
            }

            textTexture.needsUpdate = true
        }

        this.leaderboard.update()

        // Redesenha quando a fonte terminar de carregar
        document.fonts.ready.then(this.leaderboard.update)
    }

    setLeaderboardLabel()
    {
        const width = 128
        const height = 32
        const font = `700 ${height / 1.75}px "Nunito"`

        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height

        const context = canvas.getContext('2d')

        // Texture
        const textTexture = new THREE.Texture(canvas)
        textTexture.minFilter = THREE.LinearFilter
        textTexture.magFilter = THREE.LinearFilter
        textTexture.generateMipmaps = false

        // Material
        const material = new MeshDefaultMaterial({
            colorNode: color('#463F35'),
            hasWater: false,
        })

        const baseOutput = material.outputNode

        material.outputNode = Fn(() =>
        {
            const text = texture(textTexture, uv(1)).r
            return vec4(
                mix(
                    baseOutput.rgb,
                    color('#ffffff').mul(1.3),
                    text
                ),
                baseOutput.a
            )
        })()

        const mesh = this.references.items.get('leaderboardReset')[0]
        mesh.material = material

        const draw = () =>
        {
            context.fillStyle = '#000000'
            context.fillRect(0, 0, width, height)

            context.fillStyle = '#ffffff'
            context.textAlign = 'center'
            context.textBaseline = 'middle'
            context.font = font
            context.fillText('zerar tempo', width * 0.5, height * 0.5, width - 4)

            textTexture.needsUpdate = true
        }

        draw()
        document.fonts.ready.then(draw)
    }

    setLeaderboardTitle()
    {
        const reference = this.references.items.get('leaderboardTitle')[0]
        const canvas = document.createElement('canvas')
        canvas.width = 512
        canvas.height = 96

        const context = canvas.getContext('2d')
        context.font = '900 84px "Nunito"'
        context.textAlign = 'center'
        context.textBaseline = 'middle'
        context.fillStyle = '#ffffff'
        context.fillText('RECORDES', canvas.width / 2, canvas.height / 2 + 6, canvas.width - 8)

        const map = new THREE.CanvasTexture(canvas)
        map.minFilter = THREE.LinearFilter
        map.generateMipmaps = false

        const material = new THREE.MeshBasicNodeMaterial({ transparent: true })
        material.outputNode = Fn(() =>
        {
            const strength = texture(map, uv()).a
            strength.lessThan(0.5).discard()

            return vec4(MeshDefaultMaterial.revealDiscardNodeBuilder(this.game, vec4(color('#ff9a45').mul(2.4), 1)), 1)
        })()

        const geometry = new THREE.PlaneGeometry(4.4, 4.4 * canvas.height / canvas.width)
        geometry.rotateX(- Math.PI / 2)

        const mesh = new THREE.Mesh(geometry, material)
        mesh.position.copy(reference.position)
        mesh.quaternion.copy(reference.quaternion)
        this.game.scene.add(mesh)
    }

    setPodium()
    {
        this.podium = {}
        this.podium.object = this.references.items.get('podium')[0].userData.object
        this.podium.confettiPositionA = this.references.items.get('podiumConfettiA')[0].position.clone()
        this.podium.confettiPositionB = this.references.items.get('podiumConfettiB')[0].position.clone()
        const respawn = this.game.respawns.getByName('circuit')
        this.podium.viewFocusPosition = respawn.position.clone()
        this.podium.viewFocusPosition.x -= 4
        this.podium.viewFocusPosition.y = 0
        this.podium.viewFocusPosition.z -= 3
        this.podium.confettiIndex = 0
        
        this.podium.popConfetti = () =>
        {
            if(!this.game.world.confetti)
                return
            
            this.game.world.confetti.pop(this.podium.confettiIndex % 2 === 0 ? this.podium.confettiPositionA : this.podium.confettiPositionB)
            this.podium.confettiIndex++
            
            if(!this.game.view.focusPoint.isTracking)
            {
                gsap.delayedCall(2 + Math.random() * 3, () =>
                {
                    this.podium.popConfetti()
                })
            }
        }

        this.podium.show = () =>
        {
            // Object
            this.game.objects.enable(this.podium.object)

            // View
            this.game.view.focusPoint.isTracking = false
            this.game.view.focusPoint.position.copy(this.podium.viewFocusPosition)

            // Confetti
            this.podium.popConfetti()
        }
        
        this.podium.hide = () =>
        {
            // Object
            this.game.objects.disable(this.podium.object)
        }

        this.podium.hide()
    }

    setMenu()
    {
        this.menu = {}
        this.menu.instance = this.game.menu.items.get('circuit')

        const content = this.menu.instance.contentElement
        this.menu.bestTimeElement = content.querySelector('.js-best-time')
        this.menu.lastTimeElement = content.querySelector('.js-last-time')
        this.menu.racingButtons = content.querySelector('.js-racing-buttons')

        this.menu.updateRecords = () =>
        {
            this.menu.bestTimeElement.textContent = this.records.format(this.records.best)
            this.menu.lastTimeElement.textContent = this.records.format(this.records.last)
        }

        this.menu.updateRecords()
        this.menu.instance.events.on('open', this.menu.updateRecords)

        // Restart button
        content.querySelector('.js-button-restart').addEventListener('click', (event) =>
        {
            event.preventDefault()

            this.restart()
            this.game.menu.close()
        })

        // End button
        content.querySelector('.js-button-end').addEventListener('click', (event) =>
        {
            event.preventDefault()

            this.finish(true)
            this.game.menu.close()
        })

        // Controls button
        content.querySelector('.js-button-controls').addEventListener('click', (event) =>
        {
            event.preventDefault()

            this.game.menu.open('controls')
        })
    }

    setEndModal()
    {
        this.endModal = {}
        this.endModal.instance = this.game.modals.items.get('circuit-end')
        this.endModal.timeElement = this.endModal.instance.element.querySelector('.js-time')
        this.endModal.bestTimeElement = this.endModal.instance.element.querySelector('.js-best-time')
        this.endModal.openCall = null

        this.endModal.show = (isRecord) =>
        {
            this.endModal.timeElement.textContent = timeToRaceString(this.timer.elapsedTime)
            this.endModal.bestTimeElement.textContent = this.records.format(this.records.best)
            this.endModal.instance.element.classList.toggle('is-new-record', isRecord)

            this.game.modals.open('circuit-end')
        }

        // Restart button
        this.endModal.instance.element.querySelector('.js-button-restart').addEventListener('click', (event) =>
        {
            event.preventDefault()

            this.restart()
            this.game.modals.close()
        })
    }

    restart()
    {
        // Durante o encerramento há um retorno agendado que derrubaria a nova corrida
        if(this.state === CircuitArea.STATE_STARTING || this.state === CircuitArea.STATE_ENDING)
            return

        // Modal da corrida anterior não pode abrir por cima da nova
        this.endModal.openCall?.kill()

        // Area frustum
        this.frustum.alwaysVisible = true

        // Timer
        this.timer.end()
            
        // State
        this.state = CircuitArea.STATE_STARTING

        // Corrida justa: o turbo do energético não vale na pista
        this.game.player.turbo = 0

        // Interactive point
        this.interactivePoint.hide()

        // Player > Lock
        this.game.player.state = Player.STATE_LOCKED

        // Inputs filters
        this.game.inputs.filters.clear()
        this.game.inputs.filters.add('racing')

        // Starting timeline
        this.startAnimation.timeline.pause()

        // Overlay > Show
        this.game.overlay.show(() =>
        {
            // Menu buttons
            this.menu.racingButtons.classList.add('is-active')

            // Update physical vehicle
            this.game.physicalVehicle.moveTo(
                this.startPosition.position,
                this.startPosition.rotation
            )

            // Deactivate terrain physics
            if(this.game.world.floor)
                this.game.world.floor.physical.body.setEnabled(false)
            
            // Activate road physics (better collision)
            this.roadBody.setEnabled(true)

            // Starting lights
            this.startingLights.reset()

            // Checkpoints
            this.checkpoints.doorReached.mesh.visible = false
            this.checkpoints.doorTarget.mesh.visible = false

            this.checkpoints.items[0].setTarget()

            this.checkpoints.reachedCount = 0
            this.checkpoints.last = null

            // Objects
            this.resetObjects.reset()

            // Crates (all crates in the world?)
            this.game.world.explosiveCrates.reset()

            // Weather
            this.game.weather.override.start(
                {
                    humidity: 0,
                    electricField: 0,
                    clouds: 0,
                    wind: 0
                },
                0
            )
    
            // Day cycles
            this.game.dayCycles.override.start(
                {
                    progress: 0.85,
                    fogNearRatio: 0.65,
                    fogFarRatio: 1.25
                },
                0
            )

            // Timer
            this.timer.show()

            // Rails
            this.rails.activate()

            // Podium => Hide
            this.podium.hide()

            // Overlay > Hide
            this.game.overlay.hide(() =>
            {
                // State
                this.state = CircuitArea.STATE_RUNNING

                // Start animation
                this.startAnimation.start(() =>
                {
                    // Player > Unlock
                    this.game.player.state = Player.STATE_DEFAULT

                    this.timer.start()
                })

            })
        })
    }

    setAchievement()
    {
        this.events.on('boundingIn', () =>
        {
            this.game.achievements.setProgress('areas', 'circuit')
        })
    }

    finish(forced = false)
    {
        // Not running
        if(this.state !== CircuitArea.STATE_RUNNING)
            return
            
        // State
        this.state = CircuitArea.STATE_ENDING
        
        // Timer
        this.timer.end()
        if(forced)
            this.timer.hide()

        // Encerrar na largada não pode deixar a contagem continuar
        this.startAnimation.timeline.pause()

        // O recorde é salvo na chegada, antes da animação de saída
        const isRecord = forced ? false : this.records.add(this.timer.elapsedTime)

        // Checkpoints
        this.checkpoints.target = null
        this.checkpoints.doorTarget.mesh.visible = false

        // Sound
        if(!forced)
        {
            this.sounds.finish.play()
        }

        gsap.delayedCall(forced ? 1 : 4, () =>
        {
            // Overlay > Show
            this.game.overlay.show(() =>
            {
                // State
                this.state = CircuitArea.STATE_PENDING

                // Area frustum
                this.frustum.alwaysVisible = false

                // Menu buttons
                this.menu.racingButtons.classList.remove('is-active')

                // Interactive point
                this.interactivePoint.show()

                // Inputs filters
                this.game.inputs.filters.clear()
                this.game.inputs.filters.add('wandering')
                
                // Update physical vehicle
                const respawn = this.game.respawns.getByName('circuit')
                this.game.physicalVehicle.moveTo(respawn.position, respawn.rotation)

                // Encerrada antes da largada, o carro ainda estaria travado
                this.game.player.state = Player.STATE_DEFAULT

                // Activate terrain physics
                if(this.game.world.floor)
                    this.game.world.floor.physical.body.setEnabled(true)
                
                // Deactivate road physics
                this.roadBody.setEnabled(false)
        
                // Weather and day cycles
                this.game.weather.override.end(0)
                this.game.dayCycles.override.end(0)

                // Checkpoints
                this.checkpoints.doorReached.mesh.visible = false
                this.checkpoints.doorTarget.mesh.visible = false

                // Starting lights
                this.startingLights.reset()

                // Rails
                this.rails.deactivate()
                
                // Crates (all crates in the world?)
                this.game.world.explosiveCrates.reset()

                // Podium => Show
                if(!forced)
                    this.podium.show()

                // Achievement
                if(!forced)
                {
                    this.game.achievements.setProgress('circuitFinish', 1)

                    if(isFastFinish(this.timer.elapsedTime))
                        this.game.achievements.setProgress('circuitFinishFast', 1)
                }

                // Sound
                if(!forced)
                {
                    gsap.delayedCall(2, () =>
                    {
                        this.sounds.applause.play()
                    })
                }

                // End modal
                if(!forced)
                    this.endModal.openCall = gsap.delayedCall(1, () => this.endModal.show(isRecord))

                // Overlay > Hide
                this.game.overlay.hide(() =>
                {
                    // State
                    this.state = CircuitArea.STATE_PENDING
                })
            })
        })
    }

    update()
    {
        if(this.state === CircuitArea.STATE_RUNNING)
        {
            // Checkpoints
            for(const checkpoint of this.checkpoints.items)
            {
                const intersections = segmentCircleIntersection(
                    checkpoint.a.x,
                    checkpoint.a.y,
                    checkpoint.b.x,
                    checkpoint.b.y,
                    this.game.player.position2.x,
                    this.game.player.position2.y,
                    this.checkpoints.checkRadius
                )

                if(intersections.length)
                    checkpoint.reach()
            }

            // Obstacles
            for(const obstacle of this.obstacles.items)
            {
                const newPosition = obstacle.basePosition.clone()
                const osciliation = Math.sin(this.timer.elapsedTime * 1.25 + obstacle.osciliationOffset) * 5
                newPosition.z += osciliation
                
                obstacle.object.physical.body.setNextKinematicTranslation(newPosition)
                obstacle.object.needsUpdate = true
            }

            // If out of bounds
            if(this.game.player.position.y < this.bounds.threshold)
            {
                if(!this.bounds.isOut)
                {
                    this.bounds.isOut = true
                    this.respawn()
                }
            }
            else
            {
                this.bounds.isOut = false
            }
        }

        // Banners
        let i = 0
        for(const banner of this.banners)
        {
            const time = this.game.wind.localTime.value * 10 + i * 0.5
            const rotation = Math.sin(time) + Math.sin(time * 2.34) * 0.5 + Math.sin(time * 3.45) * 0.25
            banner.rotation.y = 0.5 + rotation * 0.5

            i++
        }

        // Timer
        this.timer.update()
    }
}