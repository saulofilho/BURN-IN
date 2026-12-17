// Palettes and the tagline generator.

const six = (c) => [c, c, c, c, c, c];

export const PALETTES = {
  phosphor: {
    label: 'Phosphor',
    line: '#40ff59', fill: '#082110', word: '#7dff8a', ext: '#0f5c18',
    tag: '#7dff8a', accent: '#ff2a1a', stripes: six('#40ff59'),
  },
  electric: {
    label: 'Electric',
    line: '#2266ff', fill: '#08133b', word: '#f2f7ff', ext: '#1a44f0',
    tag: '#9ad8ff', accent: '#ff2a6a',
    stripes: ['#29c4ff', '#1a66ff', '#4a28f0', '#29c4ff', '#1a66ff', '#4a28f0'],
  },
  amber: {
    label: 'Amber',
    line: '#ff650f', fill: '#3a1303', word: '#ffefca', ext: '#f03a0a',
    tag: '#ffc15c', accent: '#ff1f1f',
    stripes: ['#ffcc1a', '#ff820d', '#ff300d', '#ffcc1a', '#ff820d', '#ff300d'],
  },
  acid: {
    label: 'Acid',
    line: '#e4ff1c', fill: '#1d2405', word: '#e4ff1c', ext: '#2b3dff',
    tag: '#e4ff1c', accent: '#ff2a1a', stripes: six('#e4ff1c'),
  },
  magenta: {
    label: 'Magenta',
    line: '#ff2bd6', fill: '#2b0527', word: '#ffe8fb', ext: '#6a1bff',
    tag: '#ffa8f0', accent: '#29e0ff',
    stripes: ['#ff2bd6', '#b02bff', '#2b6bff', '#ff2bd6', '#b02bff', '#2b6bff'],
  },
  spectrum: {
    label: 'Spectrum',
    line: '#ffffff', fill: '#1a1214', word: '#ffffff', ext: '#5a2bff',
    tag: '#ffffff', accent: '#ff2a3a',
    stripes: ['#4be36b', '#ffd21a', '#ff8a1a', '#ff2a3a', '#c23cff', '#2a9bff'],
  },
};

const SCALE = ['GLOBAL', 'PLANETARY', 'WORLD', 'HUMAN', 'CIVILIAN', 'ORBITAL', 'CONTINENTAL',
  'INTEGRATED', 'ENGINEERED', 'AUTONOMOUS', 'MUNICIPAL', 'TOTAL'];
const DOMAIN = ['NUTRITION', 'CREDIT', 'HABITAT', 'BIOLOGY', 'PERFORMANCE', 'DISTRIBUTION',
  'OBSERVATION', 'COGNITIVE PROCESSING', 'SOCIAL DATA', 'BIOENERGY', 'LOGISTICS',
  'PHOTOSYNTHESIS', 'MEMORY', 'LEISURE', 'SLEEP', 'WEATHER', 'IDENTITY', 'HYDRATION',
  'ATTENTION', 'GENETIC', 'COMFORT', 'SECURITY'];
const SUFFIX = ['SYSTEMS', 'INDUSTRIES', 'NETWORK', 'GROUP', 'TECHNOLOGIES', 'DIVISION',
  'AUTHORITY', 'CONSORTIUM', 'SERVICES'];

const pick = (a) => a[Math.floor(Math.random() * a.length)];

export function randomTagline() {
  const main = `${pick(SCALE)} ${pick(DOMAIN)} ${pick(SUFFIX)}`;
  if (Math.random() < 0.25) {
    let d = pick(DOMAIN);
    return `${pick(['ENGINEERED', 'CIVILIAN', 'ORBITAL', 'APPLIED'])} ${d} / ${main}`;
  }
  return main;
}
