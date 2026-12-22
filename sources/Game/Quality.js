import { Events } from './Events.js'
import { Game } from './Game.js'
import { FrameBudget } from './utilities/FrameBudget.js'

// 0 = melhor, 3 = mais leve. grass é a fração de lâminas desenhadas (em 16 avos),
// snow é o número de células por lado, foliage o número de planos por copa,
// samples a suavização de bordas da cena.
const LEVELS = [
    { pixelRatio: 1.5,  depthOfField: true,  shadows: true,  shadowMapSize: 2048, shadowRadius: 3, grass: 16, snow: 192, foliage: 80, bloomMips: 5, samples: 4 },
    { pixelRatio: 1.25, depthOfField: false, shadows: true,  shadowMapSize: 1024, shadowRadius: 2, grass: 12, snow: 160, foliage: 80, bloomMips: 2, samples: 4 },
    { pixelRatio: 1,    depthOfField: false, shadows: true,  shadowMapSize: 512,  shadowRadius: 2, grass: 7,  snow: 128, foliage: 64, bloomMips: 2, samples: 0 },
    { pixelRatio: 0.75, depthOfField: false, shadows: false, shadowMapSize: 512,  shadowRadius: 2, grass: 3,  snow: 96,  foliage: 48, bloomMips: 0, samples: 0 },
]

export class Quality
{
    constructor()
    {
        this.game = Game.getInstance()

        this.events = new Events()

        // Classe do aparelho, fixa: câmera e física dependem dela, não do nível
        this.isMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
            || (navigator.maxTouchPoints > 1 && matchMedia('(pointer: coarse)').matches)
        this.level = this.isMobile ? 1 : 0

        this.auto = true
        this.budget = new FrameBudget({ level: this.level, maxLevel: LEVELS.length - 1, slowFrameTime: 1 / 34, warmup: 4, slowWindowsNeeded: 3, cooldown: 3 })

        // Debug
        if(this.game.debug.active)
        {
            const debugPanel = this.game.debug.panel.addFolder({
                title: '⚙️ Quality',
                expanded: false,
            })

            this.game.debug.addButtons(
                debugPanel,
                {
                    low: () =>
                    {
                        this.changeLevel(3)
                    },
                    high: () =>
                    {
                        this.changeLevel(0)
                    },
                },
                'change'
            )
        }
    }

    get settings()
    {
        return LEVELS[this.level]
    }

    // Placa integrada ou sem WebGPU já começa leve, em vez de travar até o ajuste automático agir
    detect(renderer)
    {
        const adapterInfo = renderer.backend.device?.adapterInfo
        const isWeak = renderer.backend.isWebGPUBackend !== true || /intel/i.test(adapterInfo?.vendor ?? '')

        if(isWeak && this.level < 2)
            this.apply(2)
    }

    // Escolha manual: desliga o ajuste automático
    changeLevel(level = 0)
    {
        this.auto = false
        this.budget.stop()
        this.apply(level)
    }

    apply(level)
    {
        level = Math.min(Math.max(Math.round(level), 0), LEVELS.length - 1)

        if(level === this.level)
            return

        this.level = level
        this.budget.level = level
        this.events.trigger('change', [ this.level ])
    }

    // Chamado pelo Ticker a cada quadro
    sample(delta, hidden = false)
    {
        if(!this.auto)
            return

        // Só mede depois que o jogo foi revelado (fora carregamento e compilação)
        if(!this.budget.active)
        {
            if(this.game.reveal?.step === 2)
                this.budget.start()

            return
        }

        const level = this.budget.sample(delta, hidden)

        if(level !== null)
            this.apply(level)
    }
}
