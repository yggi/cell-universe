// The device pages' mockups (cell-universe, 2026-12-09): proposals drawn with the app's own components and its drivers'
// data, served by the dev server alone at /tools/mockups/ and never built into the app. `shots.mjs` keeps their pictures.
import { mount } from 'svelte';
// the device's state before the devices it follows, as the app's own import order has it
import '../../src/app/states.svelte';
import '@fontsource-variable/ibm-plex-sans';
import '@fontsource-variable/jetbrains-mono';
import '../../src/app/theme.css';
import '../../src/ui/controls.css';
import '../../src/ui/layout.css';
import Mockups from './Mockups.svelte';

mount(Mockups, { target: document.getElementById('app')! });
