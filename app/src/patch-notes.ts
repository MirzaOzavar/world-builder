// What is new in each version, the newest first. The window that opens after an update
// shows it, and so does Help.
//
// Every version needs a note here, or `npm run build` stops. For whom it is: somebody
// who uses Eä and does not know how it is made. So each line is short, names the button
// where the new thing is found, and leaves out what nobody can see. A version that only
// repairs something has no more than `fixed`.

export type Note = {
  version: string;
  /** Year, month and day. */
  date: string;
  title: string;
  added?: string[];
  changed?: string[];
  fixed?: string[];
  removed?: string[];
};

export const NOTES: Note[] = [
  {
    version: "0.105.0",
    date: "2027-01-02",
    title: "A creature from a link",
    added: [
      "Add from a link, in the Add panel of a combat: paste the link of a page that describes a creature, and Eä fills in its name, AC, HP, initiative, CR and the whole stat block.",
      "You look it over and save it. It is then one of your own creatures, in every campaign of the world, also without internet.",
      "D&D Beyond and Roll20 do not allow this. Copy the text there and paste it into the same window.",
    ],
  },
  {
    version: "0.104.0",
    date: "2027-01-02",
    title: "Species and languages found in your texts",
    added: [
      "Found in your texts, on the Species and Languages pages: what your notes already say of characters, such as “Human, 46, farmer” or “speaks Draconic”, in English and Turkish.",
      "Nothing is written until you press the button. Leave out is for what was read wrongly.",
      "Contradictions tells how many are waiting, and opens the page.",
    ],
  },
  {
    version: "0.103.0",
    date: "2027-01-02",
    title: "Let many days pass at once",
    added: [
      "Advance … days: click the date at the top right of the map and type how many days pass.",
      "Before you press it, you see the date you will reach and the planned events that will happen until then. Ctrl+Z takes it all back.",
    ],
  },
  {
    version: "0.102.0",
    date: "2027-01-02",
    title: "Known Languages, and ready lists of D&D",
    added: [
      "Characters have Known Languages: choose them from the list of your world, or type a new one with Custom language…",
      "Open the list… in that field: all languages of your world and who knows them.",
      "Species and Languages each have a button that puts the 50 usual ones of D&D on your list at once. Custom species… adds your own.",
    ],
  },
  {
    version: "0.101.0",
    date: "2027-01-02",
    title: "Species from a list",
    added: [
      "Characters choose their Species from a list of your world. New species… in that field adds one.",
      "Open the list… in the same field: add many at once, rename one on all its characters, or take it off.",
      "Typed by hand: what stood in Species before, with a proposal for other spellings. Nothing changes until you choose Apply.",
      "Filter has All species: in All records, on the map and in the network.",
    ],
  },
  {
    version: "0.100.0",
    date: "2027-01-02",
    title: "Random Generator: no page twice, and like your world",
    added: [
      "Random Generator has four new kinds: Creature, People, Event in history and Scene. Characters, settlements, places, organizations and the others have more types to choose from.",
      "Country of your world: names, peoples and places like in that country.",
      "Tone: dark, light-hearted, mysterious or heroic pages.",
      "Fit my world: new names sound like yours, and the texts mention your own places, organizations, gods and people, with links.",
    ],
    changed: [
      "Eä remembers what it has used. Personalities, secrets and rumors come back only after all others had their turn.",
      "Several times as many texts, and characters do not all have the same headings.",
    ],
  },
  {
    version: "0.99.0",
    date: "2027-01-02",
    title: "Filters",
    added: [
      "“Filter” in the network: tick which headings you want to see, such as Characters and Organizations. It works in 2D and in 3D, and your choice is remembered.",
      "The same filter for the list of all records, the search results, the timeline, the gaps, what the players know, and the trash.",
      "“Only” beside a heading shows just that one. “Show all” brings everything back.",
    ],
    changed: ["The list above the map that showed pins of one kind is now this filter too, so you can tick several headings, templates and signs."],
  },
  {
    version: "0.98.0",
    date: "2027-01-02",
    title: "Contradictions finds dates in your texts",
    added: [
      "“Contradictions” finds ages, births, deaths and foundings in what you wrote, such as “Age: 25”. You tick the right ones, and they are written into the fields and compared.",
      "It also finds contradictions without any date: two rulers of one place, a friend who is an enemy too, more than two parents, or two places of birth.",
    ],
    changed: [
      "When nothing is wrong, the page tells what it is for.",
      "A date that is only estimated says so below its field, with what it was counted from.",
    ],
  },
  {
    version: "0.97.0",
    date: "2027-01-02",
    title: "Notes after each update",
    added: [
      "After an update this window opens once and tells what is new. If you skipped versions, it has the notes of all of them.",
      "“What's new” in the Help menu shows the notes of every version, at any time.",
      "Options > About can switch the window off.",
    ],
  },
  {
    version: "0.96.1",
    date: "2027-01-02",
    title: "Write in the Random Generator",
    changed: ["Everything on a page of the Random Generator can be typed over before you save it."],
  },
  {
    version: "0.96.0",
    date: "2027-01-01",
    title: "Match the maps of a world and a campaign",
    added: [
      "“Match world and campaign…”, in the list behind the name of a map, makes both maps the same, in either direction.",
      "The old and the new map stand side by side before anything changes, and you choose which parts to take over.",
    ],
  },
  {
    version: "0.94.0",
    date: "2027-01-01",
    title: "A timeline that fills itself",
    added: [
      "Travels of the party and finished combats go on the timeline of the campaign by themselves.",
      "A planned event becomes “Happened” when its day comes.",
      "The timeline lists what happened in a session, and you pick which lines go on it.",
    ],
  },
  {
    version: "0.93.0",
    date: "2027-01-01",
    title: "Tables in texts",
    added: [
      "Tables can be written wherever you write a text: with the small button on an empty line or Ctrl+Shift+T.",
      "Cells from a spreadsheet can be pasted.",
    ],
  },
  {
    version: "0.92.0",
    date: "2027-01-01",
    title: "Large names on maps",
    added: ["Right-click a pin and choose “Write its name on the map” for large, curved names of countries, seas and mountains."],
  },
  {
    version: "0.91.0",
    date: "2027-01-01",
    title: "Random Generator",
    added: [
      "“Random Generator” at the top makes whole pages by chance: characters, towns, organizations, items, quests and more.",
      "Random tables of your own, for names, rumors, loot and events on the road.",
    ],
  },
  {
    version: "0.90.0",
    date: "2027-01-01",
    title: "What depends on this?",
    added: ["Right-click a record and choose “What depends on this?” to see what is touched when a person dies or a place is gone."],
  },
  {
    version: "0.89.0",
    date: "2027-01-01",
    title: "Contradictions",
    added: ["“Contradictions” at the top lists dates and links that cannot all be true, such as an event after somebody's death."],
  },
  {
    version: "0.88.0",
    date: "2027-01-01",
    title: "Undo everywhere",
    added: ["Ctrl+Z takes back the last change, wherever you made it. Ctrl+Shift+Z does it again."],
  },
  {
    version: "0.86.0",
    date: "2027-01-01",
    title: "Print or PDF",
    added: ["Ctrl+P prints a page, a category or the plan of a session, or saves it as a PDF. You see the document first."],
  },
  {
    version: "0.85.0",
    date: "2027-01-01",
    title: "Pages for players",
    added: ["Each player of a campaign can get an encrypted page of their own, which works offline."],
  },
  {
    version: "0.84.0",
    date: "2027-01-01",
    title: "Your own colors",
    added: ["Options > Colors gives the tabs, the buttons at the top and your main categories any color you like."],
  },
  {
    version: "0.83.0",
    date: "2027-01-01",
    title: "Reset camera",
    added: ["“Reset camera”, or the key R, shows a map or the network as it was when you opened it."],
  },
  {
    version: "0.82.0",
    date: "2027-01-01",
    title: "Headings that give nothing away",
    changed: ["Players find records under general headings such as Characters and Places. They no longer see the names of your categories."],
  },
  {
    version: "0.81.1",
    date: "2027-01-01",
    title: "Choosing single players",
    fixed: ["The list of players is always there in a campaign. If it is empty, it says why, and you can add players in it."],
  },
  {
    version: "0.81.0",
    date: "2027-01-01",
    title: "Show something to single players",
    added: [
      "What you show can be open to all players or only to some of them.",
      "The player view can look through the eyes of one player.",
    ],
  },
  {
    version: "0.80.1",
    date: "2027-01-01",
    title: "What the players know",
    changed: ["A secret that the players have learned is seen in the player view by itself, also without a session."],
  },
  {
    version: "0.80.0",
    date: "2027-01-01",
    title: "A new player view",
    changed: ["The player view looks like the screen for writing, with categories, maps and pages, but nothing in it can be changed."],
  },
  {
    version: "0.79.0",
    date: "2027-01-01",
    title: "Show to players",
    added: ["“Show to players…” in the menu of every page. Selected words can also be shown alone."],
  },
  {
    version: "0.78.2",
    date: "2026-12-31",
    title: "Rivers and bridges in 3D",
    fixed: ["Broad rivers go on under bridges, and bridges and sea monsters on a picture are no longer taken for land."],
  },
  {
    version: "0.78.1",
    date: "2026-12-31",
    title: "Bridges and parchment",
    fixed: ["Large bridges are no longer land, and rivers and frames on parchment maps are read right."],
  },
  {
    version: "0.78.0",
    date: "2026-12-31",
    title: "Snowy maps and parchment maps",
    fixed: ["Mountains on snowy maps are no longer lakes, and maps on parchment get their sea."],
  },
  {
    version: "0.77.0",
    date: "2026-12-31",
    title: "Better reading of map pictures",
    fixed: ["Names, houses, castles and trees on a picture are no longer taken for mountains."],
  },
  {
    version: "0.76.0",
    date: "2026-12-31",
    title: "Links in the steps of a session",
    added: ["Type @ and a name in a step of a session to link it to a record."],
  },
  {
    version: "0.75.1",
    date: "2026-12-31",
    title: "Focus",
    fixed: ["The party's pin no longer lies over the page."],
  },
  {
    version: "0.75.0",
    date: "2026-12-31",
    title: "Portraits in a session",
    added: ["A card in the Session tab shows the first picture of its record. A click shows it large."],
  },
  {
    version: "0.74.0",
    date: "2026-12-31",
    title: "Buttons tell their shortcuts",
    added: ["Rest the pointer on a button for a second to see its name and its keys."],
  },
  {
    version: "0.73.0",
    date: "2026-12-31",
    title: "Focus",
    added: ["F9 leaves only the map, or only the text of the open page. F9 or Esc brings everything back."],
  },
  {
    version: "0.72.0",
    date: "2026-12-31",
    title: "Help",
    added: [
      "A Help menu at the top right, with a user guide that you can search and a short tour.",
      "F1 opens the guide at what is on the screen.",
    ],
  },
  {
    version: "0.71.0",
    date: "2026-12-31",
    title: "A simpler page",
    changed: [
      "Template, categories and other names of a record stand in one line under its name.",
      "Sections can be folded, and a small bar above selected text makes it bold, a heading, a list or a link.",
    ],
  },
  {
    version: "0.70.0",
    date: "2026-12-31",
    title: "Right-click and dragging",
    added: [
      "A right-click on records, categories, pins, roads and the map shows what you can do there.",
      "Records can be dragged onto a category or onto the map.",
    ],
  },
  {
    version: "0.69.0",
    date: "2026-12-31",
    title: "Commands in the search",
    added: ["The search (Ctrl+K) also finds what Eä can do. Type > to see all commands."],
  },
  {
    version: "0.68.0",
    date: "2026-12-31",
    title: "Pins and their records",
    added: ["A page shows its pins, a pin says which record it belongs to, and you can link it to another one."],
  },
  {
    version: "0.67.0",
    date: "2026-12-31",
    title: "Link names, find and replace",
    added: [
      "“Link names” finds the names of records in the texts of a page and makes links of them.",
      "Ctrl+L links selected words.",
      "“Find and replace” corrects a word in the whole world.",
    ],
  },
  {
    version: "0.65.0",
    date: "2026-12-31",
    title: "Several records, copies, two pages",
    added: [
      "Choose several records in the list to move or delete them together.",
      "“Make a copy…” in the menu of a page.",
      "A second page can be read beside the open one.",
    ],
  },
  {
    version: "0.64.0",
    date: "2026-12-31",
    title: "One row of buttons on the map",
    changed: ["Everything that changes a map stands behind “Edit map”."],
  },
  {
    version: "0.63.0",
    date: "2026-12-31",
    title: "Finer brushes in 3D",
    changed: ["The brushes for heights, forest and looks are as fine as those for land and sea. Single trees can be planted and cleared."],
  },
  {
    version: "0.62.0",
    date: "2026-12-30",
    title: "Pins from the names on a map",
    added: ["“Find places” reads the names written on a map and drafts a pin for each. Nothing is added before you say so."],
  },
  {
    version: "0.61.0",
    date: "2026-12-30",
    title: "Import a world",
    added: ["“Import a world” reads records out of PDF, Word and text files, and shows them before anything is added."],
  },
  {
    version: "0.60.1",
    date: "2026-12-30",
    title: "Measure",
    fixed: ["Measure follows a road that goes slantwise over water."],
  },
  {
    version: "0.60.0",
    date: "2026-12-30",
    title: "A calendar on the map",
    added: [
      "The date of the story always stands at the top right of the map. A click on it opens the month.",
      "The hour of the day can light maps in 3D.",
    ],
  },
  {
    version: "0.59.0",
    date: "2026-12-30",
    title: "The party on the map",
    added: ["A “Party” sign keeps where the party is, on each map of a campaign."],
  },
  {
    version: "0.58.0",
    date: "2026-12-30",
    title: "A sky in 3D",
    added: ["A sky lies around maps in 3D and changes with the light: sunrise, day, sunset and night."],
  },
  {
    version: "0.57.0",
    date: "2026-12-30",
    title: "Trees",
    added: ["Options > Graphics sets how finely trees are drawn."],
    fixed: ["Roads and rivers take away only the trees that stand on them."],
  },
  {
    version: "0.56.0",
    date: "2026-12-30",
    title: "Session",
    added: ["A third tab, “Session”, to plan a session in steps and to play it with cards, secrets and combats at hand."],
  },
  {
    version: "0.55.0",
    date: "2026-12-30",
    title: "Roads shaped by hand",
    added: ["A new road can be straight or follow the land, and its joints can be dragged."],
  },
  {
    version: "0.54.0",
    date: "2026-12-30",
    title: "Several looks on one map",
    added: ["“Environment” can paint parts of a map in different looks. A single road or building can have its own."],
  },
  {
    version: "0.53.0",
    date: "2026-12-29",
    title: "Environment",
    added: ["“Environment” changes the look of a map in 3D: meadow, cartoon, autumn, winter, desert, dark land or old map."],
  },
  {
    version: "0.52.0",
    date: "2026-12-29",
    title: "Cartoon water",
    added: ["Water in 3D can also look like in a cartoon."],
  },
  {
    version: "0.51.0",
    date: "2026-12-29",
    title: "Options",
    added: ["One window for everything that can be set: graphics, maps, appearance, writing and backups."],
  },
  {
    version: "0.50.3",
    date: "2026-12-29",
    title: "A new logo",
    changed: ["Eä has a new icon."],
  },
  {
    version: "0.50.2",
    date: "2026-12-29",
    title: "Thinner roads",
    changed: ["Roads are thinner in 2D and in 3D."],
    fixed: ["The Road Automizer no longer leaves gaps in its network."],
  },
  {
    version: "0.50.1",
    date: "2026-12-28",
    title: "Road Automizer",
    fixed: ["No more long ways around between distant places."],
  },
  {
    version: "0.50.0",
    date: "2026-12-28",
    title: "Forest Automizer",
    added: ["“Forest Automizer” plants forests over as much of the land as you choose."],
  },
  {
    version: "0.49.0",
    date: "2026-12-28",
    title: "Zoom bar",
    added: ["A bar from 25% to 500% in the corner of every map.", "One size for all pins of a map, in “Pin icons”."],
  },
  {
    version: "0.48.0",
    date: "2026-12-28",
    title: "Road Automizer",
    added: ["“Road Automizer” joins many places with a network of roads in one go. You see a draft first."],
  },
  {
    version: "0.47.0",
    date: "2026-12-28",
    title: "Thin rivers and small lakes",
    changed: ["The clean map finds thin rivers and small lakes, and a river you draw settles on the one in the picture."],
  },
  {
    version: "0.46.0",
    date: "2026-12-28",
    title: "Water tools",
    added: ["Land, sea, lakes and rivers can be drawn on a clean map, in 2D and in 3D."],
  },
  {
    version: "0.45.0",
    date: "2026-12-28",
    title: "Categories as boxes",
    added: ["Categories can be shown as boxes with pictures."],
  },
  {
    version: "0.44.0",
    date: "2026-12-28",
    title: "Back, forward and other quick helps",
    added: ["Back and forward through what was open, previews of links, stars for records, and a list of all shortcuts."],
  },
  {
    version: "0.43.0",
    date: "2026-12-27",
    title: "Sizes of pins",
    added: ["Each pin can have a size of its own."],
    changed: ["Buildings at pins are smaller in 3D."],
  },
  {
    version: "0.42.0",
    date: "2026-12-27",
    title: "Maps from a file",
    added: ["“Add a map” can also add maps with their pins from a file."],
  },
  {
    version: "0.41.0",
    date: "2026-12-27",
    title: "The network in 3D",
    added: ["The network can be seen as a web of nerve cells that you fly through."],
  },
  {
    version: "0.40.0",
    date: "2026-12-27",
    title: "A campaign from a file",
    added: ["A campaign that was prepared elsewhere can be added to a world."],
  },
  {
    version: "0.39.0",
    date: "2026-12-27",
    title: "A world from a file",
    added: ["The list of worlds has “Add a world from a file”."],
  },
  {
    version: "0.38.0",
    date: "2026-12-27",
    title: "A trash can on everything",
    added: ["Everything that can be added has a small trash can, and a line offers to undo it."],
  },
  {
    version: "0.37.0",
    date: "2026-12-27",
    title: "Quick with very large worlds",
    fixed: ["Worlds with thousands of records open much faster."],
  },
  {
    version: "0.36.0",
    date: "2026-12-26",
    title: "Measure",
    added: ["“Measure” tells how far two places are from each other and how long the journey takes."],
  },
  {
    version: "0.34.0",
    date: "2026-12-26",
    title: "A better search",
    changed: ["The search finds parts of names and misspelled words, shows each page once and marks the words in its text."],
  },
  {
    version: "0.33.0",
    date: "2026-12-26",
    title: "Safety of your data",
    added: ["If the saved data is ever damaged, Eä opens the newest sound backup by itself and tells you."],
  },
  {
    version: "0.31.0",
    date: "2026-12-26",
    title: "Deleting a campaign",
    added: ["A whole campaign can be deleted and brought back."],
  },
  {
    version: "0.29.0",
    date: "2026-12-26",
    title: "Creatures for combats",
    added: ["Combats know 331 ready creatures, and you can write your own."],
  },
  {
    version: "0.27.0",
    date: "2026-12-26",
    title: "Family trees and organizations",
    added: ["The network can show a family tree and a chart of organizations, drawn from your links."],
  },
  {
    version: "0.26.0",
    date: "2026-12-26",
    title: "Finer maps in 3D",
    changed: ["Buildings, trees and ground have real surfaces, more detail and better light."],
  },
  {
    version: "0.25.0",
    date: "2026-12-26",
    title: "Network",
    added: ["“Network” at the top shows everything that is linked."],
  },
  {
    version: "0.24.0",
    date: "2026-12-26",
    title: "Tools at the top",
    changed: ["The tools are colored buttons in the bar at the top."],
  },
  {
    version: "0.23.0",
    date: "2026-12-26",
    title: "Combats",
    added: ["Prepare fights in a campaign, and follow initiative, hit points and conditions while you play."],
  },
  {
    version: "0.22.0",
    date: "2026-12-26",
    title: "What the players know",
    added: ["Mark a text of a campaign as a secret, and see what the players learned in which session."],
  },
  {
    version: "0.21.0",
    date: "2026-12-26",
    title: "Journey",
    added: ["“Journey” shows on the map where the party went, session by session."],
  },
  {
    version: "0.20.0",
    date: "2026-12-26",
    title: "Campaigns",
    added: ["The tabs “World” and “Campaigns”, each with its own categories."],
  },
  {
    version: "0.19.0",
    date: "2026-12-25",
    title: "A new name",
    changed: ["World Builder is now called Eä the World Builder."],
  },
  {
    version: "0.18.0",
    date: "2026-12-25",
    title: "Main roads",
    added: ["“New road” joins two pins with a road that goes around mountains and lakes."],
  },
  {
    version: "0.17.0",
    date: "2026-12-25",
    title: "Pin icons",
    added: ["“Pin icons” lists all signs beside the map, with 35 new ones."],
  },
  {
    version: "0.16.0",
    date: "2026-12-25",
    title: "Political maps",
    added: ["Realms and regions can be painted in colors over the clean map, in 2D and in 3D."],
  },
  {
    version: "0.15.0",
    date: "2026-12-25",
    title: "Choose what stands at a pin",
    added: ["The sign of a pin and its building in 3D are chosen from pictures, with twelve new ones."],
  },
  {
    version: "0.14.1",
    date: "2026-12-25",
    title: "Rivers on the clean map",
    fixed: ["Rivers go on under towns and bridges."],
  },
  {
    version: "0.14.0",
    date: "2026-12-25",
    title: "Clean map",
    added: ["Eä can draw a clean map of only land, sea, lakes and rivers from your picture."],
  },
  {
    version: "0.13.0",
    date: "2026-12-25",
    title: "Life on maps in 3D",
    added: ["Towns and castles rise at their pins, water moves, and forests grow."],
  },
  {
    version: "0.12.0",
    date: "2026-12-24",
    title: "Maps in 3D",
    added: ["Every map can be shown in 3D, with mountains that you can shape."],
  },
  {
    version: "0.11.0",
    date: "2026-12-24",
    title: "A new look",
    changed: ["The map fills the window, and pages open as a panel over it."],
  },
  {
    version: "0.10.0",
    date: "2026-12-24",
    title: "Tabs on the page of a place",
    added: ["The page of a place has tabs for its people, events and secrets.", "Similar records can be joined."],
  },
  {
    version: "0.9.0",
    date: "2026-12-24",
    title: "Pictures and other names",
    added: ["Pages can have pictures and other names, and pins can have a sign, a color and a note."],
  },
  {
    version: "0.8.0",
    date: "2026-12-24",
    title: "Campaigns, templates and the timeline",
    added: ["Campaigns with their sessions, a timeline, templates of your own, and saving everything as files."],
  },
  {
    version: "0.7.0",
    date: "2026-12-24",
    title: "Earlier texts and backups",
    added: ["Earlier texts of the last 30 days, backups, quick notes, and a view for players."],
  },
  {
    version: "0.6.1",
    date: "2026-12-24",
    title: "Quicker with large worlds",
    fixed: ["Large worlds open and save faster."],
  },
  {
    version: "0.6.0",
    date: "2026-12-24",
    title: "Updates",
    added: ["Eä looks for a new version when it opens, and installs it by itself."],
  },
];
