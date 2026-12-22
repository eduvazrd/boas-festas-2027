import { Game } from '../Game.js'
import { Floor } from './Floor.js'
import { Grid } from './Grid.js'
import { Grass } from './Grass.js'
import { WaterSurface } from './WaterSurface.js'
import { Areas } from './Areas/Areas.js'
import { WindLines } from './WindLines.js'
import { Leaves } from './Leaves.js'
import { Snow } from './Snow.js'
import { ThankLights } from './ThankLights.js'
import { Christmas } from './Christmas.js'
import { Fireworks } from './Fireworks.js'
import { MonsterStand } from './MonsterStand.js'
import { VisualVehicle } from './VisualVehicle.js'
import { Flowers } from './Flowers.js'
import { Bricks } from './Bricks.js'
import { Trees } from './Trees.js'
import { Bushes } from './Bushes.js'
import { Fireballs } from './Fireballs.js'
import { ExplosiveCrates } from './ExplosiveCrates.js'
import { RainLines } from './RainLines.js'
import { Confetti } from './Confetti.js'
import { Intro } from './Intro.js'
import { PoleLights } from './PoleLights.js'
import { Lanterns } from './Lanterns.js'
import { Fences } from './Fences.js'
import { Benches } from './Benches.js'
import { Scenery } from './Scenery.js'

export class World
{
    constructor()
    {
        this.game = Game.getInstance()

        this.step(0)
    }

    step(step)
    {
        if(step === 0)
        {
            this.grid = new Grid()
            this.intro = new Intro()
        }
        else if(step === 1)
        {
            const resources = this.game.resources

            this.visualVehicle = new VisualVehicle(resources.vehicle.scene)
            this.floor = new Floor()
            this.waterSurface = new WaterSurface()
            this.grass = new Grass()
            this.windLines = new WindLines()
            this.confetti = new Confetti()
            this.leaves = new Leaves()
            this.snowfall = new RainLines() // Com frio, a chuva vira flocos
            this.fireballs = new Fireballs()
            this.snow = new Snow()
            this.bushes = new Bushes()
            this.birchTrees = new Trees('Birch Tree', resources.birchTreesVisualModel.scene, resources.birchTreesReferencesModel.scene.children, '#ff4f2b', '#ff903f')
            this.oakTrees = new Trees('Oak Tree', resources.oakTreesVisualModel.scene, resources.oakTreesReferencesModel.scene.children, '#b4b536', '#d8cf3b')
            this.cherryTrees = new Trees('Cherry Tree', resources.cherryTreesVisualModel.scene, resources.cherryTreesReferencesModel.scene.children, '#ff6d6d', '#ff9990')
            this.flowers = new Flowers()
            this.bricks = new Bricks()
            this.fences = new Fences()
            this.benches = new Benches()
            this.explosiveCrates = new ExplosiveCrates()
            this.poleLights = new PoleLights()
            this.lanterns = new Lanterns()
            this.scenery = new Scenery()
            this.areas = new Areas()
            this.christmas = new Christmas()
            this.fireworks = new Fireworks()
            this.monsterStand = new MonsterStand()
        }
        else if(step === 2)
        {
            this.thankLights = new ThankLights()
        }
    }
}
