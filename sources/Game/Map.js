import { clamp } from 'three/src/math/MathUtils.js'
import { Game } from './Game.js'
import { GIFT_POSITIONS } from '../data/posicoes.js'

export class Map
{
    constructor()
    {
        this.game = Game.getInstance()

        this.initiated = false
        this.modal = this.game.modals.items.get('map')
        this.element = this.modal.element.querySelector('.js-map-container')

        this.setTrigger()
        this.setInputs()

        this.modal.events.on('open', () =>
        {
            if(!this.initiated)
                this.init()

            this.texture.update()
            this.gifts.update()
        })
    }

    init()
    {
        this.initiated = true
        
        this.setLocations()
        this.setGifts()
        this.setPlayer()
        this.setTexture()

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 14)
    }

    setLocations()
    {
        this.locations = {}
        this.locations.items = [
            { name: 'Conquistas', respawnName: 'achievements', offset: { x: 0, y: -0.01 } },
            { name: 'Boliche', respawnName: 'bowling', offset: { x: -0.08, y: -0.023 } },
            { name: 'Linha do<br /> tempo', respawnName: 'career', offset: { x: -0.052, y: -0.031 } },
            { name: 'Circuito', respawnName: 'circuit', offset: { x: 0.016, y: -0.038 } },
            { name: 'Árvore<br /> de Natal', respawnName: 'tree', offset: { x: 0, y: 0.002 } },
            { name: 'Biscoitos', respawnName: 'cookie', offset: { x: -0.019, y: 0.019 } },
            { name: 'Largada', respawnName: 'landing', offset: { x: 0.01, y: -0.031 } },
            { name: 'Monster', respawnName: 'monster', offset: { x: 0, y: -0.045 }, icon: 'ui/map/can.svg' },
            { name: 'Portal 2027', respawnName: 'projects', offset: { x: 0, y: -0.004 } },
        ]

        for(const item of this.locations.items)
        {
            const respawn = this.game.respawns.getByName(item.respawnName)
            const mapPosition = this.worldToMap(respawn.position)

            // HTML
            const html = /* html */`
                ${item.icon ? `<img class="icon" src="${item.icon}" alt="">` : '<div class="pin"></div>'}
                <div class="name-container">
                    <div class="name">${item.name}</div>
                </div>
            `

            const element = document.createElement('div')
            element.classList.add('location')
            element.innerHTML = html
            element.style.left = `${(mapPosition.x + item.offset.x)* 100}%`
            element.style.top = `${(mapPosition.y + item.offset.y)* 100}%`
            element.style.zIndex = Math.round(mapPosition.y * 1000)
            
            this.element.append(element)

            element.addEventListener('click', () =>
            {
                this.game.player.respawn(item.respawnName, () =>
                {
                    this.game.view.focusPoint.isTracking = true
                })
                this.game.modals.close()
            })
        }
    }
    
    // Só os presentes que faltam. São uma dica: clicar neles não leva até lá.
    setGifts()
    {
        this.gifts = {}
        this.gifts.elements = GIFT_POSITIONS.map((position, id) =>
        {
            const { x, y } = this.worldToMap(position)
            const element = document.createElement('div')
            element.classList.add('gift')
            element.dataset.id = id
            element.style.left = `${x * 100}%`
            element.style.top = `${y * 100}%`
            this.element.append(element)

            return element
        })

        this.gifts.update = () =>
        {
            const { groups } = this.game.achievements
            const found = groups.get('gifts').progress
            const isTreeLit = groups.get('treeLit').progress > 0

            this.gifts.elements.forEach((element, id) => element.classList.toggle('is-found', isTreeLit || found.has(id)))
        }
    }

    setPlayer()
    {
        this.player = {}
        this.player.element = this.element.querySelector('.js-player')
        this.player.roundedPosition = { x: 0, y: 0 }
    }
    
    setTexture()
    {
        this.texture = {}
        this.texture.element = this.element.querySelector('.js-texture')
        this.texture.requested = false

        // Sem a imagem o elemento continua transparente e os marcadores funcionam igual
        this.texture.element.addEventListener('load', () =>
        {
            this.texture.element.classList.add('is-visible')
        })

        this.texture.update = () =>
        {
            if(this.texture.requested)
                return

            this.texture.requested = true
            this.texture.element.src = 'ui/map/map.webp'
        }
    }

    setTrigger()
    {
        const element = this.game.domElement.querySelector('.js-map-trigger')
        
        element.addEventListener('click', (event) =>
        {
            this.game.modals.open('map')
        })
        element.addEventListener('keydown', (event) =>
        {
            event.preventDefault()
        })
    }

    setInputs()
    {
        // Inputs keyboard
        this.game.inputs.addActions([
            { name: 'map', categories: [ 'modal', 'menu', 'wandering' ], keys: [ 'Keyboard.m', 'Keyboard.KeyM' ] },
        ])
        this.game.inputs.events.on('map', (action) =>
        {
            if(action.active)
            {
                if(!this.modal.isOpen)
                    this.game.modals.open('map')
                else
                    this.game.modals.close()
            }
        })
    }

    worldToMap(coordinates)
    {
        let x = coordinates.x
        let y = typeof coordinates.z !== 'undefined' ? coordinates.z : coordinates.y

        x /= this.game.terrain.size
        y /= this.game.terrain.size

        x += 0.5
        y += 0.5

        x = clamp(x, 0, 1)
        y = clamp(y, 0, 1)

        return { x, y }
    }

    update()
    {
        if(!this.modal.isOpen)
            return

        const playerRoundedX = Math.round(this.game.player.position.x)
        const playerRoundedY = Math.round(this.game.player.position.z)

        if(playerRoundedX !== this.player.roundedPosition.x || playerRoundedY !== this.player.roundedPosition.y)
        {
            this.player.roundedPosition.x = playerRoundedX
            this.player.roundedPosition.y = playerRoundedY

            const playerCoordinates = this.worldToMap(this.player.roundedPosition)
            const x = Math.round(playerCoordinates.x * 1000) / 10
            const y = Math.round(playerCoordinates.y * 1000) / 10

            this.player.element.style.left = `${x}%`
            this.player.element.style.top = `${y}%`
            this.player.element.style.transform = `rotate(${-this.game.physicalVehicle.yRotation}rad)`
        }
    }
}