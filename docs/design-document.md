# Eä the World Builder — Application Design Document

> Repository copy of ADD v0.10.0. Names and examples from the creator's own world and campaign are replaced with neutral
> ones. The decisions are unchanged.

**Document version:** v0.10.0

**Date:** 24 December 2026

**Status:** Core design decisions recorded, data model approved; the first release scope is built in the window; the look of the screens is still open; subject to iterative development

**Application name:** Eä the World Builder

# 1. Product Vision and Scope

Eä the World Builder is a genre-independent application for creating, organizing, exploring and maintaining fictional worlds and their associated stories. It combines a structured knowledge base with interactive maps, timelines, semantic relationships and campaign management. It must support fantasy, science fiction and realistic or entirely original settings without imposing any particular game system, cosmology or genre.

The application is built around three complementary layers: **Worldbuilding System** (the primary world workspace), **Campaign Management System** (supporting workspaces linked to a world), and **Global Features** (shared tools and infrastructure). This document establishes the overall scope, not a fixed implementation specification or a commitment to deliver every feature in the first release.

## 1.1 Design Principles

- **Genre independence.** Default categories provide a starting point; the user defines the contents, rules and structure of each world.

- **One Entity, Multiple Views.** A shared entity is recorded once and can appear in maps, timelines, campaign workspaces, search results and relationship graphs.

- **Bidirectional integration.** A world and its linked campaigns can access relevant information from each other while preserving context, provenance and visibility.

- **Data independence.** World data must remain portable and recoverable independently of the application and its version.

- **AI readiness.** The architecture must allow AI systems to access and interact with authorized world information, without tying the application to one provider.

- **Iterative development.** Add features through versioned updates while preserving a known working release and existing world data.

- **Runs well on every system.** The application must do its work without performance problems on every system it runs on, also with a world far larger than a notebook. Every version is measured on Windows, macOS and Linux with an invented world of 3,000 records, and a version that is clearly slower is not published.

## 1.2 Audience and Platform

The application is built first for its creator's own use, with the creator's existing world as the first real world. It must be designed so that it can be shared with others later. Sharing with players is outside the first release.

It is a desktop application for Windows and macOS that works without an internet connection. Its main purpose in the first release is continuity between the creator's own computers: work done on the Windows PC appears on the MacBook, and work done on the MacBook appears on the Windows PC. Online access or editing by other people is out of scope for now. Phone access is left until after the first release.

The interface is in English first. Interface texts are kept outside the code so that Turkish can be added later. The user's own content can be in any language.

# 2. Workspace Structure

The application supports multiple independent worlds. Each world has its own lore, maps, calendar, categories, relationships and linked campaigns or stories. Creating a new world initializes the default empty Worldbuilding workspace in Section 3, with no prewritten lore or fictional entities. The user can create a campaign from the Campaigns & Stories area and link it to the relevant world.

The default workspace is a configurable template, not a fixed limitation. Users must be able to add, rename, reorder, hide or delete categories and subcategories; define their own data types, fields and page templates; and save customized structures as reusable world templates.

**Categories are views, not folders.** A record exists once and can appear in several categories; a merchant guild, for example, can be listed under both Economy & Technology and Organizations & Factions. Deleting a category never deletes its records. Records left without a category are collected in a separate list.

# 3. Core Features — Worldbuilding System

The following sixteen default tabs and their subcategories form the approved starting structure. They represent functional coverage; a subcategory may eventually be represented by a page, data type, template, filter or interactive tool rather than a separate screen.

## 3.1 World Overview

- Introduction; World at a Glance; Fundamental World Rules; World Status; Glossary.

## 3.2 World Atlas

- World Maps; Regional Maps; Local Maps; Settlements & Locations; Points of Interest; Map Layers; Routes & Connections.

## 3.3 Cosmology & Universe

- Origin of the Universe; Structure of the Universe; Celestial Bodies & Systems; Dimensions & Realms; Interdimensional Travel; Cosmic Phenomena.

## 3.4 Geography & Environment

- Continents & Regions; Oceans & Water Bodies; Terrain & Landforms; Climate & Weather; Biomes & Ecosystems; Natural Resources; Natural Wonders & Anomalies.

## 3.5 Nations & Politics

- Nations & Sovereignties; Governments & Leadership; Political Boundaries; Diplomacy & Alliances; International Conflicts; Territorial Claims; Laws & Justice Systems.

## 3.6 History & Chronology

- Historical Ages & Eras; World Timeline; Calendars & Timekeeping; Ancient Civilizations; Rise & Fall of Nations; Major Wars & Catastrophes; Historical Figures; Historical Mysteries.

## 3.7 Species & Peoples

- Species & Lineages; Origins & Evolution; Population Distribution; Ethnic & Cultural Groups; Migration & Diasporas; Interspecies Relations; Languages & Naming Traditions.

## 3.8 Characters

- Character Directory; Biographies; Character Relationships; Families & Genealogies; Titles & Occupations; Affiliations; Character History.

- User-defined organizational subcategories (e.g., Important Characters, Side Characters) may be created and used for linked campaign content. The listed functional subcategories remain available.

## 3.9 Society & Cultures

- Social Structures; Family & Community; Customs & Traditions; Festivals & Holidays; Food & Cuisine; Art, Music & Literature; Education & Scholarship; Architecture & Fashion; Social Issues & Taboos.

## 3.10 Beliefs & Mythology

- Religions & Belief Systems; Deities & Divine Entities; Religious Institutions; Practices & Rituals; Sacred Sites & Relics; Religious Orders & Sects; Myths & Legends; Philosophies & Ideologies; Supernatural Events.

## 3.11 World Systems & Phenomena

- Natural Laws; Extraordinary Abilities & Powers; Origins & Sources of Power; Schools & Traditions; Rules & Limitations; Special Materials & Artifacts; Research & Institutions; Restricted Practices; Unexplained Phenomena.

- The same category can support magic, psionics, superhuman abilities, alternative physical laws or other setting-specific systems.

## 3.12 Economy & Technology

- Currencies & Monetary Systems; Trade Routes & Commerce; Agriculture & Industry; Guilds & Corporations; Transportation & Communication; Science & Research; Technology & Engineering; Energy & Infrastructure; Economic Inequality & Resources.

## 3.13 Military & Warfare

- Military Organizations; Ranks & Command Structures; Military Doctrines; Weapons & Equipment; Defensive Structures; Land, Naval, Aerial & Space Warfare; Military Technology; Historical Military Campaigns.

## 3.14 Organizations & Factions

- Political Organizations; Guilds & Trade Associations; Scientific & Academic Institutions; Religious Organizations; Criminal Organizations; Secret Societies; Independent Groups; Faction Relationships.

## 3.15 Life & Ecology

- Fauna; Flora; Habitats; Extinct Species; Intelligent Life; Legendary & Extraordinary Creatures; Ecological Threats.

## 3.16 Worldbuilder's Archive

- Hidden Truths & World Secrets; Unresolved Lore Questions; Ideas & Concepts; Worldbuilding Research; Retcons & Continuity Notes; Development Log; Unused Concepts.

# 4. Supporting Features — Campaign Management System

Campaigns & Stories is a separate workspace area. A world may have multiple linked campaigns or narrative projects. While tabletop RPG campaigns are a primary use case, the application must not require D&D or any other particular ruleset. The supporting modules may be adapted to novels, scripts and game narratives.

**Creating a campaign.** Before a campaign can be opened, the user must choose how it interacts with its world (Section 5.4). If more than one world exists, the user must also choose which world is its base.

**The campaign window.** A world has two sheets of categories at the left: its own, and that of its campaigns. The tab "Campaigns" opens the campaign that was open last, or lists them to choose from and to add one. The two sheets then change places like papers on a desk, and the way back is the reverse. A campaign shows only its own categories; what it has from its world opens in a part below them. A new campaign starts with the main categories below. A campaign made by an earlier version keeps what it has.

- **Storyline & DM Dashboard:** Session preparation, session details, encounter tracking and ongoing notes. A session page shows the preparation notes beside the characters, places and encounters of that session.

- **Party Management:** Parties, headquarters, properties, personnel, assignments, resources, inventory, treasury, income and expenses.

- **Player Characters:** Backgrounds, personal goals and character arcs.

- **Campaign Chronicle:** Acts, chapters, sessions, story recaps and temporary narrative notes.

- **Quests & Objectives:** Main quests, side quests, potential quests, progress and planned operations.

- **Characters & NPCs:** Characters, biographies, affiliations, relationships and campaign-specific character categories.

- **Campaign Locations:** Nations, regions, settlements, buildings, visited or planned locations and points of interest.

- **Factions & Reputation:** Allies, rivals and enemies, reputation and favors.

- **Chronological Timeline:** Campaign events with dates, links to relevant entities and chronological ordering.

- **Party Investigations:** Ongoing investigations, clues, discoveries and unresolved mysteries.

- **Handouts & Player Knowledge:** Handouts, known facts and rumors heard.

- **DM Workshop:** Ideas, concepts, homebrew mechanics, encounters, dungeons and puzzles.

- **Table & House Rules:** Players, house rules and schedule.

- **Campaign Archive:** Detailed campaign lore, antagonists' plans, secrets, artifacts and background information.

Campaign-specific content must be distinguishable from world-level content, even when both reference the same entity.

