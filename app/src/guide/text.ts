// The user guide. Names of buttons come from `texts`, so that they are never called
// something else here than in the window. What the signs mean:
//
//   ## Heading        begins a part, which the search finds by itself
//   1. / - / >        a step, a point of a list, a hint
//   ! name | caption  a picture from `pictures/`, always of the invented Lantern Coast
//   **name**          something that is written on the screen
//   `Ctrl+K`          keys; on a Mac they are written as there
//   [words](topic)    leads to another topic; `topic#Heading` to a part of it
//   [show](target)    a button that points at something in the window, see `targets.ts`
//
// Whoever changes a screen changes its topic here too.
import type { Sign } from "../look";
import { isMac } from "../keys";
import { texts } from "../texts";
import type { Target } from "./targets";

export type Topic = {
  id: string;
  title: string;
  sign: Sign;
  /** Other words that somebody may look for. */
  words: string;
  text: string;
};

const b = (name: string) => `**${name}**`;
const show = (target: Target) => `[show](${target})`;
const { namePins, importing, networkView, modes, waterTools, paintWays, brushes, lookPlaces, lettering } = texts;

const START: Topic[] = [
  {
    id: "first-steps",
    title: "First steps",
    sign: "flag",
    words: "begin start new tutorial introduction quick beginner",
    text: `
In Eä everything in your world is a **record**: a person, a town, a god, a battle. Each record has a page. Pages are joined by links and stand on maps as pins, so your world becomes a web you can walk through.

## Your first ten minutes
1. Make a world. When you open Eä for the first time it asks for a name. Later you find ${b(texts.newWorldName)} behind the name of the world, at the top left. ${show("world")}
2. Add a record. Type a name into ${b(texts.newRecord)} at the top left, choose a template such as **Character** or **Settlement** in the list that appears below it, and press \`Enter\`. ${show("new-record")}
3. Write on its page. There is no button to save: Eä saves while you type.
4. Link it. Type \`@\` in the text, then a name. Choose a record from the list, or create a new one right there. More in [Links](links).
5. Add a map. Choose ${b(texts.addMap)} at the top right, then a picture. ${show("add-map")}
6. Put a place on it. Double-click the map and type the name of the record. From then on the pin opens its page. More in [Pins](pins).

## Do you have a world already?
Eä can read it from your notes. See [Bring in your notes](import).

## You cannot break anything
\`Ctrl+Z\` takes back your last change, wherever you made it. Whatever you delete can also be brought back from the trash, earlier texts are kept for 30 days, and a backup is made every day. See [Undo, trash and backups](safety).

> The tour shows you around the window in six steps. Start it with ${b(texts.helping.takeTour)} in the ${b(texts.helping.help)} menu, as often as you like. ${show("help")}

> Press \`F1\` at any time. The guide opens at the topic of what is on your screen.
`,
  },
  {
    id: "window",
    title: "What is where",
    sign: "map",
    words: "color colors paint theme focus full screen distraction free F9 right-click context menu screen interface layout overview toolbar menu buttons panel",
    text: `
! window | The Lantern Coast, an invented world, with the page of a town open

1. **Your world.** The name at the top left opens the list of worlds and campaigns. Beside it are back and forward. ${show("world")}
2. **Search.** Finds pages, words in texts, combats, notes and more. ${show("search")}
3. **Tools.** Quick note, timeline, network, templates, find and replace, gaps, contradictions, random generator, trash. In a campaign also sessions, combats and what the players know. In a small window you see only their signs; rest the pointer on one for a second to read its name and its shortcut. ${show("tools")}
4. **The rest at the top right.** Synchronization, the player view, ${b(texts.options)} and ${b(texts.helping.help)}. ${show("top-right")}
5. **The list.** All records, or your categories. The tabs above it change between the world, its campaigns and the session you play. ${show("list")}
6. **The page.** Opens over the map when you choose a record. The arrows at its corner make it wider, the cross closes it. ${show("page")}
7. **The map.** It fills whatever is left. Its tools stand above it, and the line below it says what you can do. ${show("map")}

## Right-click anything
A right-click on a record, category, link, pin, road or the map opens a menu with what you can do there. It is the quickest way when you do not know where a button is. In a text the usual menu of your computer stays, for copying and spelling.

## Only the map, or only the text
Press \`F9\`, or the small frame beside ${b(texts.playerView)}, and everything else goes. With no page open the map and its pins stay, also in the player view. With a page open its name and its texts stay, for writing in peace. \`F9\` or \`Esc\` brings everything back, and so does ${b(texts.leaveFocus)}, which appears while you move the pointer. ${show("top-right")}

## Make room
- Drag the edge between the list and the map to make the list wider or narrower. A double-click gives the usual width.
- Close the page to see the whole map.
- In ${b(texts.options)}, ${b(texts.optionSections.appearance)}, you can make everything larger or smaller. ${show("options")}

## Your own colors
Open ${b(texts.options)}, ${b(texts.optionSections.colors)}. The tabs above the list, the buttons at the top, your main categories and the tabs on a page can each have a color you like. ${show("options")}

- The records of a category, their pins and their dots in the network get its color too. A pin with a color of its own keeps that.
- Categories are those of the world or campaign that is open. Open a campaign to color its own.
- The arrow beside a color brings the usual one back, and ${b(texts.allUsualColors)} does it for all of them.
- Colors that tell you something stay as they are, such as green for allies and red for enemies in the network.
`,
  },
];

