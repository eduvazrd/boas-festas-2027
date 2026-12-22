import { Cycles } from './Cycles.js'

// No jogo é sempre Natal: o ano fica parado no inverno
export class YearCycles extends Cycles
{
    constructor()
    {
        super('🕜 Year Cycles', 60 * 60 * 24 * 365, 0, false)
    }

    getKeyframesDescriptions()
    {
        // A temperatura fica abaixo de -5 em qualquer hora do dia, para a neve não derreter
        const winter = { leaves: 0.25, temperature: -18, humidity: 0.95, clouds: 0.65, wind: 0.3 }

        return [
            [
                { properties: winter, stop: 0 },
                { properties: winter, stop: 1 },
            ]
        ]
    }
}