# 5. Bidirectional World–Campaign Integration

## 5.1 World to Campaign

A campaign must recognize its linked world and access existing world entities, lore, maps, locations, factions, deities, calendars and events without duplicating their information. A world entity can be selected, referenced and displayed within the campaign. For example, a campaign can reference an existing deity from its world and use the current authorized information.

## 5.2 Campaign to World

When relevant world-level content is created within a linked campaign, it must automatically be represented in the corresponding category of the world, as the campaign's interaction mode allows (Section 5.4). This applies to characters, locations, organizations, beliefs, events and other mapped content types, not only characters. Campaign-private information and purely campaign-specific working notes must remain distinguishable and must respect visibility controls.

**Illustrative workflow:**

1\. A user creates a character in a campaign named Example Campaign under Characters \> Side Characters.

2\. The character automatically appears in the linked world under Characters, labelled "Example Campaign: side character".

3\. The world displays the character's name, source campaign and source category/subcategory.

4\. An expand/collapse control reveals or hides the character's details without leaving the list.

## 5.3 Category Mapping and Provenance

The mapping must preserve the relevant source hierarchy, including user-defined subcategories. When a campaign category has a differently named world counterpart, it must map to the appropriate world category. By default, Characters & NPCs and Player Characters map to Characters, Campaign Locations to World Atlas, and Factions & Reputation to Organizations & Factions; other mappings can be added.

A role such as "side character" describes a character's part in one campaign, not the character. It is stored on the link between the character and the campaign, and the world shows it as a label. The same character can have a different role in another campaign. Campaign roles therefore do not create new subcategories in the world.

Every campaign-origin entry must show its source campaign and original category/subcategory. Creation and last-modified dates are proposed additional provenance fields. References should remain valid when an entity or category is renamed.

## 5.4 Shared Entities and Continuity

The default design is a single shared entity referenced from multiple views, with campaign-specific context stored separately rather than producing independent duplicate records. A world and its campaigns must know which entities they share and which information belongs only to a specific campaign.

A campaign may need to change existing world lore. How that change affects the world is a required choice made when the campaign is created:

- **Keep differences only (recommended).** The campaign cannot change world data directly. It stores only what differs from the world, so a king can be dead in one campaign and alive in another. When the user wants a change to become part of the world, the application asks for approval and then applies it to the world record.

- **Change the world directly.** Changes are written to the world without an approval step. Other campaigns based on the same world are affected, and the choice screen must say so.

- **Separate copy.** The campaign starts from the world as it is at that moment and develops independently. Later changes to the world do not reach it automatically.

Working assumption: in the recommended mode, a new record created in a campaign appears in the world marked "campaign origin, not yet canon" until the user approves it.

Because lore is often written in a campaign first, the user can approve several campaign records for the world at once. A record that began in a campaign can become the world's own record while the campaign stays linked to it.

**Approval and other campaigns.** An approved change also reaches every other campaign that follows the world and has no text of its own there. The approval step names those campaigns, and any of them can keep the old version. It also warns when the world's text was edited after the campaign wrote its own. A record is not removed from the world by approval while another campaign wants to keep it.

**Approval and players.** A campaign's own text starts private, even where the world's section is open. Approving never opens anything to players: if a private campaign text replaces an open world section, that section becomes private until the user opens it again.

**How it is shown.** A campaign looks different from its world on the screen, so that the two are not confused. Records and texts that are new in the campaign, belong to it alone, or differ from the world are marked. One page lists everything the campaign could give to the world, with the text before and after; nothing is chosen beforehand. A campaign can follow the world again for a single text, and what it took out can be brought back.

**Deleting a campaign.** A whole campaign can be deleted, and so can a whole world. The application asks first and says how much goes with it. With a campaign goes everything that belongs to it alone: its workspace, sessions, combats and notes, its own words about the world, and what it only proposed. What became part of the world stays there. Nothing is erased: the campaign waits in the list of worlds and in the trash of its world, without a time limit, and comes back exactly as it was. The deletion is synchronized like any other. If the other computer worked in the campaign meanwhile, merging keeps the campaign; work on what is part of the world does not bring it back.

A campaign's mode cannot be changed after creation. What should happen to its differences and records in that case remains open.

# 6. Global Features

These features work across the applicable world and campaign workspaces.

## 6.1 Navigation and Content

- **Global Search:** A central search facility for quickly finding lore, characters, events, locations and other accessible records across categories and linked campaigns. It covers everything the user can make: pages with or without links, combats, creatures, quick notes, categories and campaigns. What has the words in its name comes first, then what has them in its text, then what is linked directly to a page with that name, marked as such. Words can stand in different parts of a page, and slips of the hand are forgiven when little else is found.

- **Rich Text Editor:** Structured and formatted written content with links to entities.

- **Custom Templates & Fields:** User-defined entity types, page layouts and structured fields.

- **Cross-Referencing & Backlinks:** Link one record to another and show the records that reference it.

- **The top of a page:** template, categories and other names stand in one line under the name of the record. A click opens them for changing, and they stay open or closed on every page until the next click.

- **Folding:** the arrow beside the title of a section folds its text, and the menu of the page folds or unfolds all. What is folded is remembered on this computer and is no part of the world. A part that the search found opens by itself.

- **The bar over selected text:** selecting words shows a small bar with bold, italic, heading, list and link above them. There are no other buttons for writing. A list or a heading also begins by typing “- ” or “### ”.

- **Linking while typing:** typing @ and choosing a name links to that record. If the record does not exist, it can be created on the spot.

- **Linking what is written already:** Ctrl+L (⌘L on a Mac) or "Link" turns the selected words into a link and leaves them as they are. "Link names" finds the names of records in the texts of a page, also with an ending such as 'ın after an apostrophe, and shows them. The ticked ones become links; less certain ones, such as a first name alone or a name that two records have, are not ticked at first. A link usually shows the present name of its record. From data version 23 on, a link can also keep its own words, and then a new name of the record does not change the text.

- **Finding and replacing:** corrects words in the whole world and in all of its campaigns: in names, texts, fields, notes, pins and combats. Every place is shown with the text around it before anything changes, single places can be left out, and one Undo takes all of it back. After a record gets a new name, the application offers to correct the places where the former one was only written.

- **Ready templates:** starting fields for characters, settlements, organizations, deities and encounters. The user can change them. A new world also starts with a set of relationship types, such as governs, member of and parent of. The user reviews both sets once they can be seen on screen.

- **Tools at the top:** quick note, timeline, the network, sessions, what the players know, combats, the list of gaps, the trash and the like are buttons in the bar at the top, each with a small picture and a color that fits what it opens. In a narrow window their names stand below the pictures or, without room for that, appear when the pointer rests on them.

- **Options:** one window, opened with the gear at the top or Ctrl/⌘ and the comma key, holds the settings in six sections: graphics, maps, appearance, pages and writing, sync and backups, about. A change holds at once, and each section can be set back to its defaults. The settings belong to the computer and are not synchronized, because the user's computers differ in screen and graphics card; what belongs to a world, such as its calendar or the size of a map, stays with the world. New settings are added to one table in the code.

- **Quick Note:** one keyboard shortcut captures an idea, which can be filed in the right place later.

- **List of gaps:** collects fields marked "not decided yet" and parts left empty.

- **Trash:** a deleted record goes to the trash first and can be restored with its links, pins and campaign notes. The same holds for a whole campaign or world.

- **Deleting:** what can be added has a small trash can where it stands: creatures in a combat, combats, records, categories, sections, pictures, notes, sessions, events, maps, templates and their fields, kinds of links, steps and cards of a session, campaigns and worlds. In the list on the left it appears on the row under the pointer. A click deletes at once, and a line at the bottom offers to undo it for some seconds. Only worlds, campaigns, templates in use and records with a map are asked about first.

- **Earlier texts:** a page lists what was written on it in the last 30 days, with the date and the computer. Going back to a text keeps the one it replaces in the list.

- **Kinds of links:** the user can add, rename and delete types of links. Each has a name for both sides.

- **Other names:** a record can have titles, former names and names that strangers use, each with a period, a remark and its own visibility. Search finds the record by any of them.

- **What is only believed:** a text, field value, link or date can be marked as a rumor or as not true. Texts also say who believes them. Texts and links can have a period in which they are valid, and a remark. Players see "not true" as a rumor and never who believes it.

- **Pictures:** a page can have pictures with a caption, in an order the user gives them, each private until it is opened.

- **Records that are the same:** the application lists records of a world whose names look alike, and joins two of them only when the user says so and chooses which one stays. Texts, links, pins, maps, pictures, categories and what campaigns say move to it, and the other name is kept. Joining can be undone until the application closes. Names that differ by a whole word are not listed, and two records that are linked to each other are known to be different.

- **Saving as files:** everything can be saved as files that can be read without the application: pages as text, the pictures, and the complete data.

## 6.2 Interactive Atlas

Users can add their own maps, navigate between world, regional and local maps, zoom and pan, and create editable map pins at selected locations. A pin links a point on the map to a record. Map layers, routes, political boundaries and related entities must be supported as part of the planned atlas scope. The precise map format, coordinates, layer editing and map hierarchy are open design topics.

**Pin contents.** Information is stored in the linked record, not in the pin, so the same place shows the same page from any map or list. The page opens with these tabs, and the user can add more:

- **Overview:** type, description, image and parent place

