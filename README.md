# Boas Festas 2027

Um jogo de navegador para agradecer 2026 e receber 2027: você dirige um carro por um mapa de Natal, coleta presentes, descobre agradecimentos e solta os fogos. Um presente de Edu Vaz.

Jogar: https://eduvazrd.github.io/boas-festas-2027/

## Como rodar

Precisa do Node.js 22 ou mais novo.

```sh
npm ci
npm run dev
```

O terminal mostra o endereço para abrir no navegador (no computador ou no celular, na mesma rede).

## Como conferir antes de publicar

```sh
npm test
npm run build
npm run check
```

`npm run check` analisa a pasta `dist`: arquivos faltando, recursos de outros domínios, termos proibidos e peso total.

## Como publicar

Envie para a branch `main`. O fluxo em `.github/workflows/pages.yml` testa, gera o site e publica no GitHub Pages. Na primeira vez, escolha "GitHub Actions" em Settings > Pages > Source.

## Onde mudar os textos

`sources/data/textos.js`

## Licença

Baseado em código aberto sob licença MIT; veja [LICENSE](LICENSE). As fontes usam a licença OFL (`static/fonts/`).
