// Settlements, buildings and lands. `coast`, `river` and so on is the ground they stand on.
import { lines } from "./write";

export const PLACES = {
  // ---- where a settlement lies ----
  coastSetting: lines(`
    {name} lies around a natural harbor, and the smell of fish and tar reaches every street.
    {name} climbs up the cliffs above a grey sea. At low tide an older street comes out of the water.
    {name} stands on the last dry land before the sea, and every storm takes a little of it.`),
  riverSetting: lines(`
    {name} grew on both sides of a slow river, and the two banks have never liked each other.
    {name} guards the only bridge for two days in each direction.
    {name} sits in a bend of the river, so close that boats tie up at front doors.`),
  hillsSetting: lines(`
    {name} is spread over three green hills, one for the rich, one for the temples and one for the rest.
    {name} hides in a fold of the hills, and travellers see its smoke long before its roofs.
    {name} stands on terraces that somebody cut into the hills long before anybody lived here.`),
  plainsSetting: lines(`
    {name} can be seen from a day's ride away, because there is nothing else to see.
    {name} stands where two old roads cross, in the middle of endless fields.
    {name} grew around a well that has never run dry.`),
  forestSetting: lines(`
    {name} stands in a clearing that the forest tries to take back every spring.
    {name} is built among trees so old that nobody dares to cut them.
    {name} lies at the edge of the forest, and all its windows look the other way.`),
  mountainsSetting: lines(`
    {name} clings to the mountain below a pass that is closed for half of the year.
    {name} is cut into the rock, and its streets are as steep as stairs.
    {name} lies in a high valley where the sun sets early behind the peaks.`),
  marshSetting: lines(`
    {name} stands on wooden poles above dark water, and its streets are planks.
    {name} is the only firm ground in the marsh, and the way there moves every year.
    {name} is wrapped in mist until noon, so its people ring bells to find each other.`),
  lakeSetting: lines(`
    {name} lies on the shore of a deep lake whose water never freezes.
    {name} stands half on land and half on an island, joined by a narrow bridge.
    {name} looks at its own lights in the lake every night, and some say there is one light too many.`),
  desertSetting: lines(`
    {name} surrounds a spring, and whoever holds the spring holds the town.
    {name} is half buried in sand, so people enter some houses through the roof.
    {name} sleeps by day and lives by night, when the heat is gone.`),

  coastTrade: lines(`
    Salt, dried fish and pearls
    Ships, rope and sailcloth
    Lamp oil and amber
    Goods from overseas, taxed twice`),
  riverTrade: lines(`
    Grain, flour and river tolls
    Timber that comes down with the water
    Leather, paper and clay
    Barges and everything they carry`),
  hillsTrade: lines(`
    Wool, cheese and slate
    Wine and honey
    Tin and good building stone
    Sheep, and cloth in deep colors`),
  plainsTrade: lines(`
    Horses and grain
    Cattle, leather and beer
    Flax, seed and a large yearly market
    Inns, stables and news from everywhere`),
  forestTrade: lines(`
    Timber, charcoal and furs
    Bows, carved wood and mushrooms
    Herbs that grow nowhere else
    Resin, honey and game`),
  mountainsTrade: lines(`
    Iron, silver and the tools to get them
    Cut gems and mountain salt
    Goat wool and guides over the pass
    Copper, and the finest locks`),
  marshTrade: lines(`
    Peat, reeds and eels
    Medicine and poison, often from the same plant
    Frog leather and black pearls
    Bog iron and strange preserved wood`),
  lakeTrade: lines(`
    Smoked fish and blue glass
    Ice, sold far into summer
    Small boats and fresh water mussels
    Reed paper and ink`),
  desertTrade: lines(`
    Dates, glass and camels
    Spices and water
    Turquoise and woven carpets
    Shelter, sold by the night`),

  // ---- the kind of settlement ----
  cityType: lines(`
    Trading city
    Old capital
    City of scholars
    Free city
    Temple city
    City of guilds`),
  townType: lines(`
    Market town
    Mill town
    Border town
    Town of craftsmen
    Crossroads town
    Spa town`),
  villageType: lines(`
    Farming village
    Quiet village
    Village around a shrine
    Village of shepherds
    Village on an old road`),
  portType: lines(`
    Port town
    Fishing port
    Port of smugglers
    Naval port`),
  fortressType: lines(`
    Fortress town
    Border fortress
    Garrison
    Old castle with a town below it`),
  campType: lines(`
    Mining camp
    Logging camp
    Trading post
    Camp of refugees
    Camp around a dig`),

  cityDefenses: lines(`
    Two rings of walls, {2d4+3} gates and a paid watch of {3d6*100}
    High walls with towers, and a fleet of spies
    Walls, a citadel and a militia that every guild must fill
    A wall that is warded by magic, and watched by people who trust it too much`),
  townDefenses: lines(`
    A stone wall with {1d3+1} gates, and {3d10+20} guards
    An earth wall, a ditch and a bell tower
    Half of a wall. The money ran out {2d10+4} years ago
    A wooden wall and a proud militia`),
  villageDefenses: lines(`
    None, apart from dogs and a horn
    A thorn hedge and {2d6+4} people with spears
    A watchtower that is mostly used by children
    A stone house where everybody hides`),
  portDefenses: lines(`
    A chain across the harbor and two old catapults
    A sea wall, {3d10+20} guards and a fast patrol boat
    A fort on the headland, and rocks that only the pilots know`),
  fortressDefenses: lines(`
    Walls {2d4+4} steps thick, a deep moat and {3d6*40} soldiers
    Three gates, one behind the other, and a well inside the keep
    A cliff on three sides and a drawbridge on the fourth`),
  campDefenses: lines(`
    Wagons in a circle, and watchmen who are paid in drink
    A fence of sharpened logs
    Nothing but the distance to everybody else`),

  cityLook: lines(`
    Its towers are so many that some streets never see the sun. {crowd}
    The newest houses stand on the roofs of older ones. {crowd}
    Every quarter has a color of its own, and strangers are judged by the one they enter first. {crowd}
    Water runs through stone channels beside each street, and at night small lamps float on it. {crowd}`),
  crowd: lines(`
    Markets open before dawn, and {2d4+2} languages are spoken on the main square.
    Somebody always sells something, somebody always steals something.
    Half of those who live here came for a week, years ago.
    The rich are carried, the poor walk, and both complain about it.`),
  townLook: lines(`
    Its market square is too large for it, since somebody once had greater plans.
    Carved {beast} heads look down from every roof, to keep bad luck away.
    Its houses lean together as if they were sharing gossip, and mostly they are.
    The clock on the town hall is wrong, and everybody lives by it.
    Everything here is painted white once a year, and nobody remembers why.`),
  villageLook: lines(`
    There are {2d10+12} houses, one tavern and one opinion about strangers.
    Doors are never locked, and every stranger is the event of the week.
    An old tree stands in its middle, and every important thing is decided below it.
    The houses are low, the chimneys are crooked, and the bread is excellent.
    All doors are painted blue. People say that something does not like the color.`),
  campLook: lines(`
    It was meant to last one summer. That was {1d8+2} years ago.
    Tents stand beside huts, and the mud has a name.
    Everybody here is from somewhere else, and few say from where.`),
  fortressLook: lines(`
    Drums mark the hours, and even the children march in step.
    The walls have marks from {1d4+2} sieges, and each has a feast day.
    The town lives from the soldiers, and the soldiers live from the town's patience.`),
  portLook: lines(`
    Masts stand above the roofs like a dead forest.
    Every inn is named after a ship that did not come back.
    Gulls are fed by law, because a captain's widow once paid for it.`),

  cityRule: lines(`
    {ruler} rules with the help of a council of {2d4+3} families. Each of them believes to be the one that matters.
    {ruler} was chosen by the guilds, and can be sent away by them.
    {ruler} holds the keys of the city. Who holds {ruler} is another question.`),
  townRule: lines(`
    {ruler} leads the council, and keeps it short.
    {ruler} inherited the office, and would rather have a garden.
    {ruler} was elected twice. The second time nobody else dared to stand.`),
  villageRule: lines(`
    {ruler} speaks for everybody, mostly because nobody else wanted to.
    {ruler} decides in quarrels, and is paid in eggs.
    The elders meet when they must. {ruler} has the last word.`),
  portRule: lines(`
    {ruler} decides which ship may land, and so decides everything.
    The captains vote, the merchants pay, and {ruler} does as the merchants say.
    {ruler} knows every smuggler by name, and takes a share from each.`),
  fortressRule: lines(`
    {ruler} commands the walls and everybody behind them.
    {ruler} took over after the last commander vanished, and has not explained it.`),
  campRule: lines(`
    {ruler} owns the only scales, and with them everybody else.
    {ruler} keeps the peace with a heavy stick and a good memory.`),
  lawHere: lines(`
    Weapons must be tied in their sheaths.
    Strangers pay for a badge and wear it in sight.
    No fire after the last bell.
    Magic in public costs a fine, or a favor.
    Debts can be worked off, but are never forgotten.
    Who starts a fight pays for the whole tavern.
    Nobody may sell {trade} without a seal.
    There are few laws, and everybody knows who breaks them.`),

  cityMood: lines(`
    {mood} {lawHere}`),
  mood: lines(`
    People are busy, friendly, and never quite listen.
    People are proud of their town and quick to take offense.
    People smile, and close the door behind them.
    People are poor but share what they have.
    People are nervous these days and talk about {trouble2}.
    People love music, and cannot agree on anything else.
    People believe in omens, and find one every morning.`),
  trouble2: lines(`
    the price of bread
    the soldiers on the road
    what was found in the well
    the empty ship
    the new tax
    the lights in the hills`),

  trouble: lines(`
    Somebody is buying house after house, always through others, and nobody knows for whom.
    {official} was found dead, and two people have confessed.
    Children dream the same dream, and draw the same {sign}.
    The {well|river|spring} tastes of iron since {a beast} was killed here.
    Two families are close to open war over {a smallThing}.
    Grain is missing from the stores. The locks were never broken.
    {a society} has started to recruit, and those who refuse have bad luck.
    Every seventh night one house is empty in the morning, with the table still laid.
    The dead of the old graveyard lie in other graves than they should.
    Refugees arrive daily and will not say what they run from.
    A tax that nobody ordered is being collected by very polite people.
    A prisoner has escaped from a cell that was still locked. The guard is in it now.
    The heir of the richest house wants to marry somebody who does not seem to exist.
    All {beastsOf} have left the area within one night.
    Two guilds fight over {trade}, and the carts burn on both sides.
    A healer cures everybody. Those who were cured have begun to speak alike.
    An old law has been found, and by it half of the town belongs to {person}.
    Something large sleeps below the town. The cellars get warmer every week.`),
  rumor: lines(`
    They say {official} pays well for news about {a wonder}.
    Somebody saw lights in {a ruinPlace}, {1d6+2} nights in a row.
    The {beast} on the old coat of arms was real, and it has come back.
    There is a door in {a workshop} that is not there by day.
    {a society} meets below the {bridge|temple|market|mill}. I saw the masks.
    Do not buy {trade} this year. Ask yourself why it is so cheap.
    The old {priest|miller|captain|judge} has not aged in twenty years.
    Whoever finds {a wonder} may keep it, but nobody ever keeps it for long.
    The last {tax collector|messenger|healer} never arrived. His horse did.
    There is a second moon, but only on the nights when nobody looks.
    The war is over. They just have not told us who won.
    My cousin swears that the statues change places.
    {official} buys every {smallThing} in town, and throws most of them away.
    Count the steps of the old tower. Going down there is one more.
    There is a room in the inn that is never rented. Ask why, and you pay double.
    A ship came in without a crew. The table was laid for {1d6+2}.
    The new {baker|teacher|smith|healer} never eats in company.
    Somebody leaves flowers on a grave without a name, every week, for forty years.
    If you hear your name in the mist, do not answer. My uncle did.
    The {beastsOf} came back early this year. They only do that before a war.
    Gold was found in the hills. Funny that only {official} knows where.
    The bells rang last night, and there are no bells here.
    Two people claim to be the same man, and both can prove it.`),

  sightCity: lines(`
    **The Hall of {virtue}**, where the council meets, and where its statues wear black for a month each year
    **The {Color} Market**, open only after dark, where nobody asks where things come from
    **The Library of {virtue}**, with one floor that is on no plan
    **The Great Arena**, rented by whoever can pay
    **{person}'s Bridge**, lined with shops and one very old gallows
    **The Temple Hill**, with {2d4+4} temples that ring their bells against each other
    **The Undercroft**, old streets below the streets, used by those who avoid the watch
    **The Glass Garden**, whose flowers were made by a mage who never left it`),
  sightTown: lines(`
    **{inn}**, the best inn, run by {person}
    **The old mill**, which grinds at night though nobody works there
    **The shrine of {virtue}**, with a bell that rings by itself before storms
    **The {Color} Gate**, walled up since a promise was broken there
    **{person}'s workshop**, famous for {a smallThing} that never breaks
    **The bathhouse**, where all real decisions are made
    **The hanging tree**, now full of ribbons
    **The stone circle**, older than the town and warm even in winter`),
  sightVillage: lines(`
    **{inn}**, the only tavern, which is also the school and the court
    **The well**, into which everybody throws a coin at {season}
    **{person}'s house**, where healing is paid for with stories
    **The old chapel**, which has lost its roof but not its visitors
    **The boundary stone**, which has moved {1d4+1} times this year
    **The mill pond**, where nobody swims any more`),

  // ---- buildings ----
  tavernLook: lines(`
    The ceiling is low, the fire is large, and the best table is always “taken”.
    An old ship's figurehead stands behind the bar and is asked for advice.
    Every guest carves a mark into the long table. Some marks are centuries old.
    It was once a temple, and the cellar still feels like one.
    Lanterns of {color} glass make everybody look healthier than they are.`),
  tavernFood: lines(`
    - **{dish}**, {1d6+2} copper
    - **{dish}**, {2d4} silver
    - **{drink}**, {1d4+1} copper
    - **{drink}**, which nobody finishes twice, {1d3} silver
    - A bed for the night, {1d6+3} silver, breakfast not included`),
  dish: lines(`
    Mutton stew with plums
    Smoked eel on black bread
    Mushroom pie
    Roast {goose|duck|boar} with honey
    Bean soup of the day before
    Goat cheese in ash
    River trout with sorrel
    Turnips in three ways
    Blood sausage and apples`),
  drink: lines(`
    Dark ale
    Heather mead
    Sour cider
    Plum spirit
    Nettle beer
    Hot wine with pepper
    A clear liquor called “the {beast}”`),
  tavernGuests: lines(`
    - {person}, who pays for everybody and never says with what
    - {person}, asleep since yesterday, or pretending
    - {person}, looking for {relative}
    - {person}, who lost {a smallThing} here and offers a reward
    - {person}, playing dice against an empty chair
    - {person}, who leaves as soon as the party enters
    - {person}, who tells everybody the same story with another ending`),

  shopSells: lines(`
    Used books and maps
    Candles, oils and incense
    Weapons, sharpened while you wait
    Clocks and small machines
    Herbs, teas and remedies
    Masks and costumes
    Magic ink, paper and seals
    Boots and travelling gear
    Things that dead people owned
    Musical instruments
    Cheese, and nothing but cheese
    Locks, and lessons in opening them`),
  shopLook: lines(`
    The shop is narrow and much longer than the house it is in.
    Nothing has a price. {owner} looks at you and names one.
    Everything is covered in dust except one shelf.
    A {cat|crow|toad} on the counter decides who is served first.
    Everything stands in perfect order, and {owner} suffers when you touch it.`),
  shopWares: lines(`
    - {wonderSmall}, {2d6*5} gold
    - {wonderSmall}, {1d6*10} gold, “with one small flaw”
    - {a smallThing}, {2d8} silver
    - {a smallThing}, {1d8} silver
    - Something below the counter. {owner} asks who sent you`),

  templeLook: lines(`
    {candles|lamps|torches} burn here day and night, and nobody has seen who changes them.
    The roof is open, so rain falls on the altar.
    Footsteps are heard above, where there is no floor.
    The walls are covered with the names of those who asked for help.
    It is small and plain, and even loud people whisper in it.`),
  templeCustom: lines(`
    Shoes stay outside, and so do weapons.
    Visitors bring a stone from home and lay it on the pile.
    Nobody may say a name aloud.
    A candle is lit for an enemy, never for oneself.
    Questions are written on paper and burned. Some receive an answer.`),

  builder: lines(`
    a queen who could not sleep
    an order that no longer exists
    giants, if one believes the size of the stairs
    a mage who wanted to be alone
    dwarves who sealed it from the inside
    somebody who was afraid of the sky
    a city that wanted to forget its dead
    the grandparents of those who now deny it`),
  ruinLook: lines(`
    The upper floors have fallen, but the doors below are still locked.
    Trees grow through the windows, and no bird sits in them.
    The stones are warm in winter.
    All statues have lost their faces. Somebody took great care to do it.
    It looks smaller than it is, and the way out is longer than the way in.`),
  dweller: lines(`
    {beasts}, and something that they are afraid of
    a band of robbers led by {person}
    the ghosts of the last guards, who still change the watch
    a hermit who knows far too much
    cultists who wait for the right night
    nobody, and yet the floors are swept
    a mage's apprentice who cannot get out
    plants that turn towards light, and towards voices`),
  treasure: lines(`
    {wonderSmall}, and a warning in an old language
    the seal of a house that still rules
    {3d6*50} gold in coins that nobody accepts any more
    letters that prove an old crime
    {a wonder}, in the hands of somebody who will not let go
    a map of this place with one room too many
    a child's toy that is worth more than everything else here`),
  trap: lines(`
    The stairs turn into a slope when three people stand on them.
    The third door opens only when the second is closed.
    A hall repeats every sound, a little later each time, and with other words.
    Gas in the lower rooms puts out torches first and people next.
    The floor plates show {signs}. Only the {sign} is safe.
    The mirror shows the room as it will be in a minute.
    Everything made of iron is pulled slowly towards the north wall.`),
  level: lines(`
    - **The entrance hall**, where the footprints lead in only
    - **The flooded stairs**, with something pale at the bottom
    - **The chapel**, where {1d6+3} chairs face the wrong way
    - **The kitchen**, in which the fire is still warm
    - **The armory**, empty, apart from one shield that hums
    - **The gallery**, whose pictures show those who entered
    - **The collapsed tunnel**, through which one hears voices
    - **The round room**, with a door for every season
    - **The well shaft**, which goes deeper than any rope`),

  castleLook: lines(`
    It has one tower too many: the plans show four, and there are five.
    Banners of {1d4+2} fallen houses hang in the hall, as a reminder.
    The walls are old, the furniture is new, and the servants say nothing.
    Half of it is closed since {official} died there.
    From outside it looks grim. Inside it is full of flowers.`),
  castleSecret: lines(`
    A passage leads from the chapel to the river. {owner} does not know that others know.
    The dungeon has one prisoner whose name is in no book.
    The treasury is empty. Only {owner} and a very nervous steward know it.
    The castle was built around something, and not to keep others out.`),

  // ---- lands ----
  kingdomRule: lines(`
    {ruler} wears the crown, and {1d4+2} dukes decide how heavy it is.
    The crown goes to the eldest child. {ruler} is the first who got it in another way.
    {ruler} rules by the grace of the temple, and has begun to resent that.`),
  empireRule: lines(`
    {ruler} rules {2d6+4} provinces, and has seen three of them.
    Governors rule in the name of {ruler}, and mostly for themselves.
    The empire is held together by roads, taxes and the name of {ruler}.`),
  republicRule: lines(`
    {ruler} leads a senate of {2d6*10+1}, and has one vote like everybody else. In theory.
    Every citizen with a house may vote. Most rent. {ruler} was elected last {spring|autumn}.
    The offices change every year. {ruler} always gets one of them.`),
  leagueRule: lines(`
    {2d4+2} cities signed a treaty, and {ruler} has to make them keep it.
    The cities agree on money and on nothing else. {ruler} speaks for all of them, carefully.`),
  clansRule: lines(`
    {2d4+3} clans follow {ruler}, as long as {ruler} wins.
    The clans meet once a year below the sacred stones. {ruler} speaks last there.`),
  theocracyRule: lines(`
    {ruler} speaks for the god, and nobody else may say what the god wants.
    Priests are judges, teachers and tax collectors. {ruler} stands above them all.`),
  nationLand: lines(`
    {name} reaches from cold hills in the north to a warm coast, and nobody crosses it in less than {2d6+6} days.
    {name} lies between two great rivers, and floods made it both rich and careful.
    {name} is mostly high grassland, with few cities and very good roads.
    {name} consists of {2d10+5} islands and the quarrels between them.
    {name} is an old, crowded land in which every field has had three owners.
    {name} is young. Its borders were drawn {2d10+20} years ago by people who had never been there.
    {name} is half forest and half stories about that forest.`),
  nationPeople: lines(`
    Its people are known for {virtue2} and for bad jokes. {custom}
    Strangers find its people cold, until they are invited to eat. {custom}
    Most live in villages, and speak of the capital as of a distant relative. {custom}
    There are three languages, and it is rude to choose the wrong one. {custom}`),
  virtue2: lines(`
    patience
    long memories
    hard bargains
    beautiful songs
    good horses
    honest scales
    stubbornness`),
  custom: lines(`
    At weddings both families bring a stone and build a small wall, then tear it down.
    The dead are buried standing, so that they can walk on.
    Nobody signs a contract on a rainy day.
    Each child plants a tree, and is called by its name at home.
    Once a year servants give the orders, and some of them are kept.
    A guest who finishes the plate is thought to be still hungry.`),
  nationRiches: lines(`
    It lives from {trade}. The roads are safe wherever trade goes, and only there.
    It lives from {trade}, and buys its bread from a neighbor it does not trust.
    Once it was rich through {trade}. Now it is rich in debts.
    It has {trade}, and one secret: {a wonder} that the army guards.`),
  nationTrouble: lines(`
    The heir is missing, and {1d3+1} different people claim to be that heir.
    A neighbor gathers soldiers “for a parade”.
    The harvest failed twice, and the third one looks bad.
    The coins have less and less silver in them, and people begin to notice.
    {a society} has more friends at court than the crown has.
    Two provinces have stopped sending taxes, and have sent a polite letter instead.
    An old treaty ends at {season}. Nobody remembers what it kept away.`),
  nationArmy: lines(`
    A small standing army, and every household owes one rider
    Famous archers and badly paid infantry
    Mercenaries, who are paid on time for a good reason
    A great fleet with too few sailors
    Border forts, {2d6+5} of them, half of them empty
    Every citizen trains one day each week, and the festivals show it`),
} satisfies Record<string, string[]>;