- **People:** characters who live or work there

- **Places and organizations:** shops, inns, temples and factions

- **Events:** what happened there, in date order

- **Campaign notes:** notes of the selected campaign only

- **Secrets:** sections only the user can see. The first section of a page stays under Overview also while it is private, because it says what the place is

- **Sub-map:** the map of the city or building, if there is one

Empty tabs are hidden. People, places and events fill themselves from links. A section can be put under any tab, also one the user names, and every page can have such tabs. A record is a place when it is a settlement, has a pin or a map, or when something is or lives there. Each pin has an icon, a color and a zoom level at which it appears, and pins can be filtered by type.

**Pins and records.** Clicking a pin opens its record. A pin can also exist without a record, with only a title and a short note. When it is added or clicked, it is connected to the record that has its name; upper and lower case and Turkish letters do not matter. If several records have the name, the application asks which one is meant. If there is none, it offers to create it. The line under the map names the record that the clicked pin is linked to, or says that there is none, and lets the user choose another one whatever its name; this can be undone. The page of a record says on which maps it has a pin, and leads to each.

**Removing a pin** takes it off the map and leaves its record as it is. It can be undone at once.

Pin positions are stored relative to the map image, so pins stay in place when a new drawing with the same framing replaces the old one.

**The buttons on the map.** One row: the name of the map, which opens the list of maps and adds, deletes or shows one to players; which pins are shown; “Layers”, with the picture or the clean map and the political maps; 2D or 3D; “Measure”; and in a campaign the journey and the party. Everything that changes the map stands behind “Edit map”. It opens a strip of colored buttons for the tools, which stays until it is closed, so that another tool is one click away. A tool that needs the clean map can be seen there but not clicked, and says so. Beside a page the buttons become smaller, and in a narrow window the tools show only their signs.

**How pins look.** A pin can have a sign such as a castle or a harbour, a color and a note. It can wait until the map is seen from closer by, so that a full map stays readable. The pins of a map can be filtered by the template of their records or by their sign. The menu of a right-click on a pin, or the button under the map, opens its look. The signs are shown there as pictures, together with the building that stands at the pin in 3D. “Pin icons” under “Edit map” opens the same list beside the map: the user clicks one or more pins and then the icon for all of them, and can undo it. The list has about 60 icons in groups, from villages to modern cities. Without a choice a pin has the sign of its record, and it can also be only a dot. A version that does not know a sign keeps it and shows that of the record.

**How large pins are in 3D.** The buildings keep a proportion to each other: a city is the measure, a town is about 70% as wide, a castle 57%, a village 43%, and a single building or thing such as a temple, a tower or a ship 20 to 30%. A single building is still larger than it truly would be, because nobody could see it otherwise. All of them stand small on the map, so that the land and its names can be read. Each pin has a size in percent of that, the same in all directions, from 25% to 400%. It is set with a slider in the look of the pin, or in “Pin icons” for one pin or several at once, where the map shows it at once and it can be undone. “All with this icon” chooses every pin of the map with the same icon. A pin that waits for a closer look now keeps its building back too, so from afar only the main places stand on the map. The flat map does not change. The size is saved with the pin from data version 11 on; pins of earlier versions have 100%.

**Names written over the map.** The name of a pin can stand over the map in large letters, as countries, seas and mountains have them on printed maps; a clean map has lost those of the picture. It is chosen in the menu of a right-click on the pin. A panel sets the size, the curve from a half circle downwards to one upwards, the direction, the space between letters, and one of three kinds of letters: land, water or mountains. The map shows each change at once, and the name can be dragged. The size is a part of the map, so that names grow with it. In 3D they lie over the land like a cloth, and only a mountain well before them hides them. The name is that of the record and follows it. It can stand there together with the pin or instead of it; then it opens the record and the menu, and the building in 3D is not shown either. Where the pin is hidden from players, filtered out or waits for a closer look, so does its name. One that would fill the window fades and lets clicks through. All of it is one field of the pin, from data version 28 on; a campaign can have its own, and that is nothing to approve.

**One size for all pins of a map.** “Pin icons” also has a slider “Size of all pins”, from 25% to 300%, for the map that is shown. On the flat map it changes the signs, and in 3D the buildings and the signs above them. The size of a single pin is a part of it, so pins keep their proportion to each other. In 3D the signs become smaller but never larger than usual, because they would hide the buildings, and no sign becomes too small to be clicked. Names keep their size, so that they can be read. It is kept with the map from data version 14 on (maps of earlier versions have 100%), a campaign can have its own, and it can be undone.

**How near a map is seen.** The corner of a map has a bar from 25% to 500% between − and +, in 2D and in 3D. At 100% the whole map just fits. Equal ways on the bar are equal factors, so it is as fine near one end as near the other. − and + go to the next round number: in steps of 10 below 100%, 25 up to 200% and 50 above. A click on the percent goes back to 100%. The mouse wheel moves the bar too, and can go closer than 500%.

**Political maps over one geographic map.** The borders of the land are set once, by the clean map described below. Several political maps can then be painted over it from a color palette, and the user switches between them or shows none. Only land takes color, never the sea, lakes, rivers, pins or names, also after the coast is corrected. All of them share the same pins. The same tools paint in 2D and on the landscape in 3D:

- A brush draws borders and areas, and a fill colors the land up to water, rivers and other colors.
- If the picture of the map already shows realms in colors, one click takes a realm over from it, with its mountains and towns and its small islands. This is an estimate from the colors, which the brush corrects.
- Color can be taken away again, and each step can be undone.

Each political map is an item of its own, from data version 4 on, with one small file for its colors. So it has its own history, can be brought back from the trash, and is private until the user opens it to players. Two computers can change two political maps of one map without a conflict. A campaign can have other borders than its world, and proposes them like any other change. A painted area has only a color; linking it to the record of a realm is not decided.

**Clean map.** Every map has, under “Layers”, a switch between its picture and a clean map, which the application draws anew with only land, sea, and lakes and rivers. Towns, names, mountains and ornaments of the picture are left out, and the pins are the same. The picture is never changed. What is land and what is water is found by color, on the user's computer. Colors can mislead, so a brush corrects it, a click changes a whole area of one color, and each step can be undone. The second way also helps with maps on parchment, where land and sea have the same color: one click on the sea is enough if the coast is a closed line.

Rivers are narrow, and much of their color is that of the land beside them. So they are told from it by how much cooler and less yellow they are than what is around them, by being long and even, and by meeting the sea only once, where a strait meets it twice. Trees, roofs and letters have none of this together. A river that is missed all the same is drawn roughly by hand: the line then settles on the river in the picture, as wide as it is there, also under bridges and trees. Without a river in the picture the line stays as it was drawn. The picture can be seen through the clean map meanwhile.

A better search in a new version leaves the clean maps that are there as they are. “Find again” uses it on one map when the user wants that, and one step back brings the corrections back.

What is land and water is kept as one more small file beside the picture (about 20 KB), from data version 3 on, so it is synchronized, backed up and exported with it. A campaign can have its own coast. In 3D the clean map lies over the landscape, and the heights follow its coast. It is the ground for the political maps above.

**Making water.** Where the picture has no water, or it was not found, the user makes it on the clean map. The same four tools stand in “Correct” on the flat map and in “Shape” in 3D, and both show the same result:

- *Sea* lowers what is painted to the height of the sea.
- *River* is drawn in one line. It gets a smooth course that widens toward its mouth, and it joins the sea, a lake or another river when it ends near one.
- *Lake* lies level at the height of its shore, also in the mountains.
- *Land* takes water away again.

In 3D a river always runs down to the sea, or to the lowest of its ends. The heights are estimated, so a hill can stand in its way: the bed is then cut into the hill and hollows are filled a little, and the banks slope down to the water. The same holds for rivers and lakes that were found in the picture. Heights that the user corrected are changed only where water is new or where the land beside it is shaped. One step back undoes a stroke in the drawing and in the heights. Raising and lowering never turn land into sea or sea into land on a clean map; only these tools do.

Pins and roads that a stroke puts under water are named, so that the user can move them. Roads cross rivers on bridges. Political colors leave the water free, and trees in the water are not drawn. The files stay as they are, so older versions can read the result.

**Main roads.** The user clicks two pins, and the application makes the road between them, on the user's computer. The user chooses between "Straight", a line from pin to pin, and "Follow the land". That one looks for the way with the least effort: long and gentle is better than short and steep, so it goes around mountains or over their lowest pass; it goes around lakes, crosses a river with a bridge where it must, prefers open land to forest, and never goes over the sea. It pays no attention to roads that are there, except that both share one line where they lie side by side; only with "Use existing roads" does it go on them, where that is not far around. If there is no way over land, the application says so and offers a straight road. Heights and water are those of the map in 3D and of the clean map, with the user's corrections; without a clean map, water is found in the picture for this purpose.

A road is shown in 2D and in 3D. There it takes away only the trees that stand on it: the forest beside it stays, new trees can be planted there, and without the road its trees are back, because the saved forest never changes. It is called after its pins until it gets a name. When a pin is moved its roads find a new way, and after the land was changed the user can have a road looked for again. Without one of its pins a road is not shown, and it returns with the pin. Each road is an item of its own, from data version 5 on, with a history, a place in the trash, and its own visibility: players see it only when the map and both pins are open too. A campaign can have roads that its world does not have, and proposes them. Other kinds of roads and sea routes are not decided.