const WRITING: Topic[] = [
  {
    id: "records",
    title: "Records and pages",
    sign: "page",
    words: "create add new character person place item rename delete remove image photo portrait section heading alias tab copy duplicate fold collapse format bold italic list table row column cell price print pdf paper printer document side by side split two pages compare depends die dead death kill destroy",
    text: `
## Make a record
1. Type its name into ${b(texts.newRecord)} at the top left. ${show("new-record")}
2. Below it a list appears. Choose a template there if you like. It gives the page its fields.
3. Press \`Enter\`. The page opens.

A category that is open in the list takes the new record in. The field then says ${b(texts.newRecordIn("…"))}.

! page | The page of a town: its fields above, its text below

## The line under the name
It says in short what a page is: its template, its categories and its other names. Click it to change them, and click it again to put them away. ${show("about-line")}

${b(texts.addName)} is there for titles, nicknames and former names. The search finds them too.

## Write
The first text is there from the start. Everything is saved while you type.

Select some words, and a small bar above them makes them bold or italic, a ${b(texts.heading)}, a ${b(texts.list)}, a ${b(texts.linkButton)} or puts a ${b(texts.tables.button)} below them. A \`-\` and a space at the start of a line begin a list as well.

- ${b(texts.newSection)} adds a text with a heading of its own, such as “History”.
- ${b(texts.edit)} beside a section renames or moves it, or puts it under a tab of its own.
- ${b(texts.addPicture)} adds pictures. The first one stands large above the name.
- The arrow beside the title of a section folds it. With several sections, the three dots at the top right of the page have ${b(texts.foldAll)}.

## Tables
A table fits wherever you write a text, such as a price list: on a page, in a step of a session, in a quick note, in the text of a creature, in the note of a pin or on a card. Names and titles cannot hold one.

1. Click an empty line and choose the small table at its right end, or press \`Ctrl+Shift+T\`. You can also type \`| Item | Price |\` and press \`Enter\`.
2. Write in the cells. \`Tab\` goes to the next one, and in the last cell it adds a row. \`Enter\` begins a new line in the cell. The first row is the heading.
3. The bar below the table adds and deletes rows and columns, and the trash can deletes the whole table. \`Ctrl+Z\` brings it back.

You can also copy cells in Excel or Google Sheets and paste them. In the texts of a page and of a step, \`@\` links a record inside a cell too.

## Show only some words
Select some words and click the eye in the bar to show only these to players. See [What players see](players).

## The marks beside a text
Every text, link and date can carry these small marks:

- The **eye** says whether players may see it. Everything is private until you open it. See [What players see](players).
- The **question mark** marks it as not decided yet. All of those are listed in ${b(texts.gaps)}.
- The **three dots** say whether it is true, a rumor or false in your world, who believes it, and since when.
- The **key**, only in a campaign, makes it a secret or clue that the players do not know yet.

## Rename, delete, keep at hand
- ${b(texts.rename)} is behind the three dots at the top right of the page. Links to the record follow the new name.
- The trash can beside the name deletes the record. ${b(texts.undo)} brings it back, and later the trash does.
- The star keeps the record above the list, where you always see it.

## Make a copy
${b(texts.makeCopyOf)} is behind the three dots at the top right of the page too. It is handy for ten guards who are nearly the same. The copy gets the fields and texts, and you choose which links come along. It is hidden from players at first.

## When somebody dies
Right-click a record, or choose the three dots at the top right of its page, and then ${b(texts.depends.title)} It lists what is touched when this person, place or organization is gone, with the most urgent first: plans of sessions that are not played yet, who is left without a leader, secrets that the players do not know, quests, events to come and family. Pages that only mention it are folded at the end.

Nothing is changed by it. It knows what you linked and where the name is written, so a guild is only “without a leader” if the leader is linked to it. When you set the ${b("Status")} of a character to “Dead”, a line at the bottom offers the same list.

## On paper, or as a PDF
${b(texts.printing.open)} is behind the three dots of a page, and in the menu of the right mouse button for a page, for several chosen ones and for a category. \`Ctrl+P\` opens it for the page or session you see.

1. Choose what goes in. The sheet beside it shows at once what it will look like.
2. ${b(texts.printing.save)} writes the file into Documents and opens it. ${b(texts.printing.print)} asks for the printer.

- A category comes with everything in its subcategories, each record once.
- ${b(texts.printing.forPlayers)} under ${b(texts.printing.who)} holds only what they see in the player view. Look it over before you hand it out.
- Of a session you get the plan, with boxes to tick and room for the fights: see [Prepare and play a session](sessions).

## Read one page while you write another
Choose the button with two pages at the corner of the page, or hold \`Ctrl\` and click a link. The other page opens beside yours, to read. The button with the two arrows lets them change places. ${show("read-beside")}

## The same thing twice?
${b(texts.similar)} lists names that look alike. ${b(texts.join)} makes one record out of two, with the texts, links and pins of both. ${show("similar")}
`,
  },
  {
    id: "links",
    title: "Links",
    sign: "link",
    words: "connect automatic colored relation relationship mention @ at sign hyperlink reference backlink name in text",
    text: `
Links are what turns pages into a world. There are two kinds: a name inside a text, and a relation between two records.

## Turn a name in a text into a link
1. Click into the text where the name should stand.
2. Type \`@\` and the first letters of the name.
3. Choose the record with the arrows and \`Enter\`, or click it. If it does not exist yet, choose ${b(texts.create("…"))}: the record is made and linked at once.

! link | “@har” finds the records with these letters

A name that you only type stays plain text. Links can be made of it later:

- **Words that are there:** select them and press \`Ctrl+L\`, or choose ${b(texts.linkButton)} in the bar that appears above them. Then choose the record. Your words stay as they are.
- **A whole page:** ${b(texts.linkNames)}, beside ${b(texts.newSection)}, finds the names of records in the texts of the page. Tick what you want and make all the links in one go. ${show("link-names")}

- Click a link to open its page. Rest the pointer on it to read how that page begins.
- When you rename a record, links that show its name show the new one.

## Say how two records belong together
1. Open the page of one of them.
2. Choose ${b(texts.addLink)} near the end of the page. ${show("add-link")}
3. Choose the kind, such as **member of**, **parent of**, **allied with** or **located in**.
4. Type the name of the other record and choose ${b(texts.add)}.

The other page shows the link as well, from its side: “leads” there reads “led by”. From these links Eä draws the [network, family trees and organizations](network).

## Who mentions this record?
At the end of each page, ${b(texts.linkedFrom)} lists every page with a text that links to it.

> You need a kind of link that is not there? Make it in ${b(texts.templates)}, under ${b(texts.kindsOfLinks)}. See [Templates](templates).
`,
  },
  {
    id: "categories",
    title: "Categories",
    sign: "folder",
    words: "folder drag drop right-click organize sort group tree boxes list subcategory select several multiple bulk move records",
    text: `
Categories keep your records in order. A new world starts with sixteen of them, from geography to beliefs. Rename, move or delete them as you like. ${show("list")}

- The two small buttons above the list show the categories as a list or as boxes with pictures.
- ${b(texts.allRecordsShort)} shows every record from A to Z.

## Put a record into a category
- Open the category first, then make the record. It goes there by itself.
- Or drag the record from the list onto a category. That moves it there. Hold \`${isMac ? "Alt" : "Ctrl"}\` to leave it where it was too.
- Or open the page, click the line under its name and choose ${b(texts.addToCategory)}. ${show("about-line")}

A record can be in several categories at once. To take it out of one, choose the small cross beside its name there.

## Many records at once
1. Hold \`Ctrl\` and click the records in the list, or choose the button with the ticks above the list and then click them. A click with \`Shift\` takes all up to that one. ${show("select-records")}
2. Below the list, choose ${b(texts.addTo)}, ${b(texts.moveTo)} or the trash can. Every one of these can be undone.
3. The cross beside it, or \`Esc\`, ends the choosing.

${b(texts.addTo)} leaves the records in the categories they are in. ${b(texts.moveTo)} takes them out of the category where you chose them.

## Change the categories
1. In the list, right-click a category or choose the three dots on its row.
2. Rename it, move it up or down, add a ${b(texts.newSubcategory)}, or delete it.

Deleting a category never deletes its records. They stay in ${b(texts.allRecordsShort)} and, if they are nowhere else, in ${b(texts.withoutCategory)}.
`,
  },
  {
    id: "templates",
    title: "Templates",
    sign: "template",
    words: "field form character sheet settlement deity custom property attribute kind of link type species race people list language speak",
    text: `
A template gives a page its fields, such as species and home for a character, or population and ruler for a town. Five are ready: Character, Settlement, Organization, Deity and Encounter. ${show("templates")}

## Use one
Choose it below ${b(texts.newRecord)} while you type the name. For a page that is there already, click the line under its name. If you change the template of a page, nothing you wrote is lost: what no longer has a field stays on the page.

## Change one, or make your own
1. Open ${b(texts.templates)} at the top. It is there in a world, not in a campaign.
2. Choose ${b(texts.newTemplate)}, or a template that is there.
3. Add a ${b(texts.newField)} and say what it holds: text, a number, yes or no, a date, one of several choices, or linked records.

Every page with this template changes with it.

## The lists of species and languages
A character has one ${b("Species")} and any number of ${b("Known Languages")}. Both are chosen from lists, so that a name is written the same everywhere. The lists belong to your world and are empty at first.

1. In the field of a character choose from the list, or ${b(texts.wordLists.species.newOne)} or ${b(texts.wordLists.languages.newOne)} to type one that only your world has. It is put on the list too.
2. ${b(texts.wordLists.openList)} in the same field opens the whole list. You also find it in ${b(texts.templates)}, beside the field of Character.
3. There ${b(texts.wordLists.several)} takes many names at once, one on each line. One button adds the usual ones of D&D. While a list is empty, the field itself offers that too.
4. ${b(texts.wordLists.byHand)} shows what stands on pages but not on the list. Say for each what it means, and choose ${b("Apply")}. Nothing changes before that, and ${b(texts.contradicting.told.takeBack)} undoes all of it.
5. ${b(texts.wordLists.found.title)} appears there when a note tells it already, such as “Human, 46, farmer”, “She is an old elf” or “Languages: Common, Elvish”. It can stand on the character's own page, or on another one in a sentence that begins with the character's name. Untick what you do not want and press the button. ${b(texts.contradicting.told.wrong)} is for what was read wrongly: it does not come back. Rumors are not read. ${b(texts.contradictions)} tells how many are waiting.

${b(texts.rename)} gives a word another name on the list and on all characters. The eye beside a language shows it to players. To see only the characters of one species, use the [filter](filters).

## Kinds of links
Below the templates are the ${b(texts.kindsOfLinks)}. Each has a name from both sides: “rules” on the page of the queen, “ruled by” on the page of the country. If it means the same from both sides, as in “allied with”, leave the second name empty.
`,
  },
  {
    id: "find",
    title: "Find things and go back",
    sign: "search",
    words: "search command palette replace spelling correct lookup back forward history recent star favorite bookmark shortcut",
    text: `
## Search
1. Press \`Ctrl+K\`, or click the search box. Before you type, it shows what you opened last. ${show("search")}
2. Type a name or any word. Small typing mistakes and missing accents do not matter.
3. \`Enter\` opens the first result. The arrows choose another one.

The search reads names, other names, all texts, combats, creatures, quick notes and categories. In a world it also finds what its campaigns say.

## Commands
The search also finds what Eä can do. Type “road” and it offers to make one, type “night” and it changes the light of the map. ${b(texts.commands.title)} stand in a dashed box of their own, above ${b(texts.commands.inWorld)}.

- A command runs only when you click it, or choose it with the arrows and press \`Enter\`. \`Enter\` alone opens a record.
- A grey one says why you cannot use it now.
- Type \`>\` to list all of them. The settings in ${b(texts.options)} are found too.

## Correct a word everywhere
1. Press \`Ctrl+Shift+H\`, or choose ${b(texts.replace)} at the top. ${show("replace")}
2. Write what to find and what to put in its place.
3. Look through the places. Untick those that should stay, then replace the rest.

It goes through names, texts, notes, pins and combats of the world and all of its campaigns. After you rename a record, Eä offers to do the same with places where the old name still stands.

## Back and forward
The two arrows beside the name of the world go back to what was open before, as in a browser. \`Alt+←\` and the side buttons of a mouse do the same. ${show("steps")}

## Keep things at hand
Choose the star beside the name on a page. The record then stands above the list on the left. A world and each campaign have stars of their own.

> Rest the pointer on a button for a second to read what it is and which keys do the same. All keys are listed in ${b(texts.helping.help)}, ${b(texts.shortcuts)}. The key \`?\` opens that list too.
`,
  },
  {
    id: "filters",
    title: "Filters: see only what you want",
    sign: "filter",
    words: "filter hide show only headings checklist categories too many tidy chaos sort by kind",
    text: `
${b(texts.filter.name)} opens the same checklist wherever a list can grow long:

- the [network](network), in 2D and in 3D
- the pins of a [map](pins)
- ${b(texts.allRecordsShort)} on the left, with the small funnel beside it
- the results of the search, the [timeline](timeline) and the trash
- ${b(texts.gaps)}, and in a campaign ${b(texts.playersKnow)}

## How to use it
- The first row, such as ${b(texts.filter.allHeadings)}, ticks or unticks everything below it.
- Rest the pointer on a row and choose ${b(texts.filter.only)} to see nothing else.
- The arrow before a heading opens what is inside it, such as the settlements of an atlas.
- A record that is under several headings is shown if one of them is ticked.
- ${b(texts.wordLists.species.all)} leaves out characters by their species. It does not touch places and other pages, so untick their headings too if you want only people.
- ${b(texts.filter.showAll)} brings everything back.

While something is left out, the button is blue and tells how much you see. Nothing is deleted or changed by a filter, and the other computer and the players do not notice it.

The network remembers your choice on this computer. The other places forget it when you close Eä, and the search with each new search.
`,
  },
  {
    id: "ideas",
    title: "Notes, gaps and contradictions",
    sign: "note",
    words: "quick idea memo todo undecided empty missing inspiration consistency check error mistake continuity born died birth death founded age",
    text: `
## Keep an idea at once
1. Press \`Ctrl+Shift+N\`, or choose ${b(texts.quickNote)}. ${show("notes")}
2. Write it down and choose ${b(texts.keepNote)}, or press \`Ctrl+Enter\`.

The number on the button says how many notes are waiting. When you have time, choose ${b(texts.file)} beside a note: it becomes a section on the page you name.

## See what is missing
${b(texts.gaps)} lists what you marked with the question mark as not decided yet, and then pages with empty fields or with nothing but a name. It is a good place to start when you want to write and do not know what. ${show("gaps")}

## Find what cannot be true
${b(texts.contradictions)} finds mistakes in your story before your players do. It compares the dates and links of all pages and lists what does not fit together: somebody who takes part in a battle after their death, a mother younger than her child, a dead king who still governs, two rulers of one town at the same time. ${show("contradictions")}

1. Open ${b(texts.contradictions)}. Below the list stand **${texts.contradicting.told.title}**: ages, births, deaths and foundings that Eä found in what you wrote, such as “Age: 25” or an event called “Death of Ada”.
2. Look through them. Take away the tick where something is not right, or choose ${b(texts.contradicting.told.wrong)}. An age needs a year to count from, which you can change above the list.
3. Press the button with the number of dates. They are written into the fields **Born**, **Died** and **Founded**, and compared at once. \`Ctrl+Z\` takes all of them back.
4. Where a line says that something cannot be true, click the name to open its page, and correct what is wrong.

- A date counted from an age is “about”, and has some years of room. The page says what it was counted from.
- Link people to events with **took part in**, and events to places with **happened in**. Then the dates of events are compared too.
- Some things are strange and still true, such as a ghost at a wedding. ${b(texts.contradicting.isRight)} takes a line off the list on this computer. The button below the list shows those again.
- A date that is known only in part counts only if it cannot fit at all. A death in 250 and a feast in 250 are no contradiction.
- Rumors, false texts and cancelled events are left out. So is the death of somebody whose page tells that they came back to life.
- A campaign offers only what the campaign itself says. What stands in the world is offered in the world.
`,
  },
  {
    id: "random",
    title: "Random generator",
    sign: "die",
    words: "dice roll chance generate invent npc character city town village tavern dungeon guild god item quest creature monster people culture history scene encounter tone name table loot rumor road event",
    text: `
When you need somebody or something at once, ${b(texts.randomGenerator)} makes it by chance. ${show("random")}

## Make a page
1. Choose ${b(texts.randomGenerator)} at the top, then what you need: a character, a settlement, a place, an organization, a nation, a deity, an item, a quest, a creature, a people, an event in history or a scene for the next evening.
2. If you like, choose below the boxes where it lies or who lives there. With ${b(texts.random.any)} chance decides that too.
3. Choose the kind, such as **City** or **Village**. The page is there, and its parts fit each other.

## No page twice
Eä remembers what it has used in each world, also after you close it. An old personality, secret or rumor comes back only when all others had their turn, and not while it stands in a text of your world. ${b(texts.random.tone)} makes the pages darker, lighter, more mysterious or more heroic.

## Like your world
With ${b(texts.random.fit)} new names sound like those you already have, peoples are as frequent as in your world, and the texts mention your own places, organizations, gods and people. When the page is saved, these become links. ${b(texts.random.country)} keeps all of it to one country, once enough of its people and places are linked to it. Names and mentions grow better with every record you write.

## Until you like it
- The small die beside a part makes only that part anew.
- ${b(texts.random.makeAnother)} makes another page of the same kind.
- Click anything to type your own: the name, a population of 1119, the name of the ruler, or a whole text. \`Enter\` or a click elsewhere keeps it. In the longer texts \`Esc\` takes back what you typed.

## Keep it
1. In the field under the button you can say where it lies or lives, with the name of a record. Then both are linked.
2. Tick ${b(texts.random.savePerson)} beside a ruler, an innkeeper or a leader, and that person gets a page too.
3. Choose ${b(texts.random.save)}. The record goes to the category that is named there, and you can change everything on it. ${b(texts.undo)} takes it back.

Nothing is added to your world before that. The texts are in English and come from lists inside Eä, so it also works without the internet.

> In a campaign the record goes into the campaign, for example to the potential quests.

## Random tables
Below the kinds stand lists from which one entry comes at a time: names of people, places and taverns, rumors, loot, and what happens on the road. They are quick enough for the table.
1. Choose a table, then ${b(texts.random.roll)}. The newest result stands at the top.
2. ${b(texts.random.keep)} makes a record of a result you like. A long one gets a short name, and the whole text stands on its page.

## Your own tables
1. Choose ${b(texts.random.newTable)}, or open one that comes with Eä and choose ${b(texts.random.copy)}.
2. Say what it holds. That decides where its records go.
3. Write one entry on each line, and save the table.

- \`{2d6}\` in an entry rolls dice, and \`{red|green|blue}\` chooses one of these.
- \`{Loot}\` takes an entry from the table of that name, yours or one of Eä.
- Names of people can belong to a people, such as **Elf** or one of your own world. Then you find it under ${b(texts.random.people)} in the generator as well.
- Your rumors, tavern names and names of places also come up on the pages of the generator.

Your tables belong to the world and are there in all its campaigns. Players do not see them. The search finds them by their name and by their entries.
`,
  },
];

