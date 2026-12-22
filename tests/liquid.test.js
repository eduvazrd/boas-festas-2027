import test from 'node:test'
import assert from 'node:assert/strict'
import { Liquid } from '../sources/Game/utilities/Liquid.js'

const basin = { x: 0, z: 0, halfWidth: 1, halfDepth: 0.6, floor: 0.5, rim: 1.1 }
const create = (count = 80) => new Liquid({ count, spacing: 0.17, basin, ground: 0 })
const run = (liquid, seconds) => { for(let i = 0; i < seconds * 60; i++) liquid.step(1 / 60) }
const pour = (liquid, amount) =>
{
    let emitted = 0
    for(let i = 0; i < amount; i++)
    {
        emitted += liquid.emit(Math.sin(i) * 0.05, 2.1, Math.cos(i) * 0.05, 0, - 4, 0) ? 1 : 0
        run(liquid, 1 / 30)
    }
    return emitted
}

test('o líquido cai, fica na bacia e se espalha', () =>
{
    const liquid = create()
    assert.equal(pour(liquid, 40), 40)
    run(liquid, 3)

    assert.ok(liquid.getBasinCount() >= 36, `só ${liquid.getBasinCount()} na bacia`)

    const xs = [], speeds = []
    for(let i = 0; i < liquid.count; i++)
    {
        if(liquid.states[i] !== Liquid.FLOWING)
            continue
        xs.push(liquid.positions[i * 3])
        speeds.push(Math.hypot(...liquid.velocities.subarray(i * 3, i * 3 + 3)))
        assert.ok([ ...liquid.positions.subarray(i * 3, i * 3 + 3) ].every(Number.isFinite))
    }
    assert.ok(Math.max(...xs) - Math.min(...xs) > 1.2, 'não se espalhou')
    assert.ok(speeds.reduce((a, b) => a + b) / speeds.length < 0.6, 'não se acalmou')
})

test('não cria partículas além do limite', () =>
{
    const liquid = create(10)
    assert.equal(pour(liquid, 15), 10)
})

test('beber tira da bacia e devolve as partículas para uso', () =>
{
    const liquid = create()
    pour(liquid, 40)
    run(liquid, 2)
    const before = liquid.getBasinCount()

    liquid.mouth = { x: 0, y: 0.8, z: 2.5 }
    assert.equal(liquid.drink(20), 20)
    run(liquid, 2)

    assert.equal(liquid.getCount(Liquid.DRUNK), 0)
    assert.ok(liquid.getBasinCount() <= before - 20)
})

test('o que cai fora evapora, e o carro empurra o que está no chão', () =>
{
    const liquid = create()
    liquid.emit(3, 0.2, 0)
    run(liquid, 0.5)
    liquid.pusher = { x: 2.2, y: 0, z: 0, cos: 1, sin: 0, halfLength: 1.3, halfWidth: 0.8, height: 1 }
    run(liquid, 0.2)
    assert.ok(liquid.positions[0] > 3.4, `ficou em ${liquid.positions[0]}`)

    liquid.pusher = null
    run(liquid, 6)
    assert.equal(liquid.getCount(), 0)
})
