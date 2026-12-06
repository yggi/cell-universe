import { mount } from 'svelte';
import '@fontsource-variable/ibm-plex-sans';
import '@fontsource-variable/jetbrains-mono';
import './app/theme.css';
import './ui/controls.css';
import App from './App.svelte';

mount(App, { target: document.getElementById('app')! });

// Offline for the field: only in a built app, so the dev server is never cached.
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => undefined);
