// Gera static/sounds/monster/glug.wav: bolhas sintetizadas, sem depender de gravação de terceiros.
// Uso: node scripts/build-glug.mjs
import fs from 'node:fs'
import path from 'node:path'

const RATE = 22050
const DURATION = 1.1
const samples = new Float32Array(Math.floor(RATE * DURATION))

// Sorteio fixo, para o arquivo sair sempre igual
let seed = 7
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647

// Cada bolha é um assobio curto que sobe de tom
for(let bubble = 0; bubble < 26; bubble++)
{
    const start = random() * (DURATION - 0.25)
    const frequency = 260 + random() * 520
    const length = 0.05 + random() * 0.11
    const volume = 0.25 + random() * 0.4
    let phase = 0

    for(let i = 0; i < length * RATE; i++)
    {
        const progress = i / (length * RATE)
        phase += Math.PI * 2 * frequency * (1 + progress * 0.9) / RATE
        const index = Math.floor(start * RATE) + i
        if(index < samples.length)
            samples[index] += Math.sin(phase) * volume * Math.min(progress * 12, 1) * (1 - progress) ** 2
    }
}

const peak = samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0)
const buffer = Buffer.alloc(44 + samples.length * 2)
buffer.write('RIFF', 0)
buffer.writeUInt32LE(36 + samples.length * 2, 4)
buffer.write('WAVEfmt ', 8)
buffer.writeUInt32LE(16, 16)
buffer.writeUInt16LE(1, 20)
buffer.writeUInt16LE(1, 22)
buffer.writeUInt32LE(RATE, 24)
buffer.writeUInt32LE(RATE * 2, 28)
buffer.writeUInt16LE(2, 32)
buffer.writeUInt16LE(16, 34)
buffer.write('data', 36)
buffer.writeUInt32LE(samples.length * 2, 40)
samples.forEach((value, i) => buffer.writeInt16LE(Math.round(value / peak * 28000), 44 + i * 2))

const target = path.resolve(import.meta.dirname, '../static/sounds/monster/glug.wav')
fs.mkdirSync(path.dirname(target), { recursive: true })
fs.writeFileSync(target, buffer)
console.log(target, buffer.length, 'bytes')
