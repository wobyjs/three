void (async () => {
    const fixture = window.__frameLoopFixture
    const checks = []
    const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))
    const assert = (condition, name) => {
        checks.push({ name, passed: Boolean(condition) })
        if (!condition) throw new Error(name)
    }
    const current = () => fixture.snapshot().find(state => state.id === 'demand' && state.alive)
    const measure = () => fixture.measure(650)
    const panel = fixture.panels.demand
    window.__fixtureVerification = { status: 'running', checks }
    try {
        assert(document.visibilityState === 'visible', 'browser is visible')
        await wait(500)
        const idle = await measure()
        const demandBefore = idle.before.find(state => state.id === 'demand')
        const demandAfter = idle.after.find(state => state.id === 'demand')
        const alwaysBefore = idle.before.find(state => state.id === 'always')
        const alwaysAfter = idle.after.find(state => state.id === 'always')
        assert(demandAfter.renders === demandBefore.renders, 'demand settles idle')
        assert(alwaysAfter.renders > alwaysBefore.renders, 'default always keeps rendering')
        assert(demandAfter.children === 1 && alwaysAfter.children === 1, 'both scenes contain cube')
        const constructors = current().constructors
        const renders = current().renders
        panel.move()
        await wait(400)
        assert(current().meshX === 1.25 && current().renders > renders, 'reactive position redraws')
        assert(current().constructors === constructors, 'position preserves instance identity')
        panel.rotate()
        await wait(300)
        const rotating = await measure()
        assert(rotating.after[0].renders > rotating.before[0].renders, 'autoRotate keeps demand active')
        panel.toggleEnabled()
        await wait(350)
        const disabled = await measure()
        assert(disabled.after[0].renders === disabled.before[0].renders, 'disabled autoRotate settles idle')
        panel.toggleEnabled()
        await wait(300)
        const reenabled = await measure()
        assert(reenabled.after[0].renders > reenabled.before[0].renders, 're-enabled autoRotate resumes')
        panel.rotate()
        await wait(1400)
        const stopped = await measure()
        assert(stopped.after[0].renders === stopped.before[0].renders, 'autoRotate release settles')
        const priorSize = current().size.join(',')
        const priorResizeRenders = current().renders
        panel.resize()
        await wait(400)
        assert(current().size.join(',') !== priorSize && current().renders > priorResizeRenders, 'resize redraws')
        panel.setMode('always')
        await wait(250)
        const continuous = await measure()
        assert(continuous.after[0].renders > continuous.before[0].renders, 'reactive mode switches to always')
        panel.setMode('demand')
        await wait(400)
        const demand = await measure()
        assert(demand.after[0].renders === demand.before[0].renders, 'reactive mode switches back to demand')
        panel.delayChild()
        await wait(200)
        assert(current().children === 1, 'unresolved constructor does not attach')
        panel.resolveChild()
        await wait(450)
        assert(current().children === 2, 'resolved owned constructor attaches')
        const data = panel.capture()
        assert(data.startsWith('data:image/png;base64,'), 'existing renderer capture returns PNG')
        panel.delayChild()
        const old = fixture.records.find(state => state.id === 'demand' && state.alive)
        panel.teardown()
        const stoppedFrames = old.frames
        const stoppedRenders = old.renders
        panel.resolveChild()
        await wait(500)
        const disposed = fixture.snapshot().find(state => state.id === 'demand' && !state.alive)
        assert(disposed.callbacks === 0 && disposed.scenes === 0 && disposed.cameras === 0 && disposed.renderers === 0, 'teardown removes registrations and callbacks')
        assert(old.frames === stoppedFrames && old.renders === stoppedRenders, 'dead generation stops rendering')
        assert(old.scene.children.length === 0, 'late resolution after teardown does not attach')
        panel.remount()
        await wait(450)
        assert(current().generation === 2 && current().constructors === 5 && current().callbacks === 3 && current().children === 1, 'remount creates one clean generation')
        assert(fixture.errors.length === 0, 'no browser errors')
        window.__fixtureVerification = { status: 'passed', checks, idle, snapshot: fixture.snapshot(), errors: fixture.errors }
    } catch (error) {
        window.__fixtureVerification = { status: 'failed', checks, message: String(error), snapshot: fixture.snapshot(), errors: fixture.errors }
    }
})()
