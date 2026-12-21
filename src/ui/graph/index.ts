// The graph kit (decision 189): what a node graph on Svelte Flow is drawn with, shared by a setup's graph and the
// stage's, kept to be lifted into cell-ui: it imports nothing but itself, Svelte and Svelte Flow, and reads no colour,
// size or font but cell-ui's tokens (tools/ui.test.ts). Its box, a wire's path and what moves along it, two ways of
// fitting the graph to its box, and the router that draws wires in right angles between columns, never behind a node.
export { default as GraphBox } from './GraphBox.svelte';
export { default as Marks } from './Marks.svelte';
export { default as Fit } from './Fit.svelte';
export { default as Refit } from './Refit.svelte';
export { wirePath, type Ends } from './path';
export { CLEAR, LANE, labelAt, roundedPath, routeWires, type Box, type Point, type WireEnds } from './route';