**Shaping a road by hand.** A click on a road shows its joints, in 2D and in 3D. The user drags them, draws new ones out of the line between two of them or adds one by clicking the road, and removes them; the road goes smoothly through all joints, and "Undo" goes back step by step. A road that was found gets joints that keep its shape. From data version 18 on, a road keeps its joints; without any it is straight, and roads of earlier versions have none and stay as they were. The user's own shape is never replaced by the application: the Road Automizer leaves such a road as it is, and when a pin is moved only that end follows. "Find the way again" goes back to the way over the land. Such a road may lead over a lake or the sea; the application only says so. Rivers and narrow lakes are crossed on bridges, which are drawn in 2D and in 3D.

**Many roads at once.** The "Road Automizer" joins whole groups of places. The user ticks kinds of pins, such as City and Town, and adds or takes away single pins by clicking them. With a political map, the places can be limited to one or more of its colors; roads then stay within the borders unless the user allows them to cross. Three more choices are how many roads there should be, and whether the roads that are there are kept and used or drawn again.

One search over the land finds which places are neighbors, by the effort of the way and not by the straight line. The cheapest links that join all places come first, so that no group of places is left on its own while a way over land exists. "Normal" and "Many" then look at any two places, the nearest first. Where the way over the roads is more than 1.7 or 1.4 times as long as the best one from stop to stop, the missing parts of that one are built. Places that lie close to each other count as neighbors here even if a third one lies beside the way. A new road shares what is there where that is not much longer, and otherwise goes its own way, also over hills and along coasts. So distant places are joined well too, by the places between them. Each road is found like a single one and sees those before it, so roads share a way and cross rivers on bridges; where roads lead already, none is built. Land without a color counts as part of the country beside it if it is only a narrow gap, such as a river. About 100 places take one or two seconds, beside the window.

The result is a draft on the map, in 2D and in 3D. The user can leave out single roads, and nothing is saved before "Add"; one Undo takes all of it back. Places that no road can reach are named. From data version 13 on, a road says whether it was made this way. Drawing again replaces only such roads, between the chosen places; a road that the user made or named is replaced only if the user ticks that too, and one that was shaped by hand never. A road between the same two places keeps its history and stays open to players.

**Forests over a part of the land.** The "Forest Automizer", which opens from the forest tab of "Environment", plants forests until a chosen percentage of the land has them. Sea and lakes do not count as land, and the panel tells the highest percentage that is possible, because nothing is planted on summits and cliffs or around settlements. Roads go through the forests. How far settlements stay free can be set; towns get one and a half times that distance and cities twice. Forests grow in patches, large, medium or small, and are denser at the foot of mountains and at rivers. With a political map only the land of chosen colors is planted, and the rest stays as it is, so each color can have its own percentage.

Forests of the picture and of the brush stay and count, and what was cleared with "No forest" is not planted again. From data version 15 on, the file with the heights tells these apart from forests that were planted automatically, which the next planting replaces. Places that were cleared before that version are not known, and need the brush once more. The draft follows the sliders, "Another one" gives another draft with the same settings, nothing is saved before "Add forests", and one Undo takes it back. Forests stand on the map in 3D only.

The user chooses how finely trees are drawn. With "High up close", the usual choice, trees have a very simple shape only where they are a few pixels high, so that a map full of forest can still be turned smoothly; "Always high" never uses that shape, and "Always low" always does. Slower computers show fewer of the trees, spread evenly. The panel warns that high percentages can slow the map down, and the self-test measures a map with as much forest as possible.

**Measuring.** "Measure" above the map tells how far two places are from each other and how long the journey takes. It asks once how many miles the map is wide and high; when the user writes one, the other follows from the picture, and both can be changed later. Then two clicks, on pins or anywhere else, give up to five distances, in miles and in kilometres: over roads and open land, only on roads, only over open land, in a straight line through the air, and by sea. The one that is clicked is drawn on the map, in 2D and in 3D. Where there is no such way, because no road joins the places or the sea lies between them, the application says so instead of giving a number. The ways over land are found like a road, with the least effort, so they are not always the shortest ones; a map with other proportions than its picture is measured as the user says.

For the chosen way it tells how long it takes on foot, on a horse, with a caravan, for an army and for a courier who changes horses; in the air on a flying mount and in an airship; at sea in a sailing ship and in a galley. On foot a road allows 24 miles in a day of 8 hours and a forest 18, the normal and the slow pace of the fifth edition's travel rules; ships and airships have the speed of those rules, day and night. The other speeds are averages chosen for the application. Everybody is slower over open land, in forests and most of all in mountains and through rivers. The size of a map is kept with it from data version 10 on, and a campaign can have its own. What was measured is not saved. Own speeds, journeys over several places, boats on rivers and measuring in the player view are not decided.

**The party's journey.** A campaign shows on the map where its party went, session by session. The page of a session lists its stops in order; a stop is the page of a place, so it is seen on every map that has a pin of that place. Stops are added by name, or by clicking pins one after the other; a pin without a page gets one. A session begins where the one before it ended. Between two stops the line follows the main roads if they join both pins without a long detour, and is otherwise a bow, because the party may have sailed or taken a path of its own. This is found anew each time and not saved, so new roads are used at once. Under the map the user steps from session to session, or lets the party walk the whole way. Earlier sessions stay visible, but weaker; planned ones can be looked at too, and cancelled ones are left out. It is the same in 2D and 3D. The page of a place says in which sessions the party was there.

Each stop is an item of its own, from data version 6 on, and always belongs to the campaign alone: it is never proposed to the world, and players do not see it. Showing the journey in the player view is not decided.

**Where the party is now.** The journey is history; the party itself has a sign of its own, which stands wherever the user puts it, on a pin or anywhere else. "Party" above the map puts it there the first time and finds it afterwards. It has a separate place on each map, and none in the world itself. It is always seen above the pins, with the same size at every zoom, in 2D and in 3D, until "Hide" beside the button puts it away on that map. It can be dragged, with Undo, and is tied to nothing: moving it changes no pin and no page and adds no stop to the journey. Its line under the map and its tooltip say when it was put there. Where the end of the journey is at the same place, only this sign is shown.

Players see the party on the maps that are open to them, unless its eye is closed or it is hidden. "Measure" takes it as a beginning or an end, and what is measured follows it. "Move the party here" takes it to the end of the measured way, and "Travel" takes it some days along that way, as fast as the chosen traveller goes on each kind of ground; from there the rest is measured again. The place on each map is an item of its own, from data version 20 on, and belongs to the campaign alone.

**Planning and playing a session.** Beside World and Campaigns, a third tab "Session" shows one session of the campaign, the same one that is in the list of sessions. On the left stands its plan: steps in up to three levels, which are ticked when they were played, dragged to another place, or pasted as a whole text with its headings and bullets. An @ in the name of a step links to a record, as in any text (from data version 24 on): a click on that name opens its page, a click beside it opens the step. The page shows the open step: what was prepared for it, and as cards whom the party may meet there, the places, the encounters and clues, with the secrets that can be learned now. Beside it "What happened" takes one line at a time, with its time and the open step. The first picture of a linked record stands on its card like a portrait, and a click shows it large. A name that exists is linked; any other becomes a card of this session alone, with a kind and a note, and no record is made for it. So nothing in the campaign or the world changes while a session is planned or played. Making records from such cards after the session is a later step, and always asks the user first. Steps, cards and lines are items of their own, from data version 19 on. Players never see them.

**What the players know.** In a campaign a key beside a text marks it as a secret or clue that the players do not know yet. The list "What the players know" shows first everything that they do not know, then what they learned, session by session. The page of a session has the same for that session: what was learned in it, and what could still be learned, first about those and that which is in the session or on its way. One click says that it was learned now. What the players know, the player view shows by itself, to all players; "not known yet" hides it again, both with Undo. It can also be known without a session, for example in a campaign that has none yet: a secret that is open is known. Below the secrets the list names everything else that is open to the players, with its open texts and pictures, and apart from that the records of which they see only the name.

**Showing a page to the players.** Every record has "Show to players…" in the menu of its page and in that of a right-click. It lists the texts, fields, pictures, other names, date and pins of the record, and proposes only the Description; not even that if it is marked as a secret that was not learned yet. What is chosen can be read there in full, with the names in it whose own pages are hidden, because an imported description may hold secrets. It changes the same marks as the eyes on the page, all at once and with Undo. Of a large page the players often know a little: selected words can be shown alone. A copy of them goes to a text "What is known" under the tab "Players", which is open. In a campaign this text belongs to the campaign alone and is never proposed to the world; in the world, every campaign that follows it shows it. It is an ordinary section, so the saved data did not change.

Each mark of a secret is an item of its own, from data version 7 on, and belongs to one campaign: the players of another campaign in the same world can know other things. It is never proposed to the world, and players do not see it.

**Only some players.** What is shown in a campaign can be shown to all its players or to some of them, chosen in a list: "All Players", and under it each one. The players are the records in the category "Player Characters". "All Players" includes those who join later; ticking every player one by one does not. The same list is in "Show to players…", for passages, for learned secrets and behind a right-click on an eye; an eye that is open to some has their number beside it. The player view has a choice through whose eyes it looks: "All Players" shows only what everybody sees. What only some see stays private itself, and an item of its own says who they are, from data version 25 on. It belongs to one campaign and is never proposed to the world, which has no players. What was open before stays open to all. Lists, pages, maps and the search are decided in the data layer for the chosen player, so a later page for each player can be given that player's part and nothing else. Only the sign of the party is shown to all or to nobody.

