import './threejs-override.js'
import { Game } from './Game/Game.js'

// O texto desenhado em canvas não se redesenha sozinho: as fontes precisam estar prontas antes
await Promise.allSettled([
    document.fonts.load('700 40px "Nunito"'),
    document.fonts.load('700 40px "Amatic SC"'),
])

new Game()
