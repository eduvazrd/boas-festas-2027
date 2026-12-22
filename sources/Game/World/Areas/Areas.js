import { Game } from '../../Game.js'
import { AchievementsArea } from './AchievementsArea.js'
import { BowlingArea } from './BowlingArea.js'
import { CareerArea } from './CareerArea.js'
import { CircuitArea } from './CircuitArea.js'
import { CookieArea } from './CookieArea.js'
import { LandingArea } from './LandingArea.js'
import { ProjectsArea } from './ProjectsArea.js'

export class Areas
{
    constructor()
    {
        this.game = Game.getInstance()

        const list = [
            [ 'achievements', AchievementsArea ],
            [ 'bowling', BowlingArea ],
            [ 'career', CareerArea ],
            [ 'circuit', CircuitArea ],
            [ 'cookie', CookieArea ],
            [ 'landing', LandingArea ],
            [ 'projects', ProjectsArea ],
        ]

        for(const child of [ ...this.game.resources.areasModel.scene.children ])
        {
            for(const [ name, AreaClass ] of list)
            {
                if(child.name.startsWith(name))
                    this[name] = new AreaClass(child)
            }
        }
    }
}
