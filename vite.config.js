import { readFileSync } from 'node:fs'
import wasm from 'vite-plugin-wasm'

// A licença MIT exige que o aviso acompanhe o que é publicado
const license = () => ({
    name: 'emit-license',
    apply: 'build',
    generateBundle()
    {
        this.emitFile({ type: 'asset', fileName: 'LICENSE', source: readFileSync(new URL('./LICENSE', import.meta.url)) })
    }
})

export default {
    root: 'sources/', // Onde fica o index.html
    publicDir: '../static/', // Arquivos servidos como estão (relativo a "root")
    base: './', // Caminhos relativos, para funcionar em subpasta do GitHub Pages
    server:
    {
        host: true, // Acessível na rede local, para testar no celular
        open: false
    },
    build:
    {
        outDir: '../dist',
        emptyOutDir: true,
        sourcemap: false,
        rolldownOptions:
        {
            output:
            {
                // Bibliotecas em arquivos próprios: continuam no cache quando só o jogo muda
                codeSplitting:
                {
                    groups:
                    [
                        { name: 'three', test: /node_modules[\\/]three[\\/]/ },
                        { name: 'rapier', test: /node_modules[\\/]@dimforge[\\/]/ }
                    ]
                }
            }
        }
    },
    plugins:
    [
        wasm(),
        license()
    ]
}