**Combats.** A campaign keeps its fights in the "Combats" list; several can be prepared ahead, named and deleted. In a fight each creature has a row with initiative, name, armor class, current and maximum hit points, temporary hit points and conditions. Player characters come from the campaign, one by one or all at once, and bring armor class and hit points along when their page says "AC 18" or "Max HP: 45"; what happens in the fight is never written back to the page. Enemies are found by name in a list of ready creatures, which fills in armor class and hit points and can add several of a kind at once; a creature that is not in the list is typed by hand. The full description of an enemy opens beside the fight, on demand and when its turn comes. The user can write down their own creatures once, from nothing, from a ready one, or from the link of a page that describes one (the page opens in a window, its text fills in the form, and the user looks it over before saving; text copied by hand works too, for sites that do not allow reading); these belong to the world, are found in every campaign of it, are synchronized and exported, and go to the trash when deleted. Changing or deleting one leaves the numbers of the fights it is already in alone. The ready creatures are the 331 of the System Reference Document 5.2.1 (rules of 2024), which is under the Creative Commons Attribution 4.0 licence; they come with the application, work offline and are not part of the user's data. Creatures outside that document, such as those Wizards of the Coast keeps for itself, are not included. `app/creatures/README.md` says where the list comes from. Rows sort themselves by initiative and can be moved by hand. "Next Turn" goes down the list, counts the rounds, and passes over enemies without hit points. The conditions are those of the 2024 rules and any that the user types; each shows the round in which it began. Damage takes temporary hit points first.

A fight and each fighter are items of their own, from data version 8 on, and always belong to the campaign alone. The application holds no creatures from published books. A list of creatures under an open license may follow.

**A page for each player.** Each player of a campaign can get a page of their own, made for a phone: maps with pins in 2D and 3D, search, lists under the general headings, and the records, with nothing to change. It opens a copy that is made for that player alone. The copy is written field by field from what the data layer shows to that player, so what is hidden is not in it at all: no name, no number of it, no category, template or session. Records and files have other identities in every copy, so that two players cannot compare theirs. Pictures lose what a camera or program wrote into them, such as the place. Words in a text that is open stay as they are, also when they name a hidden page; the owner is told which names these are. The copy is encrypted with a key of its own (AES-256 in GCM mode), which is shown to the owner and kept nowhere. For now the application shows the page on the same computer only, under an address that other computers cannot reach, or saves the copy as a file. The page can load nothing from elsewhere and sends nothing. How copies reach the phones of the players, through which service and with a link for each player that stays the same, is not decided.

**3D view of a map.** Every map has a switch between 2D and 3D. In 3D the picture lies over a landscape and the same pins stand on it: they open records, can be dragged and added, and follow the same filter. 2D stays the first view, and each computer remembers which maps it shows in 3D. The player view has the same switch.

The heights are estimated on the user's computer from the picture: which parts are land or water, and where mountains are drawn. Land and water are the same as on the clean map, also while the original picture is shown. No service on the internet is asked. A picture cannot tell everything, so a brush raises, lowers or smooths the land, each stroke can be undone, and the user can go back to the estimate. Only corrected heights are kept, as one more file beside the pictures (about 150 KB), so they are synchronized, backed up and exported with them. A campaign can have its own heights without changing those of its world.

The view must stay fluid on ordinary computers. It draws only when something moves, is loaded only when it is used, and shows less detail by itself on a slow computer. Without 3D graphics the map stays flat and says so.

**Sizes of the brushes.** The brushes for heights, forest and painted looks have the same scale as those for land, sea and lake: they begin with the same size, and the slider is finer at its small end. The smallest one for heights and forest is about two points of the heights wide to each side, because nothing smaller can be kept. The forest brush changes single trees inside its circle. From data version 22 on, the file with the heights keeps for each point whether the user cleared it or planted there; until then only whole cells of eight points could be forest or not. Forests of earlier files stay as they were.

**What stands on the 3D map.** Towns, castles, harbours, lighthouses, mines, bridges and other buildings rise at the pins whose sign says so, so they need no data of their own. Forests are found where the picture shows dark green, and a brush adds or removes them, because many maps have no such color. They are three groups of trees that are drawn many times, never single trees, and their number has a limit for each level of detail. Water glitters and has foam at the coast. Water moves only while the window is in use, never on slow computers or when the system asks for less movement, and it can be switched off. Everything has a surface of its own, such as stone, tiles, wood, bark and leaves. The ground shows grass, sand, rock on steep slopes and snow on the summits, over the colors of the map, and mountains get gullies and ridges that are only drawn, never saved. What is far away has simpler shapes, what is out of sight is not drawn, and slow computers do without the surfaces of the ground and the shadows.

**How a map looks in 3D.** The button "Environment" above the map opens a panel with small pictures of all looks. Its first tab, "Everything", has ready ones that set all parts at once: Realistic, Meadow, Cartoon, Autumn, Winter, Desert, Dark land and Old map. Each part also has a tab of its own, so looks can be mixed: forest, ground, mountains, water, roads, buildings and light. The light is sunrise, day, sunset or night, and does not change with a ready look. A sky lies around the map and changes with the light: the sun or the moon stands on the side from which the light comes, with clouds that stand still and stars at night. It is only looked at, appears when one looks towards the horizon, and can be switched off; from above there is only haze around the map. Realistic is what a map shows until the user chooses something else. A look changes only how things are drawn: where forests, roads and pins are stays the same. The panel holds the tools for forests too, "Forest", "No forest" and the Forest Automizer, while "Shape" has those for heights and water.

Ground and mountains change on the clean map only, and only while no political map lies over it, because the picture of the user and the colors of realms must stay readable. The panel says so where it matters, and offers the clean map. The water of the cartoon look has three clear colors, a net of light, and white waves that run toward each coast; on an old map lines of ink follow the coast. Names drawn on the sea of a picture stay readable in all of them. Slow computers show the colors of each look without its fine parts.

The user decides whether all maps share one look or a map has its own. "All maps" is kept on the computer, and the same choices stand in the options. "Only this map" keeps the look with the map, from data version 16 on (maps of earlier versions have none), so it is synchronized, and a campaign can have its own. A look that another version of the application does not know is shown as usual, and stays saved.

**Several looks on one map.** Above the pictures of the looks the user chooses what gets the look that is clicked. "Whole map" works as described above. "Brush" paints it by hand. "One area" fills the land around a click up to the water, only the forest there if just forests are painted, or a lake or the sea. "Political color" gives it to all land with the chosen colors of a political map. A switch, "Change all together", decides whether forest, ground, mountains and water of a painted place get looks that fit together, or only the part whose tab is open changes, as at first. "Like the rest of the map" takes a painted look away again, "Remove what is painted" takes away all, and "Undo" goes back step by step. One look goes over into the next without a hard edge. A single road or a single building can have a look of its own too. The light is always that of the whole map.

What is painted belongs to the map, whether or not it shares its look with the others: a new look of the whole map leaves it as it is. It is kept in a file with one number for each point of the heights and a list of what the numbers mean, from data version 17 on; roads and pins have a field for their look. Maps of earlier versions have none of these and look as before. A look that this version does not know is shown like the rest, and stays in the file.

Forests and lakes are kept in the file with the corrected heights. Files from version 0.12, which have only heights, still open, and their forests and lakes come from the estimate. Version 0.12 shows a map with a newer file flat.

**The same map in the world and in a campaign.** A campaign keeps its own version of a map, and how a map is shaped is never proposed for approval. "Match world and campaign…", in the list behind the name of the map, makes the two the same. The user chooses which of the two changes and what is taken over: heights, forests, water, roads, pins, political maps, the look in 3D, the picture. Only what differs is offered. The old and the new map stand side by side in 2D or 3D and move together. The new one is the real result: the core does the work, shows it and takes it back before anything is kept, and it applies only what was shown. Heights and forests are in one file, so the window mixes them when only one is wanted. Pins whose record belongs to the campaign stay there in both directions, and so do roads to them, the party and its journeys. Nothing becomes more open to players. Other campaigns that will see the new map are named before, and one Undo takes all of it back. A campaign with a separate copy of the world has other maps and is not offered. The data structure is unchanged.

## 6.3 Semantic Relationship Graph

The application must provide an interactive, Obsidian-inspired relationship view, showing entities as nodes and their connections as edges. Unlike a graph that only displays page links, connections must be able to carry meaning (e.g., belongs to, governs, located in, allied with, parent of). Every connection must store its type, its direction and the period in which it is valid (Section 6.7). The graph must support navigation to linked entities and planned filtering by entity type, relationship type and historical period. This shared semantic model supports political, personal, familial and other relationships.

**The network.** The button "Network" at the top shows everything that is linked in the open world or campaign, as dots and lines. It lies over the left two thirds of the map. Choosing a dot, or a record in the list, opens the page of the record on the left, and the network moves to its right. Then the links of that record stand out: allied with in green, enemy of in red, member of in blue, every other type in gray, with the words of the link on its line; the rest becomes weaker. A dashed line is a rumor or not true. Each of the four groups can be hidden. The colors belong to the ready types of links and stay when the user renames them.