const MAPS: Topic[] = [
  {
    id: "maps",
    title: "Maps",
    sign: "map",
    words: "add picture image upload zoom 3d 2d clean original delete move switch",
    text: `
## Add a map
1. Choose ${b(texts.addMap)}. Once the world has a map, it is in the list behind the name of the map. ${show("add-map")}
2. Choose a picture (PNG, JPEG or WebP) and give the map a name.

A world can have many maps: the whole world, a region, a town, the cellar of an inn. The name of the map opens a list with all of them. ${show("maps")}

## Move around
- Scroll to zoom, or use the bar at the bottom right. Its percentage takes you back to the whole map.
- Lost your way? The camera at the end of that bar, or the key \`R\`, shows the map again as it was when you opened it: **${texts.resetCamera}**.
- Drag to move. In 3D, drag turns the map and the right button moves it.

## Two ways to look at it
- ${b(texts.show3d)} makes a landscape of your picture, and ${b(texts.show2d)} brings the flat map back. ${show("map-3d")}
- Under ${b(texts.layers)}, ${b(texts.cleanMap)} draws the map anew with only land, sea, lakes and rivers. ${b(texts.picture2d)} shows your picture again. Nothing happens to the picture itself. ${show("layers")}

! map3d | The same coast in 3D, with its towns, roads and forests

## What you can do on a map
${b(texts.editMap)} opens a strip with the tools that change the map. ${show("edit-map")}

- Put places on it: [Pins](pins)
- Draw [roads](roads) and [measure](measure) journeys
- Correct [land, water and heights](terrain)
- Paint [political maps](political)
- Change its [look in 3D](look) and plant forests

A campaign can have another version of a map than its world. [Match maps](campaigns) makes them the same again, and shows you the result first.

## Hide or delete a map
The list behind the name of the map has ${b(texts.seenByPlayers)} and ${b(texts.deleteThisMap)}. The page of the map goes to the trash with it, and both can be brought back. ${show("maps")}
`,
  },
  {
    id: "pins",
    title: "Pins",
    sign: "settlement",
    words: "marker drag drop place location connect link pin to page record icon size color find places automatic move remove hide label name text letters curved large country sea write",
    text: `
A pin marks a place on a map and opens the page of its record.

## Add a pin
1. Double-click the map where the place is. ${show("map")}
2. Type its name.

Or drag a record from the list on the left onto the map. Its pin stands where you let go, and the two belong together from the start.

## How a pin finds its record
**By its name.** If a record has the same name as the pin, the two belong together. Capitals do not matter.

- The record is there already: type exactly its name for the pin. That is all.
- There is no such record yet: click the pin. Eä asks whether to create it. Or choose ${b(texts.linkRecord)} there, if the record has another name.
- Several records have this name: Eä asks which one you mean.

! pin | After a click on a pin its page opens, and the line below the map says what you can do with it

Once they are connected they stay so. If you rename the record, the pin shows the new name.

**Wrong record?** Click the pin. The line below the map says what it is ${b(texts.pinLinkedTo)}. Choose ${b(texts.changeRecord)} beside it.

And the other way round: when you open a page, the map moves to its pin. ${b(texts.hasPins)} on the page lists all maps with a pin of it; click one to go there.

## Many pins at once
${b(namePins.open)}, under ${b(texts.editMap)}, reads the names that are written on your picture and drafts a pin for each. Blue pins are sure, orange names are doubtful. You check them before anything is added. ${show("name-pins")}

## Change a pin
- Drag it to move it.
- Right-click it and choose ${b(texts.changePin)}, or click it and find the same below the map: name, note, sign, color, size, and from which zoom it is shown.
- ${b(texts.pinIcons)}, under ${b(texts.editMap)}, gives many pins a new sign or size together. ${show("pin-icons")}
- ${b(texts.removePin)} takes it off the map. Its record stays.
- ${b(texts.showPin)} lets players see it. See [What players see](players).

## Large names on the map
Countries, seas and mountains can have their names written over the map in large, curved letters, in 2D and in 3D.

1. Right-click the pin and choose ${b(lettering.write)}.
2. Set ${b(lettering.size)}, ${b(lettering.curve)}, ${b(lettering.turn)} and ${b(lettering.spacing)} in the panel. The map shows each change at once.
3. Drag the name to where it should be, then choose ${b(texts.shapeDone)}.

- ${b(lettering.kinds.land)}, ${b(lettering.kinds.water)} and ${b(lettering.kinds.mountains)} are three kinds of letters. A pin with a color of its own gives it to its name too.
- ${b(lettering.alone)} hides the pin and the building at it. The name then does what the pin did: a click opens the record, a right-click the menu.
- To change a name later, right-click it or its pin and choose ${b(lettering.change)}. ${b(lettering.remove)} is there too.
- When you come so close that a name would fill the window, it fades.

Is the map too full? ${b(texts.filter.name)} above it shows only the pins whose headings, templates or signs you tick. It appears once the map has different kinds. See [Filters](filters).
`,
  },
  {
    id: "terrain",
    title: "Land, water and heights",
    sign: "mountain",
    words: "shape correct brush mountain hill raise lower river lake sea ocean coast terrain clean",
    text: `
Eä guesses from your picture where land, water and mountains are. You correct what it got wrong. Names, houses, trees, bridges and ships in the picture are left out, but some drawings can still be taken for a mountain, above all trees without color on old parchment.

## Land and water
1. Choose ${b(texts.cleanMap)} under ${b(texts.layers)}. ${show("layers")}
2. Choose ${b(texts.editMap)}, then ${b(texts.correct)}, or ${b(texts.shape)} in 3D. ${show("shape")}
3. Choose ${b(waterTools.land[0])}, ${b(waterTools.sea[0])}, ${b(waterTools.lake[0])} or ${b(waterTools.river[0])} and paint with the left button. The right button moves the map.

- ${b(texts.wholeArea)} changes everything around a click that has the same color in your picture. It is the quickest way to fix a whole sea.
- Draw a river in one line from its spring to its mouth.

## Mountains and valleys
1. Show the map in 3D and choose ${b(texts.editMap)}, then ${b(texts.shape)}.
2. Paint with ${b(brushes.raise)}, ${b(brushes.lower)} or ${b(brushes.smooth)}. The ring shows the size of the brush.
3. ${b(texts.strength)} makes all mountains higher or flatter at once.

${b(brushes.plant)} and ${b(brushes.clear)} plant and remove trees with the same brush.

A map that you have changed by hand stays as it is. ${b(texts.estimateAgain)} and ${b(texts.findWaterAgain)} read the picture anew.

> Every stroke is saved by itself, and ${b(texts.undoStroke)} takes it back. ${b(texts.shapeDone)} puts the tools away.
`,
  },
  {
    id: "look",
    title: "Look in 3D and forests",
    sign: "tree",
    words: "environment style theme snow winter desert cartoon night light sky forest automizer trees performance slow",
    text: `
${b(texts.environment)}, under ${b(texts.editMap)}, changes how a map looks in 3D: forest, ground, mountains, water, roads, buildings and light. ${show("environment")}

1. Choose a look for everything, or for one part of the land.
2. ${b(texts.lookFor)} decides whether all maps get it or only this one.
3. ${b(texts.lookWhere)} decides on which part of the map: ${b(lookPlaces.whole)}, ${b(lookPlaces.brush)}, ${b(lookPlaces.area)}, ${b(lookPlaces.color)}, ${b(lookPlaces.road)} or ${b(lookPlaces.pin)}. So one map can have snow in the north and a desert in the south.

! look | Winter painted over the north of the coast

## Forests over the whole land
1. In ${b(texts.environment)}, choose ${b(texts.forester)} under the forest.
2. Say how much of the land it should cover, and on which land.
3. Look at the draft. ${b(texts.anotherForest)} tries other places, ${b(texts.addForests)} keeps it.

## If the map is slow
Open ${b(texts.options)}, ${b(texts.optionSections.graphics)}. Lower ${b(texts.settings.quality.name)} first, then ${b(texts.settings.trees.name)}. ${show("options")}
`,
  },
  {
    id: "roads",
    title: "Roads",
    sign: "bridge",
    words: "path way route street bend joint automizer network bridge",
    text: `
A road joins two pins.

## Make one
1. Choose ${b(texts.editMap)}, then ${b(texts.newRoad)}. ${show("add-road")}
2. Choose ${b(texts.roadOverLand)}, and it goes around mountains and lakes and crosses rivers on bridges. Or choose ${b(texts.straightRoad)}.
3. Click the pin where it begins, then the pin where it ends.

## Change one
Click the road. The line below the map offers to rename it, find the way again, show it to players or remove it.

- Drag a joint to bend the road. Click the road to add a joint, right-click a joint to remove it.

## Many roads at once
${b(texts.automizer)}, beside ${b(texts.newRoad)}, joins all towns, or whatever you choose, in one go. You see a draft first and can click roads to leave them out. ${show("automize")}
`,
  },
  {
    id: "measure",
    title: "Distances and travel times",
    sign: "clock",
    words: "measure scale ruler miles km kilometers how far long journey travel horse ship",
    text: `
1. Choose ${b(texts.measure)} above the map. ${show("measure")}
2. Click where the way begins, a pin or any place, then where it ends.

You see how far it is along roads, over open land, through the air and by sea, and how long it takes on foot, on a horse, with a caravan or by ship. Click a way in the list to see it on the map.

## Tell Eä how large your map is
Distances are only right if Eä knows the size of the map. The first line of the measuring window tells it. Choose ${b(texts.changeSize)} beside it and write how wide the map is from the left edge to the right one.

> Miles or kilometers? Choose in ${b(texts.options)}, ${b(texts.optionSections.maps)}.
`,
  },
  {
    id: "political",
    title: "Political maps",
    sign: "crown",
    words: "border realm kingdom country color paint territory region",
    text: `
A political map lies over the clean map and colors the land of each realm. You can have several, for example before and after a war.

1. Choose ${b(texts.cleanMap)} under ${b(texts.layers)}. ${show("layers")}
2. Choose ${b(texts.editMap)}, then ${b(texts.paintMap)}. The first time Eä asks for a name. ${show("paint-map")}
3. Choose a color.
4. Paint with ${b(paintWays.brush[0])}, fill land up to its borders with ${b(paintWays.area[0])}, or take a realm over from your picture with ${b(paintWays.picture[0])}.

Only land takes color, never the sea. So the quickest way is to draw the border with the brush and then fill the inside.

${b(texts.layers)} changes between your political maps, or shows none.

> The colors are useful elsewhere too: roads, forests and looks can be made for the land of one color.
`,
  },
];

