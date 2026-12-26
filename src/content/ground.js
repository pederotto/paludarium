// Ground palettes: which texture each terrain slot wears in a tank of a given climate (the bottom of the tank, the stone of its
// background). The terrain material (render/shaders.js substrateMaterial) blends six slots by per-vertex weights; a palette swaps the
// pictures behind five of them (slot 4, the moss, is the same everywhere). The pictures live in public/assets/ground/ and are made by
// tools/ground/build.mjs: sands grain by grain, the rest from the real photographs (Poly Haven, SeedThree), with the height in the alpha channel.
// All 512 px and tileable, so a swap never changes a texture's size. A tank has one palette (`World.groundSet`, saved with it).
export const SLOTS = ['soil', 'sand', 'gravel', 'rock', 'moss', 'stone'];

export const GROUND_SETS = {
  // Forest soil, brown river sand, grey gravel, mossy rock, lichen stone.
  forest: { soil: 'g_soil_forest.webp', sand: 'g_sand_river.webp', gravel: 'g_gravel_grey.webp', rock: 'g_rock_mossy.webp', moss: 'g_moss_cushion.webp', stone: 'g_stone_lichen.webp' },
  // Cool temperate woods and ponds (beech, oak, paddy margins): the forest floor, brown river sand under the water.
  temperate: {},
  // Wet tropical forest floor: red-brown clay under the litter.
  tropical: { soil: 'g_soil_red.webp', sand: 'g_sand_quartz.webp' },
  // Sandy river and lake beds: dark mud, pale quartz sand, river gravel.
  river: { soil: 'g_soil_mud.webp', sand: 'g_sand_quartz.webp', gravel: 'g_gravel_river.webp', stone: 'g_stone_dark.webp' },
  // Tannin-dark water: black mud and the same white sand; the stain is in the water.
  blackwater: { soil: 'g_soil_mud.webp', sand: 'g_sand_quartz.webp', gravel: 'g_gravel_river.webp', stone: 'g_stone_dark.webp' },
  // Karst, caves, dry-stone slopes: thin pale scree over lime-poor earth.
  limestone: { soil: 'g_soil_dry.webp', sand: 'g_sand_quartz.webp', gravel: 'g_scree_lime.webp', rock: 'g_rock_lime.webp', stone: 'g_stone_dark.webp' },
  // Hot dry country (waits for the arid climate profile): dust, sand, sandstone scree, red rock.
  arid: { soil: 'g_soil_dry.webp', sand: 'g_sand_desert.webp', gravel: 'g_scree_sandstone.webp', rock: 'g_rock_sandstone.webp', stone: 'g_stone_red.webp' },
};

// Which palette a habitat gets (keys of content/biotopes.js). A biotope not listed wears the forest one.
export const BIOTOPE_GROUND = {
  newguinea: 'tropical', madagascar: 'tropical', suriname: 'tropical', costarica: 'tropical', bocas: 'tropical', cacao: 'tropical', bolivar: 'tropical', kerala: 'tropical', mataatlantica: 'tropical', choco: 'tropical',
  matano: 'river', xochimilco: 'river', sumatra: 'river', thai: 'river', shan: 'river', putumayo: 'river', araguaia: 'river', trinidad: 'river', tapajos: 'river', orinoco: 'river',
  blackwater: 'blackwater', java: 'blackwater',
  china: 'temperate', korea: 'temperate', cordoba: 'temperate', teutoburg: 'temperate', galicia: 'temperate', taiwan: 'temperate', satoyama: 'temperate',
  everglades: 'limestone', pacific: 'limestone', thaicave: 'limestone', liwu: 'limestone', mittelgebirge: 'limestone',
};
export const groundForBiotope = (biotope) => BIOTOPE_GROUND[biotope] ?? 'forest';

// The file of a slot in a palette: what the palette sets, else the forest one.
export const groundFile = (set, slot) => (GROUND_SETS[set] ?? GROUND_SETS.forest)[slot] ?? GROUND_SETS.forest[slot];
