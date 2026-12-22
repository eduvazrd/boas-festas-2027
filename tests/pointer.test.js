import test from 'node:test'
import assert from 'node:assert/strict'

globalThis.addEventListener = (name, callback) => { globalListeners[name] = callback }
const globalListeners = {}
const { Pointer } = await import('../sources/Game/Inputs/Pointer.js')

const setup = () =>
{
    const listeners = {}
    const pointer = new Pointer({ addEventListener: (name, callback) => { listeners[name] = callback } })
    const log = []
    pointer.events.on('down', () => log.push('down'))
    pointer.events.on('up', () => log.push('up'))
    const event = { clientX: 10, clientY: 20, preventDefault() {} }
    return { pointer, log, press: () => listeners.mousedown(event), release: () => globalListeners.mouseup(event) }
}

test('clique que começa e termina no mesmo quadro não se perde', () =>
{
    const { pointer, log, press, release } = setup()
    press()
    release()
    pointer.update()
    assert.deepEqual(log, [ 'down' ])
    pointer.update()
    assert.deepEqual(log, [ 'down', 'up' ])
    pointer.update()
    assert.deepEqual(log, [ 'down', 'up' ])
})

test('clique longo continua pressionado até soltar', () =>
{
    const { pointer, log, press, release } = setup()
    press()
    pointer.update()
    pointer.update()
    assert.deepEqual(log, [ 'down' ])
    release()
    pointer.update()
    assert.deepEqual(log, [ 'down', 'up' ])
})