**Reset camera.** The bar in the corner of a map, in 2D, in 3D and in the player view, ends with a button that shows the map as it was seen when it was opened. The network has the same one, in 2D and in 3D, which shows everything again. The key `R` does it too, except while something is written. Where the map and the network are side by side, it is for the one under the pointer. The flat network cannot be pushed beyond its outermost dots, so it never leaves the window altogether.

The dots arrange themselves on the user's computer and are not saved, so the data stays as it was. Records without links are counted but not shown, except for the one that is open. Mentions in texts, filters by type of record or by period, a color for the user's own types of links, and a network in the player view are not decided.

**Back and forward.** Two buttons at the top lead back to what was open before, and forward again, as in a browser. So do Alt with an arrow (⌘ with [ and ] on a Mac) and the side buttons of a mouse. A step is the page of a record, a screen of the bar at the top, a combat, the results of a search, the map without a page, another map, or another world or campaign. A step looks as it was left: the place on the page, its tab, the map and the part of it that was seen, in 2D and 3D. What was deleted is passed over. A search that is emptied gives back what was open before it. The player view has steps of its own. They are remembered only while the window is open.

**Commands in the search.** The search also finds what the application can do: “road” offers a new road, “night” the light of the night. Commands stand above the results in a box of their own, with one color, a sign, what they do and where their button is. What is in the world follows under its own heading. Enter opens the first thing of the world. A command runs only when it is clicked, or chosen with the arrows; where nothing else is found, the first Enter only chooses it. A command that cannot be used now is grey and says why. Every setting of the options is found as well. A single > lists all commands. None of them deletes anything, and the light can be undone. The player view has no commands. A new button gets its line in `commands.ts`.

**Quick helps.** When the pointer rests on a link to a record, a small card shows its name, kind, picture and first sentences; in the player view it shows only what players may see. The empty search field offers the last ten records that were opened in this world or campaign on this computer. A star on a page keeps its record above the list on the left, in "All records" and in "Categories". A world and each of its campaigns have stars of their own, and they are synchronized (data version 12, a new kind of item; nothing earlier changes). ? or the small keyboard at the bottom left opens a list of all shortcuts. When the pointer rests on a button for a second, a small box tells its name and the keys that do the same, as they are written on that computer.

**Taking back.** Ctrl+Z (⌘Z on a Mac) takes back the last change wherever it was made: a moved pin, a link, a category, hit points, a deleted record. Ctrl+Shift+Z or Ctrl+Y does it again. A line says what was taken back. A text that is being written takes back its own words first, and a tool for painting a map its strokes. The steps belong to this computer, are kept apart for each world, and end when the application closes; nothing about them is saved or synchronized. Something that was changed on the other computer since then stays, and the line says so. What the application writes without being asked is no step.

**Help.** The question mark at the top right holds a user guide with pictures and a search, a tour of six steps, the shortcuts, what is new in each version, the look for updates and the version. F1 opens the guide at what is on the screen, and "Show me" in it rings the place in the window. The tour starts by itself after the first world on a computer, once. See [user-guide.md](user-guide.md). After an update a window tells once, in short lines, what is new since the version that was last opened on that computer; somebody new does not see it, and the options can switch it off.

**Several records at once.** The small tick beside "Categories" (or Ctrl/⌘ click and Shift click) chooses several records in the list. They can be put in one more category, moved to a category or deleted together. A move takes them out of the category they were chosen in; chosen among all records, they leave every category they were in. A question comes before deleting, and everything can be undone.

**Copying a record.** "Make a copy…" in the menu of a page starts a new record with the template, the categories, the fields and the texts of the old one. Which links go along is chosen one by one; pictures are optional. The copy is hidden from players. Other names, pins and the date stay with the original.

**Two pages side by side.** The button with two columns, a middle click or Ctrl/⌘ click on a link opens a second page for reading beside the one that is written. The two can change places. None of the three changes the saved data.

**The menu of a right-click.** A right-click offers what can be done with the thing under the pointer: a record wherever its name stands, a category, a link, a pin, a road, the party or the map itself, in 2D and in 3D. The lines have the same order everywhere: open it, open it beside the page, link it, move it, and delete it last. With several chosen records the menu is for all of them. In a text the menu of the system stays, for copying and spelling. The keys work as well: arrows, Enter and Esc.

**Dragging.** A record that is dragged onto a category moves there; with Ctrl (⌥ on a Mac) it stays in the old one as well. Dragged onto the map, it gets a pin at that place. Several chosen records go together. What will happen is said beside the pointer, Esc cancels it, and everything can be undone. Neither of the two changes the saved data.

**The categories as boxes.** Two small buttons beside "Categories" change between the list and boxes with pictures, as in the window of files on a computer. A world and its campaigns each remember the choice on that computer. In the boxes only what is in the open category is seen: first its subcategories, then its records. A category shows its sign, its name and how many records are in it and below it. A record shows the first picture of its page, or else its sign. A line above tells where one is, each part of it leads there, and an arrow leads one up; opening a category is a step for back and forward. A record that is opened in a box leaves the boxes as they are, and one that is opened elsewhere leads to the category it is in. Two boxes stand in a row, and more when the edge of the list is drawn aside; a double-click on the edge gives back the usual width. The pictures are small copies that are made once on each computer and kept apart from the world, so the data stays as it was.

**The network in 3D.** The button "3D" in the network shows the same links as a web of nerve cells: each record is a cell in the color of what it is about, larger with more links, each link is a curved fiber, and small lights run along the fibers. "2D" leads back, and the choice is remembered on that computer, as with maps. While no page is open it takes all the room of the map. One flies through it: dragging turns it, scrolling flies towards the pointer, and so do the keys W, A, S, D or the arrows, with E and Q for up and down and Shift for faster. A click on a cell flies to it and opens its page; its links then stand out with the same colors and words as in 2D, and a rumor has gaps. Only the links of no special kind have another color than in 2D, violet and not gray. Names appear for what is near, and for the largest from everywhere. The form is found on the user's computer and not saved. A computer that draws slowly gets fewer details, and one without 3D graphics keeps the flat picture. An order in layers, for example one for each category, is an idea for later.

**Family tree and organization chart.** The network has a switch between the links, a family tree and a chart of organizations. Both draw themselves from links that the records already have, so nothing is entered twice, and nothing about them is saved. A click on a card opens its page, and a new link appears at once. A dashed line is a rumor or not true. The user's own types of links are not used, because the application cannot know what they mean; the ready ones keep their meaning when they are renamed.

The family tree uses "parent of", "married to" and "sibling of". Each generation has a row, couples stand side by side, and children hang below both parents. For the record that is open every relative says what they are to it, such as grandparent, sibling or cousin; rumored parents do not count for this. Families without a link between them stand beside each other. If links contradict each other, such as somebody who is their own ancestor, everyone is still shown.

The chart of organizations uses "part of", "member of", "leads", "governs", "serves" and "owns". An organization is a box with those who lead it; its parts stand below it, and its members in columns. Who serves somebody stands below that person, and who serves the leader below the organization. A member of a part is not repeated above, but somebody in two separate organizations is in both. The remark on a link, such as "treasurer", stands on the card. Places that are only part of each other are not shown.

## 6.4 Timeline and Calendar

The timeline represents historical events, world eras and campaign events. It must support an independently configurable in-world calendar, exact dates, estimated dates and date ranges. Entities and relevant events should be linkable to the timeline. Historical changes in affiliations, names, ownership, political borders and relationships are part of the intended scope; Section 7.1 defines how these periods and dates are stored.

In the first release each world has one calendar. It starts with twelve months of 30 days; month names and lengths can be changed. When a changed calendar no longer contains a date in use, the date is kept and listed. A calendar also has weekdays, from data version 21 on. They begin with ours, in Turkish where the months are, and can be renamed, added or removed; the user says which weekday one day is, and all others follow. There are no leap years: every year has the same days.

**Today.** A world and each of its campaigns can have a date up to which the story has come. It is always seen at the top right of the map, with its weekday, and small under the list on the left where a wide page or the network covers the map. Arrows move it by a day; a click opens the month, where days with something on the timeline are marked, lead to their records, and any day can be chosen. Below the month the date can go on by a typed number of days: before it does, the window tells the date that will be reached and the planned events whose day comes until then, and one Undo takes everything back. Under the date stands what is on the timeline today and in the next 30 days. The time of day (morning, day, evening, night) can be said too, and maps in 3D then have that light; a setting of the computer turns this off, and the light a map is kept with does not change. When the party travels some days along a measured way (Section 6.2), the date goes on by the whole days, with one Undo for both. Putting the party elsewhere by hand lets no time pass, and neither does "Move the party here". Players see the date, and of the events only those that are open to them. Changing the date changes nothing else in the world, but for planned events whose day comes (below).

Any record can be put on the timeline with a date or a range. A date can be marked as estimated and can have the user's own words beside it. An event is planned, happened or cancelled. The timeline lists events by year; the user orders those whose dates are the same.