const TIME: Topic[] = [
  {
    id: "timeline",
    title: "Timeline and calendar",
    sign: "hourglass",
    words: "date year month day event history era weekday today chronology age",
    text: `
## Put something on the timeline
- Choose ${b(texts.newEvent)} on the timeline. It becomes a record with a page of its own. ${show("timeline")}
- Or choose ${b(texts.addDate)} at the end of any page.

A year alone is enough. You can also say that a date is only estimated, or describe it in your own words, such as “${texts.whenWordsExample}”.

## What is written by itself
The timeline of a campaign keeps itself up to date. Each such line tells where it comes from, and ${b(texts.undo)} takes it back.

- ${b(texts.sources.party[0])}: the party arrives at a pin with ${b(texts.travel)} in ${b(texts.measure)}.
- ${b(texts.sources.combat[0])}: the last enemy of a combat falls. If enemies fled, choose ${b(texts.combatToTimeline)} below the combat.
- ${b(texts.sources.day[0])}: the date comes to the day of an event that is ${b(texts.progress.planned)}. It is then ${b(texts.progress.happened)}.
- ${b(texts.sources.line[0])}: what you wrote under ${b(texts.whatHappened)} in a session waits until you say yes.

The switches under ${b(texts.byItself)} turn each of them off on this computer. All of it needs to know which day it is.

## Your own calendar
Choose ${b(texts.calendar)} on the timeline of your world. Name the months, say how many days they have, and name the days of the week.

## Which day is it now?
The box at the top right of the map shows the day of your story. ${show("today")}

- Choose ${b(texts.setToday)} the first time. Then the arrows go one day on or back, and a click on the date opens the month.
- To let more time pass, type a number at ${b(texts.advance)} below the month. It shows the date you will reach and the planned events whose day comes until then. The party stays where it is, and ${b(texts.undo)} takes all of it back.
- The four signs below say whether it is morning, day, evening or night. Maps in 3D take their light from it.
- What is on the timeline in the next days stands below the date.

The world and each campaign have a day of their own.
`,
  },
  {
    id: "network",
    title: "Network, family trees, organizations",
    sign: "network",
    words: "graph relationship diagram genealogy ancestor chart hierarchy 3d visual",
    text: `
${b(texts.network)} draws everything that is linked. ${show("network")}

! network | The network beside the map. Green lines are allies, red ones enemies

It has three views, all made from your [links](links):

- ${b(networkView.links.name)}: every link as dots and lines. Click ${b(texts.linkKinds.ally)}, ${b(texts.linkKinds.enemy)} or the others to show or hide them. ${b(texts.show3d)} lets you fly through it.
- ${b(networkView.family.name)}: from “parent of”, “married to” and “sibling of”.
- ${b(networkView.organizations.name)}: from “member of”, “leads”, “part of” and similar links.

If you get lost, ${b(texts.resetCamera)} or the key \`R\` shows everything again, in 2D and in 3D. With the map beside it, \`R\` is for the one under the pointer.

Click a dot or card to open its page. The network then moves to that record.

## Too much at once?
${b(texts.filter.name)} beside the views opens a list of your headings. Untick what you do not want to see, or rest the pointer on a heading and choose ${b(texts.filter.only)}. The arrow before a heading opens what is inside it. A record is shown if one of its headings is ticked, and the open page always is.

The network remembers this on your computer, for each world and campaign, in 2D and in 3D. See [Filters](filters) for the other places.

> Nobody in your family tree? Open a character, choose ${b(texts.addLink)}, and use “parent of” or “married to”. The tree draws itself.
`,
  },
];

