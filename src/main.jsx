import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { ErrorBoundary } from './components/common/ErrorBoundary.jsx'
import './utils/chartTheme'
import './index.css'

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
    if (import.meta.env.PROD) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('/sw.js').catch(() => {});
        });
    } else if (import.meta.env.DEV) {
        navigator.serviceWorker.getRegistrations().then((regs) => {
            regs.forEach((r) => r.unregister().catch(() => {}));
        }).catch(() => {});
        if ('caches' in window) {
            caches.keys().then((keys) => {
                keys.filter((k) => k.startsWith('edm-lean-')).forEach((k) => caches.delete(k).catch(() => {}));
            }).catch(() => {});
        }
    }
}

ReactDOM.createRoot(document.getElementById('root')).render(
    <ErrorBoundary>
        <App />
    </ErrorBoundary>
)
