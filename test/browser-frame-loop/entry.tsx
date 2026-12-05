const leg = new URLSearchParams(location.search).get('leg')
const entry = leg === 'mixed' ? import('./mixed') : leg === 'public' ? import('./public') : import('./source')
entry.catch(error => {
    document.querySelector('#status')!.textContent = `Fixture failed: ${String(error)}`
    console.error(error)
})