const PLAYING: Topic[] = [
  {
    id: "campaigns",
    title: "Campaigns",
    sign: "book",
    words: "game master dm gm story canon world changes mode copy approve match same map equal transfer",
    text: `
A campaign is a story played in your world. It has categories of its own and sees everything in the world.

## Start one
1. Choose the tab ${b(texts.campaignSide)} above the list. ${show("campaigns")}
2. Choose ${b(texts.newCampaign)} and give it a name.
3. Decide what happens when you change something of the world while you are in the campaign:

- ${b(modes.keep_differences)}: the world stays as it is. This is the safe choice.
- ${b(modes.change_world)}: every other campaign in this world sees the change too.
- ${b(modes.separate_copy)}: the campaign gets its own world, as it is now.

This choice cannot be changed later.

## Bring the story back into the world
If your campaign keeps its differences, ${b(texts.forTheWorld)} lists what it added or says differently. Tick what should become part of the world. ${show("for-the-world")}

A text that differs from the world has the mark ≠. Click it to follow the world again.

## Make a map the same in both
What you change on a map in a campaign stays in the campaign: mountains, forests, water, roads, pins. To have the same map in the world, or to go back to the map of the world:

1. Open the map in the campaign or in the world, and choose ${b(texts.matching.open)} in the list behind its name. ${show("maps")}
2. Choose which of the two maps changes. The other one stays as it is.
3. Choose what to take over. Only what differs is listed.
4. Compare ${b(texts.matching.before)} and ${b(texts.matching.after)}, in 2D or in 3D. Move one, and the other follows. Nothing is changed yet.
5. ${b(texts.matching.act)}. Undo takes all of it back in one step.

- Pins whose record is only in the campaign stay there, and roads to them too. Neither direction deletes them.
- The party and its journeys are never touched, and players do not see more than before.
- If other campaigns will see the new map as well, their names stand there before you decide.

## World or campaign?
Write what is true for everybody in the world. Write what belongs to this group of players in the campaign.
`,
  },
  {
    id: "sessions",
    title: "Prepare and play a session",
    sign: "list",
    words: "session plan step scene run game night notes prepare log print pdf paper",
    text: `
The tab ${b(texts.sessionSide)} is made for the evening at the table. It belongs to a campaign. ${show("session")}

! session | The plan on the left, the open step in the middle, what happened on the right

## Before
1. Choose ${b(texts.newSession)} and give it a name.
2. Type a step and press \`Enter\`. Or paste a whole plan: each line becomes a step. A dash in front puts a step under the one before.
   To link to a page, type \`@\` and its name, such as “@Grey Inn”. A click on the colored name opens that page, a click beside it opens the step.
3. Open a step and write what you prepared.
4. Type names of people, places, items or combats into the field below it. One that exists is linked, a new one becomes a card of this session.

When the page of a linked record has a picture, its first one stands at the left of the card. A click on it shows it large.

Drag a step to move it, and to the right to put it under another one.

Would you rather play from paper? The three dots beside the name have ${b(texts.printing.session)}. It makes a PDF with all steps, cards, fights and open secrets, and if you like also the pages of everybody in it.

## At the table
- Tick a step, or choose ${b(texts.played)}, when it is done.
- Write what happens into ${b(texts.whatHappened)}. Each line keeps its time and the step that was open.

## All sessions
${b(texts.sessions)} at the top lists them with their dates. On the page of a session you say when it was played, whom the party met and where it went. ${show("sessions")}
`,
  },
  {
    id: "combats",
    title: "Combats",
    sign: "swords",
    words: "encounter tracker initiative fight battle hp hit points ac armor monster creature condition turn round dnd link website import",
    text: `
${b(texts.combats)} is an encounter tracker. It belongs to a campaign, and you can prepare as many combats as you like. ${show("combats")}

! combat | A combat in its second round

## Prepare
1. Choose ${b(texts.addCombat)} and give it a name.
2. ${b(texts.addAllPlayers)} brings in everybody from the category **Player Characters** of your campaign.
3. Choose ${b(texts.addFighter)} and look for a creature by name, kind or challenge rating, for example “goblin” or “CR 5”. 331 creatures of the D&D 2024 rules are ready.
4. ${b(texts.writeCreature)} makes one of your own. Paste a whole stat block, and Eä takes AC and HP from it.
5. ${b(texts.creatureFromLink)} fills in that form from a page on the internet that describes one creature. Look it over, then save it. Some sites do not allow this; there, copy the text and paste it into the same window.

## Play
1. Write the initiative of everybody. The rows sort themselves.
2. Choose ${b(texts.nextTurn)} to go from one to the next.
3. Type \`-8\` into the hit points for damage, or \`+5\` for healing. Temporary hit points go first.
4. Click the conditions of a row to add or remove one.

${b(texts.startOver)}, behind the three dots, gives everybody their hit points back.
`,
  },
  {
    id: "players",
    title: "What players see and know",
    sign: "eye",
    words: "secret hidden private visible share phone web browser file copy screen reveal clue player view show hide single one some who",
    text: `
**Everything is private until you open it.** Nothing you write is shown to players by accident.

## Show a page to players
1. Choose ${b(texts.showing.open)} behind the three dots at the top right of the page. It is in the menu of a right-click on a record too.
2. At first only the **Description** is chosen. Read what stands there: an imported text can have secrets in it. Names whose own pages are still hidden are listed below it.
3. Add or remove other texts, pictures, names and pins, then choose ${b(texts.showing.show)}.

Without any chosen part the page is hidden again. Do it in a campaign, and only the players of that campaign see it. In the world, all campaigns do.

## Show only what they found out
A large page often says much more than the players know. Select the words they learned and click the eye in the small bar above them. Eä puts a copy under the tab **Players** of the page, in the text “${texts.showing.known}”. Players see that text and nothing else of the page. You can write in it as in any other.

## Show something to some players only
In a campaign, ${b(texts.showing.open)} and the eye above selected words also ask who sees it. So does a secret that was learned.
- **${texts.who.all}** is everybody, also those who join later.
- The players are the pages in the category **Player Characters**. If one is missing, write the name of the page in the field below the list and choose ${b(texts.add)}.
- Remove that tick and choose single players below it. The others do not hear of it: not in the lists, not in the search.
- Beside a text, link, date, picture or map, click the eye with the right mouse button to choose. An eye with a number is open to that many players; a click on it shows who they are.

## Where players find it
Most pages go under their heading by themselves. ${b(texts.showing.open)} asks with ${b(texts.showing.in)} only when the heading could give something away: for gods and encounters, for beliefs, magic and the military, and for pages that are only in categories of your own or in your workshop and archives. Choose ${b(texts.headings.others)} for the innkeeper who is secretly a god. Until you choose, such a page is not under the telling heading.

## Show single things
- Click the crossed-out eye beside a text, link, date or picture. An open eye means that players may see it.
- The eye among the buttons above a map asks whether to show the map alone or with all of its pins. Names that are printed on the picture are seen with it. The clean map, under ${b(texts.layers)}, has none of them.
- Click a pin and choose ${b(texts.showPin)}.

## The player view
${b(texts.playerView)} at the top right shows only what is open. You can turn your screen to the table or show it on a second one. ${b(texts.leavePlayerView)} ends it. ${show("player-view")}

It looks like your own screen, without anything to change. A green sign at the top says which of the two you see. In a campaign you choose there through whose eyes you look: **${texts.who.all}** shows only what everybody sees, a name also what that player alone knows.

- On the left are general headings such as ${b(texts.headings.characters)} and ${b(texts.headings.places)}, as a list or as boxes. Players never see the names of your own categories. A page goes under the heading that fits its ready category, or under ${b(texts.headings.others)}. Only headings with something open are there.
- The maps that are open can be moved, zoomed and seen in 2D and 3D, with the pins that are open.
- A name whose own page is hidden is plain text there, and no link.

## A page for each player
In a campaign, ${b(texts.playerPages.button)} at the top of the player view makes a page of their own for each player. It is made for a phone: the maps in 2D and 3D, a search and the lists, with only what that player sees. Nothing can be changed there.

- ${b(texts.playerPages.open)} shows it on this computer, so that you can look at it alone. Make the window narrow to see it as on a phone.
- ${b(texts.playerPages.save)} writes an encrypted file into Documents and shows its code. Nobody can read the file without the code. ${b(texts.playerPages.openSaved)} opens such a file again.
- The page shows things as they were when it was made. Open it again after changes.
- If a text that is open names a hidden page, the window tells you. The player can read that name, as in the player view, but not open the page.

For now this works on this computer only, and nothing goes online. Sending a page to a phone comes later.

Look at it before a session: what you do not see there, your players do not see either.

## Secrets and clues
1. In a campaign, click the key beside a text to mark it as a secret or clue. The player view hides it.
2. ${b(texts.playersKnow)} lists all of them, first those that are still secret. ${show("knowledge")}
3. When the players find one out, choose ${b(texts.learnedWhen)} and the session, or ${b(texts.known)}. From then on the player view shows it, to all players or to those you ticked.

${b(texts.notLearned)} hides it again. A secret that you open with the eye counts as known too.

Below the secrets stands everything else that is open to the players, with the names of its texts. ${b(texts.change)} beside a page opens the choice of what they see of it.
`,
  },
  {
    id: "party",
    title: "The party on the map",
    sign: "people",
    words: "journey travel move token heroes stops route where",
    text: `
Both of these are there in a campaign.

## Where the party is now
1. Choose ${b(texts.party)} above the map. ${show("party")}
2. Click the place on the map.

Drag the sign to move it. Each map remembers its own place. ${b(texts.hideParty)} takes it out of sight, and the eye decides whether players see it.

## Travel some days
1. Click the sign of the party and choose ${b(texts.measureFromHere)}.
2. Click where the party wants to go.
3. Say how it travels and for how many days, and choose ${b(texts.travel)}. The date goes on by as many days.

## Where it has been
${b(texts.journey)} draws the way of the party, session by session. ${show("journey")}

1. Choose ${b(texts.journey)}, then ${b(texts.addStops)}.
2. Click the pins in the order the party came there, then ${b(texts.done)}.
3. ${b(texts.play)} lets the party walk the whole story.
`,
  },
];

