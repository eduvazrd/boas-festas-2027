import { Events } from './Events.js'
import { Game } from './Game.js'
import { toViewportSize } from './utilities/viewportSize.js'

export class Viewport
{
    constructor(domElement)
    {
        this.game = Game.getInstance()
        this.domElement = domElement

        this.events = new Events()
        
        this.measure()
        this.setResize()

        this.game.quality.events.on('change', () =>
        {
            this.measure()
        })
    }

    measure()
    {
        const size = toViewportSize(this.domElement.getBoundingClientRect())

        this.width = size.width
        this.height = size.height
        this.ratio = size.ratio

        this.pixelRatioPure = window.devicePixelRatio
        this.pixelRatioMax = this.game.quality.settings.pixelRatio
        this.pixelRatio = Math.min(this.pixelRatioPure, this.pixelRatioMax)
    }

    setResize()
    {
        const throttleDuration = 400
        let throttleTimeout = null
        addEventListener('resize', () =>
        {
            this.measure()
            this.events.trigger('change')

            if(throttleTimeout)
            {
                clearTimeout(throttleTimeout)
            }

            throttleTimeout = setTimeout(() =>
            {
                throttleTimeout = null
                this.events.trigger('throttleChange')
            }, throttleDuration)
        })
    }
}