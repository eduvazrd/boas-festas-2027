// Regras das conquistas sem DOM nem 3D, para poderem ser testadas no Node

export const ALL_DONE = 'allDone'
export const FAST_FINISH_SECONDS = 30

export const isFastFinish = (seconds) => seconds > 0 && seconds < FAST_FINISH_SECONDS

// Recompensas distribuídas igualmente entre 0 e o total de conquistas
export const getRewardThresholds = (rewardCount, total) =>
{
    return Array.from({ length: rewardCount }, (_, i) => Math.round(i / Math.max(rewardCount - 1, 1) * total))
}

const isId = (value) => (typeof value === 'string' && value !== '') || Number.isFinite(value)

export const createAchievementRules = (definitions) =>
{
    const groups = new Map()

    for(const [ name, , , total, unique = false ] of definitions)
        groups.set(name, { name, total, unique, progress: unique ? new Set() : 0 })

    const getCount = (name) =>
    {
        const group = groups.get(name)

        if(!group)
            return 0

        return Math.min(group.unique ? group.progress.size : group.progress, group.total)
    }

    const isAchieved = (name) => groups.has(name) && getCount(name) >= groups.get(name).total

    const getAchievedCount = () => [ ...groups.keys() ].filter(isAchieved).length

    // Só aceita valores válidos e nunca anda para trás
    const apply = (group, value) =>
    {
        if(group.unique)
        {
            for(const id of Array.isArray(value) ? value : [ value ])
            {
                if(isId(id))
                    group.progress.add(id)
            }
        }
        else if(Number.isFinite(value) && value > group.progress)
        {
            group.progress = Math.min(value, group.total)
        }
    }

    const grantAllDone = () =>
    {
        const allDone = groups.get(ALL_DONE)

        if(!allDone || isAchieved(ALL_DONE))
            return false

        for(const name of groups.keys())
        {
            if(name !== ALL_DONE && !isAchieved(name))
                return false
        }

        allDone.progress = allDone.total
        return true
    }

    // Retorna se algo mudou (para salvar) e o que acabou de ser conquistado (para comemorar)
    const setProgress = (name, value) =>
    {
        const group = groups.get(name)
        const result = { changed: false, unlocked: [] }

        // allDone é derivada das outras, ninguém a concede de fora
        if(!group || name === ALL_DONE)
            return result

        const wasAchieved = isAchieved(name)
        const previousCount = getCount(name)

        apply(group, value)

        result.changed = getCount(name) !== previousCount

        if(!wasAchieved && isAchieved(name))
        {
            result.unlocked.push(name)

            if(grantAllDone())
                result.unlocked.push(ALL_DONE)
        }

        return result
    }

    const addProgress = (name, amount = 1) =>
    {
        const group = groups.get(name)

        if(!group || group.unique)
            return { changed: false, unlocked: [] }

        return setProgress(name, group.progress + amount)
    }

    const reset = () =>
    {
        for(const group of groups.values())
            group.progress = group.unique ? new Set() : 0
    }

    const serialize = () =>
    {
        const data = {}

        for(const [ name, group ] of groups)
        {
            if(group.unique && group.progress.size)
                data[name] = [ ...group.progress ]
            else if(!group.unique && group.progress > 0)
                data[name] = group.progress
        }

        return JSON.stringify(data)
    }

    // Aceita qualquer texto: o que estiver corrompido é ignorado
    const restore = (text) =>
    {
        let data = null

        try { data = JSON.parse(text) }
        catch { /* Segue com progresso vazio */ }

        reset()

        if(data && typeof data === 'object')
        {
            for(const [ name, group ] of groups)
            {
                if(name === ALL_DONE || !Object.hasOwn(data, name))
                    continue

                // Grupo de únicos só aceita lista
                if(!group.unique || Array.isArray(data[name]))
                    apply(group, data[name])
            }
        }

        grantAllDone()
    }

    return {
        groups,
        totalCount: groups.size,
        getCount,
        isAchieved,
        getAchievedCount,
        setProgress,
        addProgress,
        reset,
        serialize,
        restore
    }
}
