// Progresso salvo no aparelho. O prefixo evita conflito com outros sites
// publicados no mesmo domínio do GitHub Pages.
const PREFIX = 'bf2027:'

export const storage = {
    get(key)
    {
        try { return localStorage.getItem(PREFIX + key) }
        catch { return null } // Navegação privada pode bloquear o armazenamento
    },

    set(key, value)
    {
        try { localStorage.setItem(PREFIX + key, value) }
        catch { /* Sem armazenamento, o jogo segue sem salvar */ }
    },

    remove(key)
    {
        try { localStorage.removeItem(PREFIX + key) }
        catch { /* Idem */ }
    }
}