const KEEPING: Topic[] = [
  {
    id: "import",
    title: "Bring in your notes",
    sign: "book",
    words: "import pdf word docx markdown text file convert existing world ai chatgpt map names",
    text: `
Is your world in a PDF, a Word file or in text notes? Eä can read it.

1. Choose the name of the world at the top left, then ${b(importing.open)}. ${show("world")}
2. Choose your files, several at once if you like. Pictures of your maps can go with them. The files are read on this computer and sent nowhere.
3. Check what was found: records, their kinds, and links. Take away the ticks you do not want.
4. Choose whether it becomes a new world or goes into the one that is open, and add it.

${b(texts.undo)} takes the whole import back.

## If your notes are untidy
Eä sorts by headings. Notes without any come out as a few large records. ${b(importing.ai)} gives you a text to paste into an AI of your own, together with your notes. Paste its answer back, and Eä uses it to sort better. Your notes go to that AI only if you paste them there.

## Names on your map
After a map was added, ${b(namePins.open)} puts pins at the names that are written on it. See [Pins](pins#Many pins at once).
`,
  },
  {
    id: "sync",
    title: "Two computers",
    sign: "cloud",
    words: "synchronize google drive cloud mac windows laptop conflict offline account",
    text: `
Eä works without internet. If you connect Google Drive, your computers keep each other up to date through it. Only you can read these files, and Eä sees nothing else in your Drive.

## Connect
1. Google wants every program to be registered. You do this once, on Google's page, and download a small JSON file there.
2. Choose ${b(texts.connect)} at the top right and choose that file. ${show("drive")}
3. Sign in. Your browser opens for it.
4. Do the same on the other computer, with the same file and the same account. Your world arrives by itself.

The line at the top right says whether everything has been sent. ${show("status")}

## Both computers changed while apart
Eä never decides this alone. It asks you: go on with one of the versions, or choose ${b(texts.merge)}. Merging keeps what was added on both. Where the same text was changed on both, the newest wins. Both versions are saved first.

> Settings in ${b(texts.options)} belong to one computer and are not sent to the other.
`,
  },
  {
    id: "safety",
    title: "Undo, trash and backups",
    sign: "trash",
    words: "undo redo ctrl z take back mistake last change restore recover deleted lost backup version history earlier export save files old text",
    text: `
## Take back the last change
Press \`Ctrl+Z\`. It works everywhere: a moved pin, a new link, another category, hit points in a combat, a deleted record. A line at the bottom says what was taken back. Press it again for the change before that.

- \`Ctrl+Shift+Z\` does it again.
- While you write, it takes back your words first.
- While a tool for painting a map is open, it takes back your last stroke.
- Eä remembers the last 200 changes until you close it. Older things are in the trash and in the earlier texts.
- It takes back only what you did on this computer. What was changed on the other one since then stays.

## I deleted something
- Right away: press \`Ctrl+Z\`, or choose ${b(texts.undo)} in the line that appears.
- Later: open ${b(texts.trash)} and choose ${b(texts.bringBack)}. It returns with its text, links, pins and maps. ${show("trash")}
- A deleted world or campaign is in the list of worlds. ${show("world")}

## I want an earlier text back
Open the page, choose the three dots at its top right, then ${b(texts.history)}. Every text is kept for 30 days.

## I want everything as it was on another day
1. Choose the name of the world, then ${b(texts.backups)}.
2. Choose a day.

Eä makes a full backup every day by itself. What you have now is saved before you go back, so you can change your mind.

## Take your work elsewhere
In ${b(texts.options)}, ${b(texts.optionSections.sync)}, ${b(texts.optionActions.files.name)} writes your pages as text files, with the pictures and the complete data. Your world is never locked in. ${show("options")}
`,
  },
];

