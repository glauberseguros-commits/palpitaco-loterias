import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

const product = 'loterias'
const officialOrigin = 'https://palpitacojb.com.br'

if (window.location.origin !== officialOrigin) {
  window.location.replace(
    officialOrigin + '/login?product=' +
    encodeURIComponent(product),
  )
} else {
  const bridgeUrl = new URL(
    '/palpitaco-session-gate-v1.js',
    window.location.origin,
  ).href

  import(/* @vite-ignore */ bridgeUrl)
    .then(({ mountPalpitacoProduct }) => {
      mountPalpitacoProduct(product, () => {
        const root = createRoot(document.getElementById('root'))

        root.render(
          <StrictMode>
            <App />
          </StrictMode>,
        )

        return () => root.unmount()
      })
    })
    .catch(() => {
      document.getElementById('root').textContent =
        'Não foi possível verificar a sessão. Atualize a página.'
    })
}
