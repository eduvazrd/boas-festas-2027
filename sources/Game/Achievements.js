import * as THREE from 'three/webgpu'
import achievementsData from '../data/achievements.js'
import { Game } from './Game.js'
import { timeToReadableString } from './utilities/time.js'
import { storage } from './utilities/storage.js'
import { createAchievementRules, getRewardThresholds } from './utilities/achievementRules.js'
import { uniform } from 'three/tsl'
import { Events } from './Events.js'

export class Achievements
{
    constructor()
    {
        this.game = Game.getInstance()

        this.events = new Events()

        this.rules = createAchievementRules(achievementsData)
        this.rules.restore(storage.get('achievements'))
        this.groups = this.rules.groups

        this.setMenu()
        this.setSounds()
        this.setItems()
        this.setGlobalProgress()
        this.setRewards()
        this.setReset()

        this.globalProgress.update()
        this.rewards.update()

        // Grava de volta já limpo (inclui allDone concedida ao carregar)
        this.save()
    }

    save()
    {
        storage.set('achievements', this.rules.serialize())
    }

    setGlobalProgress()
    {
        this.globalProgress = {}
        
        this.globalProgress.element = this.menu.instance.contentElement.querySelector('.js-global-progress')
        this.globalProgress.currentElement = this.globalProgress.element.querySelector('.js-current')
        this.globalProgress.totalElement = this.globalProgress.element.querySelector('.js-total')
        this.globalProgress.timeElement = this.globalProgress.element.querySelector('.js-time')
        
        this.globalProgress.achieved = false
        this.globalProgress.achievedCount = 0
        this.globalProgress.totalCount = this.rules.totalCount
        this.globalProgress.ratioUniform = uniform(0)

        const readTime = (key) =>
        {
            const value = parseFloat(storage.get(key))
            return Number.isFinite(value) ? value : null
        }

        this.globalProgress.timeStart = readTime('achievementsTimeStart') ?? 0
        this.globalProgress.timeEnd = readTime('achievementsTimeEnd') ?? 0

        this.globalProgress.update = () =>
        {
            this.globalProgress.achievedCount = this.rules.getAchievedCount()
            this.globalProgress.ratioUniform.value = this.globalProgress.achievedCount / this.globalProgress.totalCount

            this.globalProgress.totalElement.textContent = this.globalProgress.totalCount
            this.globalProgress.currentElement.textContent = this.globalProgress.achievedCount

            if(this.globalProgress.achievedCount === this.globalProgress.totalCount && !this.globalProgress.achieved)
            {
                // Primeira vez que completa: guarda o momento
                if(readTime('achievementsTimeEnd') === null)
                {
                    this.globalProgress.timeEnd = this.game.player.timePlayed.all
                    storage.set('achievementsTimeEnd', this.globalProgress.timeEnd)
                }

                this.globalProgress.timeElement.textContent = timeToReadableString(Math.max(this.globalProgress.timeEnd - this.globalProgress.timeStart, 0))

                this.globalProgress.achieved = true
                this.globalProgress.element.classList.add('is-achieved')
            }
        }

        this.globalProgress.reset = () =>
        {
            this.globalProgress.achieved = false
            this.globalProgress.timeStart = this.game.player.timePlayed.all
            this.globalProgress.timeEnd = 0
            storage.set('achievementsTimeStart', this.globalProgress.timeStart)
            storage.remove('achievementsTimeEnd')

            this.globalProgress.element.classList.remove('is-achieved')
        }
    }

    setRewards()
    {
        this.rewards = {}
        this.rewards.elements = this.menu.instance.contentElement.querySelectorAll('.js-reward')
        this.rewards.items = new Map()
        this.rewards.default = null
        this.rewards.count = this.rewards.elements.length

        const thresholds = getRewardThresholds(this.rewards.count, this.globalProgress.totalCount)

        // Items
        let i = 0
        for(const rewardElement of this.rewards.elements)
        {
            const item = {}
            item.name = rewardElement.dataset.name
            item.element = rewardElement
            item.threshold = thresholds[i]
            item.locked = true
            item.tooltipTextElement = item.element.querySelector('.js-tooltip strong')

            item.element.addEventListener('click', (event) =>
            {
                event.preventDefault()

                const changed = this.rewards.set(item.name)

                if(changed)
                {
                    this.game.menu.close()
                }
            })

            if(typeof rewardElement.dataset.default !== 'undefined')
                this.rewards.default = item

            this.rewards.items.set(item.name, item)

            i++
        }

        // Current
        this.rewards.current = this.rewards.default

        const localRewardName = storage.get('achievementsReward')
        if(localRewardName)
        {
            const item = this.rewards.items.get(localRewardName)
            if(item)
                this.rewards.current = item
        }
        this.rewards.current.element.classList.add('is-active')

        // Set method
        this.rewards.set = (itemName) =>
        {
            const item = this.rewards.items.get(itemName)

            if(item && !item.locked && item !== this.rewards.current)
            {
                if(this.rewards.current)
                {
                    this.rewards.current.element.classList.remove('is-active')
                }

                this.rewards.current = item
                this.rewards.current.element.classList.add('is-active')

                // Sound
                this.sounds.paint.play()

                // Event
                this.events.trigger('rewardActiveChange', [ this.rewards.current ])

                // Save
                storage.set('achievementsReward', item.name)

                return true
            }

            return false
        }

        // Update
        this.rewards.update = () =>
        {
            this.rewards.items.forEach(item =>
            {
                // Unlock
                if(this.globalProgress.achievedCount >= item.threshold)
                {
                    if(item.locked)
                    {
                        item.locked = false
                        item.element.classList.remove('is-locked')
                        item.element.classList.remove('has-tooltip')
                    }
                }
                // Lock
                else
                {
                    if(!item.locked)
                    {
                        item.locked = true
                        item.element.classList.add('is-locked')
                        item.element.classList.add('has-tooltip')

                        if(item === this.rewards.current)
                        {
                            this.rewards.set(this.rewards.default.name)
                        }
                    }
                    item.tooltipTextElement.textContent = item.threshold

                    // Current should be locked (shouldn't happen but you never know)
                    if(item === this.rewards.current)
                    {
                        this.rewards.set(this.rewards.default.name)
                    }
                }
            })
        }
    }