const QUESTIONS: Topic[] = [
  {
    id: "questions",
    title: "Questions and answers",
    sign: "gap",
    words: "faq problem trouble how do i why cannot missing error",
    text: `
## I typed a name, but it did not become a link
Type \`@\` in front of it and choose the record from the list. See [Links](links).

## My pin does not open a page
No record has the name of the pin. Click the pin and choose ${b(texts.createRecord)}, or give the record exactly that name. See [Pins](pins#How a pin finds its record).

## I made a record, but I do not see it in my category
It is in ${b(texts.withoutCategory)}, at the end of the categories. Open its page and choose ${b(texts.addToCategory)}.

## A button from this guide is not there
Most likely you are in a world, and the button belongs to a campaign, or the other way round. Sessions, combats, the party and what the players know need a campaign. Templates and similar records are in the world. The tools for painting a political map need the clean map, which is under ${b(texts.layers)}.

## My players see nothing in the player view
Everything is private at first. Open what they may see with the eye. See [What players see](players).

## Distances are wrong
Tell Eä how large the map is. See [Distances](measure).

## The map in 3D is slow or does not appear
Lower the quality in ${b(texts.options)}, ${b(texts.optionSections.graphics)}. A computer without 3D graphics shows the flat map, and everything else works as usual.

## My other computer shows an older version
Read the line at the top right. If it says ${b(texts.notConnected)}, connect Google Drive. If it says that there is no connection, your work is sent as soon as there is one. If one of the computers has an older version of Eä, update it first.

## How do I get new versions?
Eä looks for one every time it opens. ${b(texts.helping.updates)} in the ${b(texts.helping.help)} menu looks at once.

After an update a window tells you once what is new. ${b(texts.helping.news)} in the same menu shows the notes of every version, whenever you like.
`,
  },
];

export const GUIDE: { title: string; topics: Topic[] }[] = [
  { title: "Start here", topics: START },
  { title: "Writing", topics: WRITING },
  { title: "Maps", topics: MAPS },
  { title: "Time and connections", topics: TIME },
  { title: "Playing", topics: PLAYING },
  { title: "Your data", topics: KEEPING },
  { title: "When you are stuck", topics: QUESTIONS },
];
