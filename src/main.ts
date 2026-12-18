import { mount } from 'svelte';
import '@fontsource-variable/ibm-plex-sans';
import '@fontsource-variable/jetbrains-mono';
import './app/theme.css';
import '@yggi/cell-ui/ui/controls.css';
import '@yggi/cell-ui/ui/layout.css';
import App from './App.svelte';
import { watchErrors } from './app/alarms';
import { update } from './app/update.svelte';
import { refuseZoom } from './app/nozoom';

// a failure anywhere raises a notice, never only the console (decision 081)
watchErrors();
// the page is not zoomed, what zooms itself is (decision 134)
refuseZoom();
mount(App, { target: document.getElementById('app')! });
// a newer build taken without a manual refresh, which an installed app hasn't (cell-universe#60)
update.watch();

// Offline for the field: only in a built app, so the dev server is never cached.
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => undefined);
