// Species and languages of fantasy games that a world can take over with one button. Only names, and
// nothing that a rule book says about them. A world keeps what it took: a name that is
// left out here later stays on its list and on its characters.
import type { WordList } from "./backend";

export const READY: Record<WordList, string[]> = {
  species: [
    "Aarakocra", "Aasimar", "Astral Elf", "Bugbear", "Centaur", "Changeling", "Deep Gnome", "Dhampir", "Dragonborn", "Duergar",
    "Dwarf", "Eladrin", "Elf", "Fairy", "Firbolg", "Genasi", "Githyanki", "Githzerai", "Gnome", "Goblin",
    "Goliath", "Grung", "Half-Elf", "Half-Orc", "Halfling", "Harengon", "Hexblood", "Hobgoblin", "Human", "Kalashtar",
    "Kender", "Kenku", "Kobold", "Leonin", "Lizardfolk", "Loxodon", "Minotaur", "Orc", "Owlin", "Plasmoid",
    "Reborn", "Satyr", "Sea Elf", "Shadar-kai", "Shifter", "Tabaxi", "Tortle", "Triton", "Warforged", "Yuan-ti",
  ],
  languages: [
    "Aarakocra", "Abyssal", "Alzhedo", "Blink Dog", "Bullywug", "Celestial", "Chondathan", "Common", "Common Sign Language", "Damaran",
    "Deep Speech", "Draconic", "Druidic", "Dwarvish", "Elvish", "Giant", "Giant Eagle", "Giant Elk", "Giant Owl", "Gith",
    "Gnoll", "Gnomish", "Goblin", "Grell", "Grung", "Halfling", "Illuskan", "Infernal", "Kenderspeak", "Leonin",
    "Loxodon", "Merfolk", "Minotaur", "Modron", "Mulhorandi", "Netherese", "Ogre", "Orc", "Primordial", "Quori",
    "Rashemi", "Sahuagin", "Slaad", "Sphinx", "Sylvan", "Thieves' Cant", "Thri-kreen", "Troglodyte", "Undercommon", "Yeti",
  ],
};
