import test from 'node:test'
import assert from 'node:assert/strict'
import { FrameBudget } from '../sources/Game/utilities/FrameBudget.js'

const run = (budget, seconds, delta, hidden = false) =>
{
    for(let time = 0; time < seconds; time += delta)
        budget.sample(delta, hidden)
}

const create = (options) =>
{
    const budget = new FrameBudget(options)
    budget.start()
    return budget
}

test('máquina rápida não desce', () =>
{
    const budget = create()
    run(budget, 120, 1 / 60)
    assert.equal(budget.level, 0)
})

test('lentidão contínua desce um nível por vez até 3', () =>
{
    const budget = create()
    const changes = []

    for(let i = 0; i < 2000; i++)
    {
        const level = budget.sample(1 / 20)

        if(level !== null)
            changes.push([ level, i / 20 ])
    }

    assert.deepEqual(changes.map(change => change[0]), [ 1, 2, 3 ])
    assert.ok(changes[0][1] >= 7, 'respeita aquecimento e segundos seguidos')
    assert.ok(changes[1][1] - changes[0][1] >= 6, 'espera estabilizar antes de descer de novo')
})

test('máquina extremamente lenta também desce', () =>
{
    const budget = create()
    run(budget, 120, 0.4)
    assert.equal(budget.level, 3)
})

test('engasgo isolado não desce', () =>
{
    const budget = create()

    for(let i = 0; i < 20; i++)
    {
        run(budget, 3, 1 / 60)
        budget.sample(2)
        budget.sample(0.2)
    }

    assert.equal(budget.level, 0)
})

test('aba oculta não conta', () =>
{
    const budget = create()
    run(budget, 7, 1 / 60)
    run(budget, 2.5, 1 / 20)
    run(budget, 300, 1, true)
    run(budget, 3, 1 / 20)
    assert.equal(budget.level, 0)
})

test('não sobe sozinho', () =>
{
    const budget = create()
    run(budget, 9, 1 / 20)
    assert.equal(budget.level, 1)
    run(budget, 300, 1 / 120)
    assert.equal(budget.level, 1)
})

test('não decide antes de começar nem depois de parar', () =>
{
    const budget = new FrameBudget()
    run(budget, 60, 1 / 10)
    budget.start()
    budget.stop()
    run(budget, 60, 1 / 10)
    assert.equal(budget.level, 0)
})