**Written by itself.** The timeline of a campaign keeps itself up to date. When the party arrives at a named pin after travelling, an event tells of it on the day of arrival. When the last enemy of a combat falls, the combat stands on the timeline, once; a button does the same for a combat that ends in another way. When the date goes on to or past the day of a planned event, that event has happened; going back changes nothing, and a date without a day is left to the user. Every such event says what wrote it, and one Undo takes back everything that one action did. These events belong to the campaign alone, are private, and are never proposed for the world. Without a date of today nothing is written. Each of the three can be turned off on a computer. What was written down in a session is never taken over by itself: the timeline tells how many lines wait, and the user takes them, with words and a date, or leaves them out for good.

## 6.5 AI Integration

The application must be designed to allow authorized AI tools and agents to access structured world and campaign data and its relationships. Intended capabilities include answering lore-based questions, finding inconsistencies, suggesting relationships, generating ideas and proposing new content or edits for user approval.

- AI must respect the selected world, campaign context and information visibility.

- AI-generated suggestions must not silently overwrite established canon. They go through the same approval step as campaign changes. Proposed: they always need approval, even in a campaign that changes the world directly.

- Potential integration mechanisms include APIs, Model Context Protocol (MCP) and semantic search; no protocol, model or provider is selected yet.

## 6.6 Information Visibility and Authority

The system must support private/worldbuilder-only or DM-only information and player-visible or shareable information. It must distinguish established canon, drafts, rumors and unconfirmed information. Search, map pins, relationship views and AI access must honor the relevant information visibility. Visibility is marked section by section within a page, so a deity's page can be open while a secret on it stays hidden. New content is private until the user opens it. Three questions are recorded separately: whether the information is true in the world, whether its writing is finished, and who may see it. A false but widely believed rumor can therefore be recorded as such. Access-control implementation and multi-user sharing are not yet defined.

**Player view.** The user can switch the screen to a view that hides private sections, for showing it at the table. It gives nobody else access. It looks like the screen for writing: the list at the left, as a tree or as boxes, the map with its 2D and 3D views, and the page over it, with nothing to change. A sign at the top always tells the two screens apart.

**Headings for players.** The name of a category can give something away, so the data layer never gives categories to players. They have fixed, general headings instead, and the ready categories of the world and of the campaign lead to them:

| Heading | Ready categories |
|---|---|
| Player Characters | Player Characters, Party Management |
| Characters | Characters & NPCs, Characters |
| Places | Campaign Locations, World Atlas, Geography & Environment |
| Nations & Politics | Nations & Politics |
| Organizations | Factions & Reputation, Organizations & Factions |
| Peoples & Cultures | Species & Peoples, Society & Cultures |
| Nature & Creatures | Life & Ecology |
| History | Campaign Chronicle, Chronological Timeline, History & Chronology |
| Quests | Quests & Objectives, Party Investigations |
| Handouts & Rules | Handouts & Player Knowledge, Table & House Rules |
| World Knowledge | World Overview, Economy & Technology |
| Beliefs & Magic (asks) | Beliefs & Mythology, Cosmology & Universe, World Systems & Phenomena |
| Military (asks) | Military & Warfare |
| Others | No category |

A subcategory goes with the ready category it is in, whoever made it. Storyline & DM Dashboard, DM Workshop, the two archives and the user's own main categories have no heading. "Show to players…" asks "In (…)" when the heading could give something away: for the two that ask, for a page that is only in categories without a heading, and for the templates Deity and Encounter. Until the user chooses, such a page is under its other heading, or under "Others". Everyday pages are not asked about. A page is under one heading only: the chosen one, or else the first in the table that does not ask. The choice is an item of its own, from data version 26 on. One made in the world counts in its campaigns until they choose their own. Headings that players make themselves are left for a later page for players.

## 6.7 Mandatory Core Rules

These rules apply from the first release, so that the relationship graph and AI can be added later without re-entering data.

- **Meaningful links.** Every link between records stores the relationship type, its direction and its period of validity.

- **Visibility in the data layer.** Visibility rules are enforced where data is read, not only on screen. Search, maps, the graph and AI cannot reach hidden sections without permission.

- **One approval step.** Campaign changes that require approval and AI suggestions use the same approval mechanism before they alter the world.

# 7. Data Management and Version Control

World and campaign information must be independent of application code and recoverable even if the application is redesigned. Planned data capabilities include import, export, backup, restore and schema migration. Backups must include the linked data and relevant assets so that relationships, maps and provenance can be restored. Git version control protects application source code and design documentation; a separate world-data backup strategy protects user content.

**Record history.** Every record keeps its changes for 30 days and can be returned to an earlier state within that time. Older changes are deleted, with one exception: the last version the other computer knows is kept until that computer has synchronized, because the two could not be compared without it. The automatic saves of one sitting form one entry.

**Backups.** One full backup containing all data always exists and is not deleted by age. A new full backup replaces it only after the new file has been written completely and checked. Any other backup is deleted after 30 days. Cloud synchronization does not replace backups.

**Changes on both computers.** If only one computer has new changes, the other is updated without a question. If both changed while offline, the application asks how to continue when it is online again. Each choice shows the device and the date of its last update:

- Continue with the Windows version

- Continue with the MacBook version

- Merge both: additions from both are kept, and where the same section was changed on both, the most recent change wins

Backups of both versions are taken before any of the three is applied, so the version not chosen can be restored. Merging compares sections, not whole pages. A record deleted on one computer and edited on the other is kept. The application measures the difference between each computer's clock and the server time and corrects for it, so a wrong clock cannot make old text win.

Each change file says what its sender had already received. That, and not whether changes were still unsent, decides whether both computers changed something, so two computers that upload at the same moment are noticed too.

Restoring a backup is recorded as a normal edit, so both computers follow it. A computer that lost its data joins as a new one.

**Damaged data.** At every start the application reads through its database. If it cannot be read, because of a failing disk or a power failure, it is put aside for 30 days and the full backup takes its place; the application says so. What was sent to Google Drive after that backup returns with the next synchronization, and nobody waits for the computer as it was before. Without a readable backup everything comes from Google Drive. Each backup has a checksum, and going back to one that is damaged or incomplete is refused before anything changes. A damaged picture is taken from the backup or from Google Drive again. If no full backup could be made for three days, the status line says why.

## 7.1 Data Model

The user approved this model on 24 December 2026. It was checked on paper against examples from the two reference notebooks, then used in the prototype and in the core of the first release, with invented data only.

- **Record:** one thing in the world, such as a person, place, organization or object. It has a permanent identity that does not depend on its name, so links survive renaming and two people can share a name. Maps and images are records too.

- **Section:** a piece of content inside a record, as small as a single list item. It carries its own visibility, truth and writing status.

- **Link:** a typed, directed relationship between two records, with a period of validity.

- **Event:** a development with participants and a date. It is marked as planned, happened or cancelled, so a session plan is not mistaken for history.

- **Stop:** a place where the party came during a session, with its order in that session.

- **Category:** a view that lists records. A record can be in several.

- **Campaign difference:** the point where one campaign departs from the world record. The interaction mode decides whether it needs approval.

Additional rules:

- A date stores a range, a degree of certainty and an order number, so events known only as "early in the year 100" still appear in the right order. Time that passes differently on another plane is recorded beside the world date.

- Names, titles, affiliations and life status are kept by period. A character can die and return, and a renamed place keeps its former name.

- Whether information is true and who believes it are separate. In the first release, a short note is enough for the second.

- A field can be marked "not decided yet", which is different from empty.

- Only a name is required to create a record. Everything else is optional.

- The application suggests merging records that look alike; the user decides. This comes after the screens of the first release.

## 7.2 Importing the Existing Notebooks

The world notebook contains headings only, and most world lore is in the campaign notebook. General lore, such as nations, deities and ancient history, goes to the world. The party's story stays in the campaign. A split is proposed for each record and the user has the final say.

Proposed: the two notebooks are converted once and imported, instead of adding a general PDF reader to the application. Nothing imported becomes canon before the user has reviewed it. When a name is spelled in several ways, the most frequent spelling is used. Similar names of different things are never merged: an organization and a business it runs can have names that differ by one word.

## 7.3 Source Code and Releases

The application is developed through Git-based version control, in a private GitHub repository. Each piece of work has its own branch and enters the stable main branch only after its tests pass on Windows, macOS and Linux. There is no separate develop branch. Release tags mark known working versions. Releases will use semantic version numbering (MAJOR.MINOR.PATCH). Every change to the stored data needs a migration and a test that opens data saved in the earlier formats. The exact release and rollback procedures are still to be defined.

**Updates.** Every merged version is published as a release with installers for Windows and macOS. These are the same files that were tested before the merge. The application looks for a new version when it opens, installs it and opens again. If that fails, it goes on with the version it has. Because the repository is private, each computer keeps a token that can only read the releases. If the application is ever given to others, it needs its own signature and the certificates of Microsoft and Apple.

## 7.4 Technical Architecture

These are technical choices made on recommendation. The prototype found nothing against them. The user can still change them, and the choice of Tauri is final only after the user has tried the prototype on both computers.

- **Application:** Tauri 2, with the interface in TypeScript and the core in Rust. One code base produces the Windows and macOS applications.

- **Storage:** all records in one SQLite database on each computer. Maps and images are separate files beside it.

- **Synchronization:** through the user's own Google Drive, in a visible folder named "Eä the World Builder". The application can access only the files it created there. Each computer writes its own changes as small files and reads the other's. The database file itself is never copied to the cloud.

