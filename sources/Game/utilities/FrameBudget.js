// Decide quando baixar a qualidade a partir do tempo dos quadros (em segundos).
// Não depende de three nem de Game para poder ser testada com node:test.
export class FrameBudget
{
    constructor(options = {})
    {
        this.level = options.level ?? 0
        this.maxLevel = options.maxLevel ?? 3
        this.slowFrameTime = options.slowFrameTime ?? 1 / 42 // Média acima disso é lentidão
        this.windowDuration = options.windowDuration ?? 1
        this.slowWindowsNeeded = options.slowWindowsNeeded ?? 3
        this.warmup = options.warmup ?? 5
        this.cooldown = options.cooldown ?? 4
        this.resumeDelay = options.resumeDelay ?? 1
        this.longFrameTime = options.longFrameTime ?? 0.25
        this.active = false

        this.reset()
    }

    reset()
    {
        this.windowTime = 0
        this.windowFrames = 0
        this.slowWindows = 0
        this.longFrames = 0
        this.settle = 0
    }

    start()
    {
        this.active = true
        this.reset()
        this.settle = this.warmup
    }

    stop()
    {
        this.active = false
    }

    // Devolve o novo nível quando decide descer, senão null. Nunca sobe.
    sample(delta, hidden = false)
    {
        if(!this.active)
            return null

        if(hidden)
        {
            const settle = Math.max(this.settle, this.resumeDelay)
            this.reset()
            this.settle = settle
            return null
        }

        // Um ou dois quadros muito longos são engasgo; vários seguidos são máquina lenta
        if(delta > this.longFrameTime)
        {
            this.longFrames++

            if(this.longFrames <= 2)
                return null

            delta = this.longFrameTime
        }
        else
        {
            this.longFrames = 0
        }

        if(this.settle > 0)
        {
            this.settle -= delta
            return null
        }

        this.windowTime += delta
        this.windowFrames++

        if(this.windowTime < this.windowDuration)
            return null

        const average = this.windowTime / this.windowFrames
        this.windowTime = 0
        this.windowFrames = 0
        this.slowWindows = average > this.slowFrameTime ? this.slowWindows + 1 : 0

        if(this.slowWindows < this.slowWindowsNeeded || this.level >= this.maxLevel)
            return null

        this.level++
        this.slowWindows = 0
        this.settle = this.cooldown

        return this.level
    }
}
