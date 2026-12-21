import { FOREST_BOSS, FOREST_GATES, FOREST_SPECIALS, FOREST_SPAWN, FOREST_STAGES, FOREST_TRAILS, FOREST_WORLD } from './forestQuest.js';

export const RPG_MAP_THEME_KEY = 'evm_rpg_map_theme';

const village = {
  id: 'village',
  name: 'Vocabulary Village',
  description: 'Cozy paths, cheerful homes, and a fountain plaza.',
  world: { width: 2025, height: 1350 },
  spawn: { x: 920, y: 945 },
  paths: [
    { id: 'south-bridge', points: [[1010, 1330], [1010, 1050], [955, 865]], width: 150 },
    { id: 'plaza-loop', points: [[955, 865], [730, 760], [835, 610], [1090, 600], [1265, 745], [1160, 880], [955, 865]], width: 125 },
    { id: 'boss-road', points: [[1265, 745], [1480, 590], [1650, 430], [1830, 380]], width: 115 },
  ],
  obstacles: [
    { x: 0, y: 0, w: 535, h: 325, kind: 'house-and-grove' },
    { x: 520, y: 250, w: 475, h: 285, kind: 'village-hall' },
    { x: 0, y: 430, w: 405, h: 500, kind: 'river-and-mill' },
    { x: 1545, y: 455, w: 390, h: 265, kind: 'house' },
    { x: 1485, y: 820, w: 450, h: 260, kind: 'house' },
    { x: 855, y: 650, w: 320, h: 195, kind: 'fountain' },
    { x: 0, y: 990, w: 650, h: 320, kind: 'garden-and-grove' },
    { x: 1320, y: 1130, w: 705, h: 220, kind: 'south-grove' },
  ],
  npcZones: [
    { x: 1100, y: 595 }, { x: 1350, y: 585 }, { x: 1480, y: 750 },
    { x: 1395, y: 875 }, { x: 1225, y: 935 }, { x: 1015, y: 935 },
    { x: 790, y: 890 }, { x: 640, y: 730 }, { x: 505, y: 585 },
    { x: 450, y: 350 }, { x: 1170, y: 395 }, { x: 1515, y: 395 },
  ],
  specialZones: {
    phrase: { x: 1240, y: 765 },
    chest: { x: 1450, y: 685 },
  },
  landmarks: [
    { id: 'fountain-plaza', name: 'Fountain Plaza', x: 930, y: 585 },
    { id: 'welcome-sign', name: 'Village Welcome Sign', x: 260, y: 745 },
    { id: 'quest-hall', name: 'Quest Hall', x: 1460, y: 215 },
  ],
  bossArea: {
    name: 'Grand Word Hall',
    x: 1675, y: 40, w: 320, h: 350,
    boss: { x: 1840, y: 180 },
    gate: { x: 1690, y: 365, w: 280, h: 48 },
    approach: { x: 1650, y: 430 },
  },
  decorations: [
    { kind: 'flowers', x: 535, y: 255 },
    { kind: 'bench', x: 850, y: 715 },
    { kind: 'lamp-row', x: 1135, y: 720 },
    { kind: 'fence', x: 210, y: 930 },
    { kind: 'shrubs', x: 1260, y: 1010 },
  ],
  asset: '/games/rpg/art/maps/village-map.webp',
  preview: '/games/rpg/art/maps/village-preview.webp',
};

const forest = {
  id: 'forest',
  name: 'Forest Quest',
  description: 'Collect three crystals, unlock the woodland bridges, and defeat the Word Guardian.',
  world: FOREST_WORLD,
  spawn: FOREST_SPAWN,
  paths: FOREST_TRAILS.map(path => ({ ...path, width: path.radius * 2, points: path.points.map(p => [p.x, p.y]) })),
  // Forest uses a positive walkability mask, not scenery collision rectangles.
  obstacles: [],
  npcZones: FOREST_STAGES.flatMap(stage => stage.positions),
  specialZones: FOREST_SPECIALS,
  landmarks: [
    { id: 'river-bridge', name: 'Whispering Bridge', ...FOREST_GATES[0] },
    { id: 'crystal-crossing', name: 'Crystal Crossing', ...FOREST_GATES[1] },
    { id: 'glowing-shrine', name: 'Glowing Word Shrine', ...FOREST_BOSS },
  ],
  bossArea: {
    name: 'Glowing Word Shrine',
    x: 1730, y: 25, w: 420, h: 365,
    boss: FOREST_BOSS,
    gate: { x: FOREST_GATES[2].x - 30, y: FOREST_GATES[2].y - 12, w: 60, h: 24 },
    approach: FOREST_GATES[2],
  },
  decorations: [],
  asset: '/games/rpg/art/maps/forest-map.webp',
  preview: '/games/rpg/art/maps/forest-preview.webp',
};

