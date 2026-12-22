import test from 'node:test'
import assert from 'node:assert/strict'
import { toViewportSize } from '../sources/Game/utilities/viewportSize.js'

test('tela com tamanho normal é usada como está', () =>
{
    assert.deepEqual(toViewportSize({ width: 390, height: 844 }), { width: 390, height: 844, ratio: 390 / 844 })
})

test('aba de fundo, que mede zero, não gera proporção inválida', () =>
{
    for(const bounding of [ { width: 0, height: 0 }, { width: 390, height: 0 }, { width: 0, height: 844 } ])
    {
        const size = toViewportSize(bounding)
        assert.ok(size.width > 0 && size.height > 0)
        assert.ok(Number.isFinite(size.ratio) && size.ratio > 0)
    }
})