- **Automatic synchronization:** it runs when the application opens, a few seconds after the user stops writing, every half minute while it is open, when its window comes to the front, and on closing. The user can keep writing meanwhile. It asks only when both computers changed something, and the question does not interrupt writing. A button for synchronizing at once stays as an extra.

- **Google sign-in:** the user registers the application with Google once, for their own account, and signs in on each computer in the browser. The sign-in is kept in the password store of the computer.

- **Short cloud folder:** when 200 change files have reached every computer, one file with the current state of everything replaces them. A new computer starts from that file. If the folder is emptied by mistake, the computers fill it again.

- **Computers no longer used:** the user removes such a computer from a list, so that the others stop waiting for it. If it comes back, it is treated as usual and nothing is lost.

- **Sync status:** the application shows whether all changes have been sent and received, so the user knows when it is safe to switch computers.

- **Version safety:** if one computer runs an older version of the application than the data requires, it stops writing and asks for an update.

- **Encryption:** files are not encrypted by the application before upload. It can be added later if needed.

- **Export:** complete data as JSON, which can be read back into an empty application, and readable text as Markdown.

- **A world from a file:** the list of worlds can add a world from one file, for example one prepared from older notes. The file is the JSON of an export with its pictures inside. The worlds that are already there do not change, a file that is damaged or already added is refused as a whole, and what was added synchronizes like everything else.

- **A world from other files:** "Import a world" reads PDF, Word, Markdown and text files that were not made for the application. They are read on the computer and sent nowhere. Headings become records, lines such as "Ruler: …" become fields and links, and sentences give links that are only guesses. The user sees everything before it is added, with what is doubtful marked, can correct, join, take apart or leave out records, and can select all of it with one click. Text that belongs to no record is shown and never lost silently. It becomes a new world or is added to the open one, as a whole or not at all, and can be undone. For untidy notes the window gives a text to copy for an AI that the user already uses. The AI only answers which lines belong together; the text itself always comes from the file. The application itself contacts no AI.

- **Pins from the names on a map:** "Find places" reads the names that are written on a map's picture, on the computer and without the internet, also turned or curved ones, and compares them with the records and their other names. It drafts a pin a little above each name. Sure ones are taken at once, doubtful ones and names without a record wait for the user, who can take everything with one click, drag pins, and put places by hand that are not written there. "Import a world" takes pictures of maps as well and goes on with this. Nothing is added before the user agrees, and it can be undone. The two models are described in `app/src-tauri/names-on-maps/README.md`.

- **A campaign from a file:** the list of a world's campaigns can add a campaign from such a file. The file holds only the campaign and what belongs to it, and refers to the records and categories of a world that is already there. The world and its other campaigns do not change. A file that would change them, or whose world is not there, is refused as a whole. A link to a record that was deleted meanwhile is seen again when the record is brought back.

- **Maps from a file:** "Add a map" can also add maps from such a file to the world that is open, with their pins, roads and painted colors. The pins are connected to the records of that world. The file can hold new records, for places the world does not have yet, but no change of what is already there. Otherwise, or if the maps were made for another world, the file is refused as a whole.

**Windows and macOS.** The target computers are a Windows PC and a MacBook Air M4 with macOS Tahoe 26.7.3, so the macOS version is built for Apple processors only. The two systems draw the interface with different browser engines, so small differences are possible. Every release must be built for both and tested on both. The macOS version can be built on the MacBook or on a hosted Mac build service. Without a paid Apple developer account, macOS asks the user to allow the application in its security settings.

A small prototype was built to answer five questions. The answers so far come from automatic tests with simulated computers and a simulated cloud folder. The real computers and the real Google Drive have not been tried yet.

- Does a change made on Windows reach the MacBook, and the reverse, including maps and images? Yes, also after a dropped connection or a damaged file.

- If the same section is changed on both computers while offline, does the choice screen appear, does merging keep the most recent text, and can the other version be restored? Yes. The most recent text wins as a whole section; two edits in different paragraphs of one section are not combined.

- When a campaign difference is approved for the world, are other campaigns affected correctly? Yes, with the approval rules now in Section 5.4.

- Does search handle Turkish letters (İ/ı) and word endings correctly? Letters and the usual endings of nouns, yes. Slips of the hand are forgiven since version 0.34.0. Verbs and irregular words are not matched.

- Do the text editor and the map work equally well on both systems? In automatic tests, yes. The user's trial on both computers is still needed.

# 8. Development Approach

1\. **Vision & Concept:** Establish scope and the approved feature structure (this ADD).

2\. **Feature Design:** Detail workflows, relationships, data requirements and acceptance criteria for each module.

3\. **UI/UX Design:** Define navigation, visual identity, map and graph interfaces, page sheets, editors and workspace interactions.

4\. **Technical Architecture:** Select the application platform, storage model, frameworks, integration interfaces and migration approach.

5\. **Prototype & Development:** Establish a working core, implement features incrementally and maintain versioned releases.

6\. **Testing & Expansion:** Validate against real world/campaign data, refine usability and expand capabilities over time.

No phase deadlines have been established.

## 8.1 First Release Scope

The first release contains the core only:

- Records, custom fields, links and backlinks

- The sixteen default categories and search

- Maps with pins linked to records

- A simple timeline

- Campaigns linked to a world, with the required choice of base world and interaction mode; all three modes are included

- Section-level visibility

- Cloud synchronization, record history, backup and export

- Linking while typing, ready templates, quick note and the list of gaps

- Session page and player view

AI integration, party economy and sharing with players come in later releases. The rules in Section 6.7 prepare the data for them.

**Progress on 24 December 2026.** The window has all points of this scope, the tabs of a place, and suggestions to join similar records. The look of the screens is still to be designed with the creator.

# 9. Open Design Decisions

- Final application name, distribution model, and the later form of phone access.

- Whether to use a paid Apple developer account.

- Exact UI layout, navigation and representation of each default category.

- Campaign creation templates, and changing the interaction mode later.

- Several calendars in one world, and map layer formats.

- AI model/provider, API or MCP integration, retrieval mechanism, permissions, usage cost and which content may leave the device.

- Whether encryption before upload is ever needed, backup location, rollback procedure, and the later sharing model.

- Contradictions found in the notebooks, testing criteria and order of later releases.

# 10. Design References

- **World notebook** — the creator's worldbuilding notebook, pp. 1–101; original 14 categories and 101 headings shaped the approved, expanded genre-neutral default workspace.

- **Campaign notebook** — the creator's campaign notebook, pp. 1–137; supporting campaign functionality and real-world project test scenarios.

- **Project design discussions** — Global tools, data independence, Git-based iteration, genre-neutral default workspace and bidirectional integration requirements.

The campaign notebook describes a D&D campaign set in the world of the first notebook. Both serve as design references and future test data, not preinstalled world content or constraints on other users' worlds. Neither notebook is stored in this repository.

# 11. Decision Log

All decisions below were made on 24 December 2026.

- **Audience:** for the creator first, shareable later (Section 1.2).

- **Platform:** desktop with cloud synchronization, for the creator's own Windows PC and MacBook in both directions; no access for other people for now (Section 1.2).

- **Campaign and world:** a required choice for each campaign; the recommended mode does not change the world directly (Section 5.4).

- **Categories:** one record, several categories (Section 2).

- **Visibility:** marked section by section (Section 6.6).

- **First release:** core only, with three mandatory rules (Sections 6.7 and 8.1).

- **Notebook import:** general lore to the world, the party's story to the campaign (Section 7.2).

- **Data model:** approved (Section 7.1).

- **Spelling:** the most frequent spelling is correct; distinct names are never merged (Section 7.2).

- **Offline changes:** a choice screen with device and last update date; merging is a third choice, and the most recent change wins (Section 7).

- **History and backups:** 30 days of record history; one full backup that is never removed by age (Section 7).

- **First release additions:** six additions, and all three campaign modes stay (Section 8.1).

- **Interface language:** English first (Section 1.2).

- **Encryption:** not in the first release; it may be added later or not at all (Section 7.4).

- **Campaign text and players:** a campaign's own text starts private, and approval never opens anything (Section 5.4).

- **Approval and other campaigns:** they are named and can keep the old version; a record another campaign wants to keep is not removed (Section 5.4).

- **Campaigns:** a whole campaign can be deleted and brought back (added on 26 December 2026); no later change of its mode for now (Section 5.4).

- **Category mapping:** two default mappings (Section 5.3).

- **Cloud folder:** visible in Google Drive, shortened automatically; unused computers are removed by hand (Section 7.4).

- **Automatic synchronization:** without pressing a button (Section 7.4).

- **Updates:** the application updates itself when it opens (Section 7.3).

- **Performance:** a goal for the whole application, measured with every version (Section 1).

- **Look of the screens:** it may change later, so the screens are kept apart from the data (Section 8.1).

- **Pins:** can be removed from the map, open their record when clicked, and find the record of the same name (Section 6.2).

- **Similar records:** the application suggests joining them, and the user decides (Section 6.1).

- **Source code:** no separate develop branch (Section 7.3).

Chosen on recommendation, open to change by the user: Tauri 2 and SQLite, synchronization through Google Drive, phones after the first release (Section 7.4), the pin tabs (Section 6.2), one calendar per world (Section 6.4), and the trash, clock and version safety rules (Sections 6.1, 7 and 7.4).
