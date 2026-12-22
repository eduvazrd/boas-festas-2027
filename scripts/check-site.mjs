// Confere o site gerado antes de publicar. Uso: node scripts/check-site.mjs <pasta>
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const ownUrl = 'https://eduvazrd.github.io/boas-festas-2027/'
const forbidden = /bruno|threejs-journey|simon/i
const textExtensions = new Set([ '.html', '.js', '.css', '.svg', '.json', '.webmanifest' ])

const listFiles = (folder) => readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(folder, path.join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
    .sort()

// Endereços citados por um arquivo HTML ou CSS que o navegador tentaria carregar
const references = (content, extension) =>
{
    const found = [ ...content.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)/g) ].map((match) => match[1] ?? match[2] ?? match[3])

    if(extension === '.css')
        found.push(...[ ...content.matchAll(/@import\s+["']([^"']+)["']/g) ].map((match) => match[1]))
    else
    {
        found.push(...[ ...content.matchAll(/\s(?:src|href|poster)\s*=\s*(?:"([^"]*)"|'([^']*)')/g) ].map((match) => match[1] ?? match[2]))

        for(const [ , value ] of content.matchAll(/\ssrcset\s*=\s*"([^"]*)"/g))
            found.push(...value.split(',').map((item) => item.trim().split(/\s+/)[0]))
    }

    return found.filter(Boolean)
}

export const checkSite = (folder) =>
{
    const errors = []
    const warnings = []
    const weights = {}
    let total = 0

    if(!existsSync(folder) || !statSync(folder).isDirectory())
        return { errors: [ `Pasta não encontrada: ${folder}` ], warnings, weights, total }

    const files = listFiles(folder)

    for(const required of [ 'LICENSE', 'index.html' ])
        if(!files.includes(required))
            errors.push(`Falta o arquivo ${required}`)

    for(const file of files)
    {
        const fullPath = path.join(folder, file)
        const extension = path.extname(file).toLowerCase()
        const size = statSync(fullPath).size
        const type = extension || '(sem extensão)'

        total += size
        weights[type] = (weights[type] ?? 0) + size

        if(forbidden.test(file))
            errors.push(`${file}: termo proibido no nome do arquivo`)

        if(file === 'LICENSE' || !textExtensions.has(extension))
            continue

        const content = readFileSync(fullPath, 'utf8')
        const term = content.match(forbidden)

        if(term)
        {
            const excerpt = content.slice(Math.max(0, term.index - 40), term.index + 60).replace(/\s+/g, ' ')
            errors.push(`${file}: termo proibido "${term[0]}" em "...${excerpt}..."`)
        }

        // Dentro de JS um endereço é só texto (mensagens de bibliotecas): vira aviso
        if(extension === '.js')
        {
            const urls = new Set([ ...content.matchAll(/https?:\/\/[\w.-]+\.[a-z]{2,}[^\s"'`\\)<>]*/gi) ].map((match) => match[0]))
            const external = [ ...urls ].filter((url) => !url.startsWith(ownUrl))

            if(external.length)
                warnings.push(`${file}: endereços externos como texto: ${external.join(' ')}`)
        }

        if(extension !== '.html' && extension !== '.css')
            continue

        const clean = content
            .replace(extension === '.html' ? /<!--[\s\S]*?-->/g : /\/\*[\s\S]*?\*\//g, '')
            .replace(/\sxmlns(:\w+)?\s*=\s*("[^"]*"|'[^']*')/g, '')

        const external = new Set([ ...clean.matchAll(/https?:\/\/[^\s"'<>)]+/gi) ].map((match) => match[0]).filter((url) => !url.startsWith(ownUrl)))

        for(const reference of references(clean, extension))
            if(reference.startsWith('//'))
                external.add(reference)

        for(const url of external)
            errors.push(`${file}: recurso externo ${url}`)

        // Endereços do próprio jogo (metas de compartilhamento) também precisam existir
        const ownReferences = [ ...clean.matchAll(/https?:\/\/[^\s"'<>)]+/gi) ]
            .filter((match) => match[0].startsWith(ownUrl))
            .map((match) => ({ reference: match[0], target: match[0].slice(ownUrl.length), base: '.' }))

        const localReferences = references(clean, extension)
            .filter((reference) => !/^([a-z][a-z+.-]*:|#|\/\/)/i.test(reference))
            .map((reference) => ({ reference, target: reference, base: path.dirname(file) }))

        for(const { reference, target, base } of [ ...ownReferences, ...localReferences ])
        {
            // Caminho começando em "/" quebra quando o site fica numa subpasta
            if(target.startsWith('/'))
            {
                errors.push(`${file}: caminho absoluto ${reference}`)
                continue
            }

            let relative = target.split(/[?#]/)[0]
            try { relative = decodeURIComponent(relative) } catch {}

            if(relative && !existsSync(path.join(folder, base, relative)))
                errors.push(`${file}: caminho inexistente ${reference}`)
        }
    }

    return { errors, warnings, weights, total }
}

if(process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href)
{
    if(!process.argv[2])
    {
        console.error('Uso: node scripts/check-site.mjs <pasta>')
        process.exit(1)
    }

    const { errors, warnings, weights, total } = checkSite(process.argv[2])
    const megabytes = (bytes) => `${(bytes / 1024 / 1024).toFixed(2)} MB`

    for(const warning of warnings)
        console.log(`AVISO ${warning}`)

    console.log(`\nPeso total: ${megabytes(total)}`)
    for(const [ type, size ] of Object.entries(weights).sort((a, b) => b[1] - a[1]))
        console.log(`  ${type.padEnd(15)} ${megabytes(size)}`)

    if(errors.length)
    {
        console.error(`\n${errors.length} problema(s):`)
        for(const error of errors)
            console.error(`  - ${error}`)
        process.exit(1)
    }

    console.log('\nSite conferido: nenhum problema.')
}
