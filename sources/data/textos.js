// Todas as mensagens do jogo ficam aqui, para ajustar sem mexer na lógica.
// Cada item de `linhas` é uma linha na tela.

export const abertura = {
    titulo: 'Boas festas!',
    texto: 'Que bom ter você aqui. Eu sou o Edu Vaz e fiz este mundinho para agradecer a quem marcou o meu 2026.\n\nPegue o carro e explore sem pressa. Cada luz pelo caminho guarda um agradecimento.\n\nFeliz Natal e um ótimo 2027!',
}

export const agradecimentos = [
    'Obrigado por dividir 2026 comigo.',
    'Obrigado pelas conversas que mudaram meu jeito de pensar.',
    'Obrigado pela paciência nos dias difíceis.',
    'Obrigado por comemorar minhas conquistas como se fossem suas.',
    'Obrigado por me dizer a verdade quando eu precisava ouvir.',
    'Obrigado por me ensinar tanto, às vezes sem perceber.',
    'Obrigado pelas risadas no meio da correria.',
    'Obrigado por acreditar antes de dar certo.',
]

export const linhaDoTempo = [
    { titulo: 'O começo', linhas: [ 'Toda estrada boa começa', 'com boa companhia.' ] },
    { titulo: 'Os primeiros passos', linhas: [ 'Ninguém aprende nada sozinho.' ] },
    { titulo: 'As curvas', linhas: [ 'Quando o plano mudou,', 'você continuou por perto.' ] },
    { titulo: 'As subidas', linhas: [ 'O que era pesado ficou leve', 'porque foi dividido.' ] },
    { titulo: 'As vitórias', linhas: [ 'Elas têm mais graça', 'com gente para comemorar.' ] },
    { titulo: 'A chegada', linhas: [ '2026 valeu a pena,', 'e você faz parte disso.' ] },
]

export const convites = [
    { id: 'comece-pequeno', titulo: 'Comece pequeno', curto: [ 'Comece', 'pequeno' ], linhas: [ 'Escolha uma tarefa chata', 'da semana e peça ajuda', 'a uma IA.' ] },
    { id: 'tire-do-papel', titulo: 'Tire do papel', curto: [ 'Tire', 'do papel' ], linhas: [ 'Em 2027, dá para testar', 'aquela ideia da gaveta', 'numa tarde.' ] },
    { id: 'aprenda', titulo: 'Aprenda do seu jeito', curto: [ 'Aprenda do', 'seu jeito' ], linhas: [ 'Pergunte de novo,', 'de outro jeito,', 'quantas vezes quiser.' ] },
    { id: 'ganhe-tempo', titulo: 'Ganhe tempo', curto: [ 'Ganhe', 'tempo' ], linhas: [ 'Deixe o repetitivo', 'com a máquina e fique', 'com as pessoas.' ] },
    { id: 'crie-junto', titulo: 'Crie junto', curto: [ 'Crie', 'junto' ], linhas: [ 'A IA acelera, mas quem', 'dá sentido é gente.', 'Bora construir?' ] },
]

export const natal = {
    presente: (atual, total) => `Presente ${atual} de ${total}. Ele já está na árvore!`,
    todosPresentes: 'Você achou todos! Agora vá até a árvore de Natal.',
    faltamPresentes: (faltam) => faltam === 1 ? 'Falta 1 presente para acender a árvore. Veja no mapa!' : `Faltam ${faltam} presentes para acender a árvore. Veja no mapa!`,
    faixa: 'FELIZ NATAL!',
    arvoreTitulo: 'Feliz Natal!',
    arvoreTexto: 'Que não faltem luz, mesa cheia e gente querida por perto.',
}

export const final = {
    bloqueado: (faltam) => faltam === 1 ? 'Veja mais 1 convite para soltar os fogos.' : `Veja mais ${faltam} convites para soltar os fogos.`,
    titulo: 'Feliz 2027!',
    texto: 'Que venha um ano com saúde, gente boa e muitas oportunidades. Obrigado por fazer parte da minha história.',
    assinatura: 'Edu Vaz',
}

export const monster = {
    nome: 'MONSTER',
    acao: 'Beber Monster',
    turboTitulo: 'Modo Monster!',
    turboTexto: 'Turbo ligado por 10 segundos. Segura o volante!',
}
