// Líquido feito de partículas que se empurram (posição corrigida a cada passo), sem 3D nem DOM.
// Coordenadas locais do bebedouro: y para cima e a bacia centrada em basin.x, basin.z.

const FREE = 0
const FLOWING = 1
const DRUNK = 2

const GRAVITY = - 12
const ITERATIONS = 3
const GROUND_LIFETIME = 5
const MAX_SPLASH = 1.3 // Velocidade máxima que um empurrão entre partículas pode criar
const DRINK_DURATION = 0.55

export class Liquid
{
    constructor({ count, spacing, basin, ground })
    {
        this.count = count
        this.spacing = spacing
        this.basin = basin
        this.ground = ground

        this.states = new Uint8Array(count)
        this.positions = new Float32Array(count * 3)
        this.previous = new Float32Array(count * 3)
        this.velocities = new Float32Array(count * 3)
        this.ages = new Float32Array(count) // Tempo no chão, ou andamento do gole
        this.origins = new Float32Array(count * 3)
        this.pairs = []

        // Caixa que empurra o líquido (o carro): { x, y, z, cos, sin, halfLength, halfWidth, height }
        this.pusher = null
        // Para onde vai o que está sendo bebido
        this.mouth = { x: 0, y: 0, z: 0 }
    }

    isInBasin(x, z, margin = 0)
    {
        const { basin } = this
        return Math.abs(x - basin.x) < basin.halfWidth + margin && Math.abs(z - basin.z) < basin.halfDepth + margin
    }

    getCount(state = FLOWING)
    {
        return this.states.reduce((total, item) => total + (item === state ? 1 : 0), 0)
    }

    getBasinCount()
    {
        let total = 0
        for(let i = 0; i < this.count; i++)
        {
            if(this.states[i] === FLOWING && this.isInBasin(this.positions[i * 3], this.positions[i * 3 + 2]) && this.positions[i * 3 + 1] < this.basin.rim)
                total++
        }
        return total
    }

    // Devolve false quando não há partícula livre
    emit(x, y, z, vx = 0, vy = 0, vz = 0)
    {
        const i = this.states.indexOf(FREE)
        if(i < 0)
            return false

        this.states[i] = FLOWING
        this.ages[i] = 0
        this.positions.set([ x, y, z ], i * 3)
        this.velocities.set([ vx, vy, vz ], i * 3)
        return true
    }

    // Manda até `amount` partículas da bacia para a boca, das mais próximas dela para as mais distantes
    drink(amount)
    {
        const candidates = []
        for(let i = 0; i < this.count; i++)
        {
            const [ x, y, z ] = this.positions.subarray(i * 3, i * 3 + 3)
            if(this.states[i] === FLOWING && y < this.basin.rim && this.isInBasin(x, z))
                candidates.push({ i, distance: Math.hypot(x - this.mouth.x, z - this.mouth.z) })
        }

        candidates.sort((a, b) => a.distance - b.distance)
        const chosen = candidates.slice(0, amount)
        chosen.forEach(({ i }, order) =>
        {
            this.states[i] = DRUNK
            this.ages[i] = - order * 0.018
            for(let axis = 0; axis < 3; axis++)
                this.origins[i * 3 + axis] = this.positions[i * 3 + axis]
        })

        return chosen.length
    }

    // Sacode o que está na bacia
    shake(vx, vy, vz)
    {
        for(let i = 0; i < this.count; i++)
        {
            if(this.states[i] !== FLOWING)
                continue

            const strength = 0.6 + (i % 7) / 10
            this.velocities[i * 3] += vx * strength
            this.velocities[i * 3 + 1] += vy * strength
            this.velocities[i * 3 + 2] += vz * strength
        }
    }

    step(delta)
    {
        const { positions, previous, velocities, states } = this

        for(let i = 0; i < this.count; i++)
        {
            if(states[i] === DRUNK)
                this.stepDrunk(i, delta)

            if(states[i] !== FLOWING)
                continue

            velocities[i * 3 + 1] += GRAVITY * delta
            for(let axis = i * 3; axis < i * 3 + 3; axis++)
            {
                previous[axis] = positions[axis]
                positions[axis] += velocities[axis] * delta
            }
        }

        this.findPairs()
        for(let iteration = 0; iteration < ITERATIONS; iteration++)
        {
            this.separate()
            for(let i = 0; i < this.count; i++)
            {
                if(states[i] === FLOWING)
                    this.collide(i)
            }
        }

        for(let i = 0; i < this.count; i++)
        {
            if(states[i] !== FLOWING)
                continue

            // Sem o limite, a correção de posição vira impulso e o líquido salta para fora da bacia
            for(let axis = i * 3; axis < i * 3 + 3; axis++)
            {
                const top = Math.max(MAX_SPLASH, velocities[axis])
                const bottom = Math.min(- MAX_SPLASH, velocities[axis])
                velocities[axis] = Math.max(bottom, Math.min(top, (positions[axis] - previous[axis]) / delta)) * 0.992
            }

            // O que caiu no chão evapora
            if(positions[i * 3 + 1] < this.ground + this.spacing && !this.isInBasin(positions[i * 3], positions[i * 3 + 2]))
            {
                velocities[i * 3] *= 0.94
                velocities[i * 3 + 2] *= 0.94
                this.ages[i] += delta
                if(this.ages[i] > GROUND_LIFETIME)
                    states[i] = FREE
            }
        }

        this.smoothVelocities()
    }