    setItems()
    {
        const itemsElement = this.menu.instance.contentElement.querySelector('.js-items')

        for(const [ name, title, description, total ] of achievementsData)
        {
            // HTML
            const html = /* html */`
                <div class="title">${title}</div>
                <div class="description">
                    <div class="text">${description}</div>
                    <div class="progress">
                        <div class="check-icon"></div>
                        <span class="check"></span>
                        <span class="current">0</span> / <span>${total}</span>
                    </div>
                </div>
                <div class="bar">
                    <div class="fill"></div>
                </div>
            `

            const itemElement = document.createElement('div')
            itemElement.classList.add('achievement')
            itemElement.innerHTML = html
            itemsElement.append(itemElement)

            const currentElement = itemElement.querySelector('.current')
            const fillElement = itemElement.querySelector('.bar .fill')

            const achievement = { total, achieved: false }

            achievement.render = () =>
            {
                const count = this.rules.getCount(name)
                achievement.achieved = this.rules.isAchieved(name)

                currentElement.textContent = count
                fillElement.style.transform = `scaleX(${count / total})`
                itemElement.classList.toggle('is-achieved', achievement.achieved)
            }

            achievement.celebrate = () =>
            {
                // Confetti
                if(this.game.world.confetti)
                {
                    this.game.world.confetti.pop(this.game.player.position.clone())
                    this.game.world.confetti.pop(this.game.player.position.clone().add(new THREE.Vector3(1, -1, 1.5)))
                    this.game.world.confetti.pop(this.game.player.position.clone().add(new THREE.Vector3(1, -1, -1.5)))
                }

                // Sound
                this.sounds.achieve.play()

                // Notification
                const notificationHtml = /* html */`
                    <div class="top">
                        <div class="title">${title}</div>
                        <div class="progress">
                            <div class="check-icon"></div>
                            <span class="check"></span>
                            <span class="current">${total}</span> / <span>${total}</span>
                        </div>
                    </div>
                    <div class="bottom">
                        <div class="description">${description}</div>
                        <div class="open-icon"></div>
                    </div>
                `

                this.game.notifications.show(
                    notificationHtml,
                    'achievement',
                    4,
                    () =>
                    {
                        this.game.inputs.interactiveButtons.clearItems()
                        this.game.menu.open('achievements')
                    }
                )
            }

            this.groups.get(name).items = [ achievement ]
            achievement.render()
        }
    }

    setMenu()
    {
        this.menu = {}
        this.menu.instance = this.game.menu.items.get('achievements')
    }

    setSounds()
    {
        this.sounds = {}
        
        this.sounds.achieve = this.game.audio.register({
            path: 'sounds/achievements/Money Reward 2.mp3',
            autoplay: false,
            loop: false,
            volume: 0.4,
            antiSpam: 0.5
        })

        this.sounds.paint = this.game.audio.register({
            path: 'sounds/vehicle/paint/Spray Paint 14.mp3',
            autoplay: false,
            loop: false,
            volume: 0.4,
            antiSpam: 0.5
        })
    }

    setReset()
    {
        const button = this.menu.instance.contentElement.querySelector('.js-button-reset')
        const label = 'Zerar conquistas'
        const steps = [ 'Tem certeza?', 'Certeza mesmo?', 'Pronto!' ]

        let clickCount = 0
        button.textContent = label

        button.addEventListener('click', (event) =>
        {
            event.preventDefault()

            button.textContent = steps[ clickCount ]
            clickCount++

            if(clickCount === steps.length)
            {
                clickCount = 0
                this.reset()
            }
        })

        button.addEventListener('mouseleave', (event) =>
        {
            event.preventDefault()
            clickCount = 0

            button.textContent = label
        })
    }

    setProgress(name, progress)
    {
        this.applyResult(name, this.rules.setProgress(name, progress))
    }

    addProgress(name)
    {
        this.applyResult(name, this.rules.addProgress(name))
    }

    applyResult(name, { changed, unlocked })
    {
        if(!changed)
            return

        this.save()
        this.groups.get(name).items[0].render()

        if(!unlocked.length)
            return

        this.globalProgress.update()
        this.rewards.update()

        for(const unlockedName of unlocked)
        {
            const achievement = this.groups.get(unlockedName).items[0]
            achievement.render()
            achievement.celebrate()
        }
    }

    reset()
    {
        this.game.player.distanceDriven.reset()

        this.rules.reset()
        this.groups.forEach(group => group.items[0].render())

        this.globalProgress.reset()
        this.save()
        this.globalProgress.update()
        this.rewards.update()

        this.events.trigger('reset')

        // Quem já está fora da largada não precisa sair de novo
        const landing = this.game.world.areas?.landing
        if(landing && !landing.isIn)
            this.setProgress('landingLeave', 1)
    }
}
