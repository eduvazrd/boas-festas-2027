import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { checkSite } from '../scripts/check-site.mjs'

const check = (files) =>
{
    const folder = mkdtempSync(path.join(tmpdir(), 'site-'))

    try
    {
        for(const [ name, content ] of Object.entries(files))
            writeFileSync(path.join(folder, name), content)

        return checkSite(folder)
    }
    finally
    {
        rmSync(folder, { recursive: true, force: true })
    }
}

test('site válido passa; endereço dentro de JS é só aviso', () =>
{
    const { errors, warnings } = check({
        'LICENSE': 'Copyright Bruno',
        'index.html': '<svg xmlns="http://www.w3.org/2000/svg"></svg><meta property="og:url" content="https://eduvazrd.github.io/boas-festas-2027/"><script src="./app.js"></script>',
        'app.js': 'const help = "https://example.com/docs"'
    })

    assert.deepEqual(errors, [])
    assert.equal(warnings.length, 1)
})

test('aponta termo proibido, recurso externo, caminho quebrado e falta da licença', () =>
{
    const { errors } = check({
        'index.html': '<img src="falta.png"><link href="//cdn.example.com/a.css">',
        'style.css': 'a { background: url(https://example.com/b.png) }',
        'simon.js': '// BRUNO'
    })

    for(const expected of [ 'Falta o arquivo LICENSE', 'caminho inexistente falta.png', 'recurso externo //cdn', 'recurso externo https://example.com/b.png', 'no nome do arquivo', 'termo proibido "BRUNO"' ])
        assert.ok(errors.some((error) => error.includes(expected)), expected)
})
