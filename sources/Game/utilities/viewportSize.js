// Aba aberta em segundo plano pode medir 0×0. Sem um tamanho provisório, a conta
// da câmera vira NaN e a neve e as folhas somem mesmo depois de a aba aparecer.
const FALLBACK = { width: 1280, height: 720 }

export const toViewportSize = (bounding) =>
{
    const { width, height } = bounding.width > 0 && bounding.height > 0 ? bounding : FALLBACK

    return { width, height, ratio: width / height }
}
