import { Game } from '../Game.js'

const escapeHtml = (text) => text.replace(/[&<>]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[character])

// Aviso rápido no topo da tela. Com o mesmo id, avisos repetidos não se acumulam.
export const showNotice = (title, text, id = null) =>
{
    const html = /* html */`
        <div class="top">
            <div class="title">${escapeHtml(title)}</div>
        </div>
        <div class="bottom">
            <div class="description">${escapeHtml(text)}</div>
        </div>
    `

    Game.getInstance().notifications.show(html, 'achievement', 4, null, id)
}

// Mensagem em destaque, que a pessoa fecha quando quiser
export const showMessage = ({ titulo = '', texto = '', assinatura = '' }) =>
{
    const { modals, inputs } = Game.getInstance()
    const { element } = modals.items.get('message')

    element.querySelector('.js-message-title').textContent = titulo
    element.querySelector('.js-message-text').textContent = texto
    element.querySelector('.js-message-signature').textContent = assinatura

    inputs.interactiveButtons.clearItems()
    modals.open('message')
}
