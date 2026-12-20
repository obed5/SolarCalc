import '@fontsource/chivo/latin-400.css';
import '@fontsource/chivo/latin-500.css';
import '@fontsource/chivo/latin-700.css';
import '@fontsource/chivo/latin-800.css';
import '@fontsource/chivo-mono/latin-400.css';
import '@fontsource/chivo-mono/latin-500.css';
import '@fontsource/chivo-mono/latin-600.css';
import '@fontsource/newsreader/latin-400.css';
import '@fontsource/newsreader/latin-400-italic.css';

import { createInertiaApp } from '@inertiajs/react';
import { createRoot } from 'react-dom/client';
import type { ComponentType } from 'react';
import { NavigationPreloader } from '@/components/ui/Preloader';

const appName = import.meta.env.VITE_APP_NAME || 'Jawen Services';
const pages = import.meta.glob<{ default: ComponentType }>('./pages/**/*.tsx');

function dismissBootPreloader(): void {
    const preloader = document.getElementById('solarcalc-boot-preloader');
    if (!preloader) return;
    requestAnimationFrame(() => {
        preloader.classList.add('is-hidden');
        window.setTimeout(() => preloader.remove(), 280);
    });
}

createInertiaApp({
    title: (title) => (title ? `${title} — ${appName}` : appName),
    resolve: async (name) => {
        const loader = pages[`./pages/${name}.tsx`];
        if (!loader) {
            throw new Error(`Page Inertia introuvable : ./pages/${name}.tsx`);
        }
        return (await loader()).default;
    },
    setup({ el, App, props }) {
        createRoot(el).render(
            <>
                <NavigationPreloader />
                <App {...props} />
            </>
        );
        dismissBootPreloader();
    },
    progress: {
        color: '#C77700',
        showSpinner: false,
    },
});
