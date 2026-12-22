import { test } from 'node:test'
import assert from 'node:assert/strict'
import definitions from '../sources/data/achievements.js'
import { ALL_DONE, createAchievementRules, getRewardThresholds, isFastFinish } from '../sources/Game/utilities/achievementRules.js'

// Critérios escritos à mão a partir da spec, não derivados dos dados
const criteria = [
    [ 'landingLeave', 1 ],
    [ 'gifts', 10, true ],
    [ 'treeLit', 1 ],
    [ 'cookie', 10 ],
    [ 'thanks', 8, true ],
    [ 'areas', 7, true ],
    [ 'strike', 1 ],
    [ 'circuitFinish', 1 ],
    [ 'circuitFinishFast', 1 ],
    [ 'flip', 1 ],
    [ 'honk', 10 ],
    [ 'distanceDriven', 5 ],
    [ 'invites', 5, true ],
    [ 'fireworks', 1 ],
    [ 'monster', 1 ],
]

const create = () => createAchievementRules(definitions)

const complete = (rules, [ name, total, unique ]) =>
{
    if(unique)
        return rules.setProgress(name, Array.from({ length: total }, (_, i) => `id${i}`))

    return rules.setProgress(name, total)
}

test('são exatamente as 16 conquistas, na ordem da spec', () =>
{
    assert.deepEqual(definitions.map(item => item[0]), [ ...criteria.map(item => item[0]), ALL_DONE ])
})

for(const [ name, total, unique ] of criteria)
{
    test(`${name}: só concede no critério (${total})`, () =>
    {
        const rules = create()

        for(let i = 1; i <= total; i++)
        {
            assert.equal(rules.isAchieved(name), false)

            // distanceDriven recebe o total de km; os demais contam um a um
            const result = unique ? rules.setProgress(name, `id${i}`)
                : name === 'distanceDriven' ? rules.setProgress(name, i)
                : rules.addProgress(name)

            assert.deepEqual(result.unlocked, i === total ? [ name ] : [])
        }

        assert.equal(rules.isAchieved(name), true)
        assert.equal(rules.getAchievedCount(), 1)
    })
}

test('trenó turbo exige menos de 30 s', () =>
{
    assert.equal(isFastFinish(29.999), true)
    assert.equal(isFastFinish(30), false)
    assert.equal(isFastFinish(0), false)
    assert.equal(isFastFinish(NaN), false)
})

test(`${ALL_DONE}: só com as outras 15 completas`, () =>
{
    const rules = create()

    assert.deepEqual(rules.setProgress(ALL_DONE, 1).unlocked, [])

    for(const criterion of criteria.slice(0, -1))
        complete(rules, criterion)

    assert.equal(rules.isAchieved(ALL_DONE), false)
    assert.deepEqual(complete(rules, criteria.at(-1)).unlocked, [ 'monster', ALL_DONE ])
    assert.equal(rules.getAchievedCount(), 16)
})

test('o mesmo id não conta duas vezes', () =>
{
    for(const [ name, , unique ] of criteria)
    {
        if(!unique)
            continue

        const rules = create()
        rules.setProgress(name, 'a')

        assert.equal(rules.setProgress(name, 'a').changed, false)
        assert.equal(rules.getCount(name), 1)
    }
})

test('salva e restaura, incluindo allDone de um progresso antigo', () =>
{
    const rules = create()
    rules.setProgress('cookie', 4)
    rules.setProgress('gifts', [ 'a', 'b' ])

    const restored = create()
    restored.restore(rules.serialize())

    assert.equal(restored.getCount('cookie'), 4)
    assert.equal(restored.getCount('gifts'), 2)
    assert.equal(restored.setProgress('gifts', 'a').changed, false)

    // As 14 salvas sem allDone: concedida ao carregar
    for(const criterion of criteria)
        complete(rules, criterion)

    const data = JSON.parse(rules.serialize())
    delete data[ALL_DONE]
    restored.restore(JSON.stringify(data))

    assert.equal(restored.isAchieved(ALL_DONE), true)
})

test('dado corrompido não quebra nem concede nada', () =>
{
    const corrupted = [
        null, undefined, '', '{', 'null', '42', '"texto"', '[1,2]',
        '{"cookie":"10","honk":{},"gifts":"abcdefghij","thanks":8,"areas":[null,{},[]],"distanceDriven":-3,"allDone":1,"__proto__":1}',
    ]

    for(const text of corrupted)
    {
        const rules = create()
        assert.doesNotThrow(() => rules.restore(text))
        assert.equal(rules.getAchievedCount(), 0, String(text))
    }
})

test('zerar volta cada grupo ao tipo certo', () =>
{
    const rules = create()

    for(const criterion of criteria)
        complete(rules, criterion)

    rules.reset()

    for(const [ name, , unique ] of [ ...criteria, [ ALL_DONE, 1 ] ])
    {
        const { progress } = rules.groups.get(name)
        assert.deepEqual(progress, unique ? new Set() : 0)
    }

    assert.equal(rules.getAchievedCount(), 0)
})

test('as 6 recompensas são alcançáveis entre 0 e 16', () =>
{
    assert.deepEqual(getRewardThresholds(6, create().totalCount), [ 0, 3, 6, 10, 13, 16 ])
})
