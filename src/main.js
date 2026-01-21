import { Sim } from './sim.js';
import { UI } from './ui.js';

const canvas = document.getElementById('viewport');
const sim = new Sim(canvas);
const ui = new UI(sim);

sim.start();