    stepDrunk(i, delta)
    {
        this.ages[i] += delta / DRINK_DURATION
        const progress = Math.max(0, this.ages[i])

        if(progress >= 1)
        {
            this.states[i] = FREE
            return
        }

        const eased = progress * progress * (3 - 2 * progress)
        const target = [ this.mouth.x, this.mouth.y, this.mouth.z ]
        for(let axis = 0; axis < 3; axis++)
        {
            const index = i * 3 + axis
            const value = this.origins[index] + (target[axis] - this.origins[index]) * eased + (axis === 1 ? Math.sin(progress * Math.PI) * 0.9 : 0)
            this.velocities[index] = (value - this.positions[index]) / delta
            this.positions[index] = value
        }
    }

    findPairs()
    {
        const { positions, states } = this
        const reach = (this.spacing * 1.25) ** 2
        this.pairs.length = 0

        for(let i = 0; i < this.count; i++)
        {
            if(states[i] !== FLOWING)
                continue

            for(let j = i + 1; j < this.count; j++)
            {
                if(states[j] !== FLOWING)
                    continue

                const x = positions[i * 3] - positions[j * 3]
                const y = positions[i * 3 + 1] - positions[j * 3 + 1]
                const z = positions[i * 3 + 2] - positions[j * 3 + 2]
                if(x * x + y * y + z * z < reach)
                    this.pairs.push(i, j)
            }
        }
    }

    separate()
    {
        const { positions, pairs, spacing } = this

        for(let p = 0; p < pairs.length; p += 2)
        {
            const a = pairs[p] * 3
            const b = pairs[p + 1] * 3
            let x = positions[a] - positions[b]
            let y = positions[a + 1] - positions[b + 1]
            let z = positions[a + 2] - positions[b + 2]
            let distance = Math.hypot(x, y, z)

            if(distance >= spacing)
                continue

            // Duas no mesmo lugar: separa numa direção que depende só dos índices
            if(distance < 0.0001)
            {
                x = Math.cos(a)
                y = 0.1
                z = Math.sin(a)
                distance = Math.hypot(x, y, z)
            }

            const push = Math.max(0, spacing - Math.min(distance, spacing)) / distance * 0.42 || spacing * 0.1
            positions[a] += x * push
            positions[a + 1] += y * push
            positions[a + 2] += z * push
            positions[b] -= x * push
            positions[b + 1] -= y * push
            positions[b + 2] -= z * push
        }
    }

    collide(i)
    {
        const { positions, previous, basin, pusher } = this
        const index = i * 3
        const radius = this.spacing * 0.5
        let [ x, y, z ] = positions.subarray(index, index + 3)

        const wasInside = this.isInBasin(previous[index], previous[index + 2])

        if(y < basin.rim && wasInside)
        {
            x = Math.max(basin.x - basin.halfWidth + radius, Math.min(basin.x + basin.halfWidth - radius, x))
            z = Math.max(basin.z - basin.halfDepth + radius, Math.min(basin.z + basin.halfDepth - radius, z))
            y = Math.max(y, basin.floor + radius)
        }
        else if(y < basin.rim && this.isInBasin(x, z, radius))
        {
            // Bateu na bacia por fora: sai pelo lado mais perto
            const overlapX = basin.halfWidth + radius - Math.abs(x - basin.x)
            const overlapZ = basin.halfDepth + radius - Math.abs(z - basin.z)
            if(overlapX < overlapZ)
                x += Math.sign(x - basin.x) * overlapX
            else
                z += Math.sign(z - basin.z) * overlapZ
        }

        if(pusher && y < pusher.y + pusher.height)
        {
            const offsetX = x - pusher.x
            const offsetZ = z - pusher.z
            const along = offsetX * pusher.cos + offsetZ * pusher.sin
            const across = - offsetX * pusher.sin + offsetZ * pusher.cos
            const overlapAlong = pusher.halfLength + radius - Math.abs(along)
            const overlapAcross = pusher.halfWidth + radius - Math.abs(across)

            if(overlapAlong > 0 && overlapAcross > 0 && !wasInside)
            {
                const moveAlong = overlapAlong < overlapAcross ? Math.sign(along) * overlapAlong : 0
                const moveAcross = overlapAlong < overlapAcross ? 0 : Math.sign(across) * overlapAcross
                x += moveAlong * pusher.cos - moveAcross * pusher.sin
                z += moveAlong * pusher.sin + moveAcross * pusher.cos
            }
        }

        positions[index] = x
        positions[index + 1] = Math.max(y, this.ground + radius)
        positions[index + 2] = z
    }

    // Vizinhas tendem a andar juntas: é o que faz parecer líquido, e não um monte de bolinhas
    smoothVelocities()
    {
        const { velocities, pairs } = this

        for(let p = 0; p < pairs.length; p += 2)
        {
            const a = pairs[p] * 3
            const b = pairs[p + 1] * 3
            for(let axis = 0; axis < 3; axis++)
            {
                const difference = (velocities[a + axis] - velocities[b + axis]) * 0.04
                velocities[a + axis] -= difference
                velocities[b + axis] += difference
            }
        }
    }
}

Liquid.FREE = FREE
Liquid.FLOWING = FLOWING
Liquid.DRUNK = DRUNK