const campus = {
  id: 'campus',
  name: 'School Campus',
  description: 'Explore the library, courtyard, and activity grounds.',
  world: { width: 2100, height: 1400 },
  spawn: { x: 1050, y: 1240 },
  paths: [
    { id: 'main-walk', points: [[1050, 1390], [1050, 1090], [1040, 850], [1035, 625], [1030, 430]], width: 155 },
    { id: 'courtyard-loop', points: [[1035, 625], [760, 600], [690, 760], [865, 900], [1130, 900], [1340, 740], [1320, 580], [1035, 625]], width: 120 },
    { id: 'knowledge-walk', points: [[1320, 580], [1500, 470], [1700, 390], [1875, 350]], width: 110 },
  ],
  obstacles: [
    { x: 0, y: 0, w: 595, h: 320, kind: 'science-wing' },
    { x: 650, y: 110, w: 600, h: 310, kind: 'main-school' },
    { x: 1330, y: 0, w: 400, h: 350, kind: 'hall-west-wing' },
    { x: 2045, y: 0, w: 55, h: 350, kind: 'hall-east-wall' },
    { x: 0, y: 315, w: 575, h: 350, kind: 'library' },
    { x: 1440, y: 470, w: 660, h: 340, kind: 'campus-cafe' },
    { x: 0, y: 720, w: 650, h: 430, kind: 'pond-and-gazebo' },
    { x: 850, y: 510, w: 400, h: 270, kind: 'courtyard-fountain' },
    { x: 1260, y: 815, w: 675, h: 325, kind: 'study-garden' },
  ],
  npcZones: [
    { x: 770, y: 585 }, { x: 1050, y: 470 }, { x: 1330, y: 585 },
    { x: 710, y: 760 }, { x: 1050, y: 815 }, { x: 1400, y: 770 },
    { x: 840, y: 935 }, { x: 1050, y: 1015 }, { x: 1240, y: 930 },
    { x: 875, y: 455 }, { x: 1130, y: 455 }, { x: 1455, y: 445 },
  ],
  specialZones: {
    phrase: { x: 920, y: 840 },
    chest: { x: 1305, y: 700 },
  },
  landmarks: [
    { id: 'main-entrance', name: 'Main School Entrance', x: 460, y: 320 },
    { id: 'learning-courtyard', name: 'Learning Courtyard', x: 1025, y: 760 },
    { id: 'grand-library', name: 'Grand Library', x: 1395, y: 195 },
  ],
  bossArea: {
    name: 'Hall of Knowledge',
    x: 1670, y: 0, w: 410, h: 390,
    boss: { x: 1890, y: 150 },
    gate: { x: 1700, y: 350, w: 350, h: 48 },
    approach: { x: 1880, y: 430 },
  },
  decorations: [
    { kind: 'notice-board', x: 610, y: 390 },
    { kind: 'bench', x: 1350, y: 520 },
    { kind: 'flowers', x: 410, y: 810 },
    { kind: 'lamp-row', x: 1510, y: 410 },
    { kind: 'bike-rack', x: 695, y: 1080 },
  ],
  asset: '/games/rpg/art/maps/campus-map.webp',
  preview: '/games/rpg/art/maps/campus-preview.webp',
};

export const RPG_MAP_THEMES = [village, forest, campus];

export const getRpgMapTheme = (id) =>
  RPG_MAP_THEMES.find((theme) => theme.id === id) || RPG_MAP_THEMES[0];

export const readRpgMapTheme = (storage) => {
  try {
    return getRpgMapTheme(storage?.getItem(RPG_MAP_THEME_KEY));
  } catch {
    return RPG_MAP_THEMES[0];
  }
};

export const persistRpgMapTheme = (id, storage) => {
  const theme = getRpgMapTheme(id);
  try {
    storage?.setItem(RPG_MAP_THEME_KEY, theme.id);
  } catch {
    // The selected map still works when storage is unavailable.
  }
  return theme;
};

