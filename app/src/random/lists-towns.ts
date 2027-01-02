// More of settlements, buildings and lands, and what goes wrong there.
import { lines } from "./write";

export const TOWNS = {
  coastSetting: lines(`
    {name} is built on rocks, and its streets end where the spray begins.
    {name} lies behind a long sandbank that lets in friends and breaks the others.
    {name} faces a strait, and on clear days one can count the windows on the other side.
    {name} was once an island. Silt and stubbornness have joined it to the land.`),
  riverSetting: lines(`
    {name} stands where two rivers meet, one brown, one green, and the line between them runs on for a mile.
    {name} lies on an island in the river, and both banks claim it.
    {name} crowds around a waterfall that drives forty wheels and ends all talk.
    {name} moved uphill after the third flood, and its old streets are still there, under the reeds.`),
  hillsSetting: lines(`
    {name} sits on a hill that is too round to be natural.
    {name} winds down a slope in one long street, so that everybody meets everybody twice a day.
    {name} lies between vineyards, and the whole year is ordered by the grapes.
    {name} crowns a hill full of old tunnels, and now and then a house sinks by a step.`),
  plainsSetting: lines(`
    {name} rises from the plain on a mound of its own ruins.
    {name} lies in a sea of grass, and the wind never stops.
    {name} was planned with a ruler. The cows have since made corrections.
    {name} grew along a road, a mile long and two houses wide.`),
  forestSetting: lines(`
    {name} hangs between the trees, on platforms and rope bridges.
    {name} surrounds the stump of a tree that must have been as wide as a castle.
    {name} lies where three paths meet, and only two of them stay where they are.
    {name} lives under leaves so thick that it uses lamps at noon.`),
  mountainsSetting: lines(`
    {name} lies above the clouds on most mornings.
    {name} fills a gorge from wall to wall, and the river runs below the houses.
    {name} stands on the ledge that an avalanche left {2d10+30} years ago, and keeps a bell for the next one.
    {name} is the last place with a chimney before the snow begins.`),
  marshSetting: lines(`
    {name} floats: its houses are tied together, and are untied for quarrels and floods.
    {name} stands on the back of a long dry ridge, like a cat on a wall.
    {name} is drained by {2d6+5} windmills, and if they stop, it stops.
    {name} glows at night, from gas, from fungus, and from things that nobody has named.`),
  lakeSetting: lines(`
    {name} goes around its lake like a ring, with one gap that nobody will build on.
    {name} lies at a lake that empties once in a generation, overnight, and comes back.
    {name} climbs from the shore in steps, and each step has its own dialect.
    {name} began as a monastery on the water and has grown towards the land ever since.`),
  desertSetting: lines(`
    {name} is carved into a red cliff, one window above the other.
    {name} stands on a dry river bed, and everybody hopes the river does not remember.
    {name} lies in the shade of a fallen statue so large that one only sees the hand.
    {name} can only be found with a guide. The dunes have taken four roads already.`),

  coastTrade: lines(`
    Oysters, whalebone and weather reports
    Salvage from wrecks, no questions asked
    Dye from sea snails, and nets`),
  riverTrade: lines(`
    Freshwater pearls and ferry rights
    Millstones and everything that is ground between them
    Salted carp and river clay pipes`),
  hillsTrade: lines(`
    Chalk, herbs and a strong brandy
    Apples, cider and beehives
    Marble, and sculptors who never leave`),
  plainsTrade: lines(`
    Sunflower oil and work oxen
    Hides, saddles and the best farriers for miles
    Barley, straw hats and windmills`),
  forestTrade: lines(`
    Truffles, cork and hunting dogs
    Paper, birch syrup and arrows
    Amber found between roots, and the quarrels about it`),
  mountainsTrade: lines(`
    Marble, lead and eagle feathers
    Sulfur, hot springs and mountain cheese
    Clockwork, made during the long winters`),
  marshTrade: lines(`
    Leeches, willow baskets and cranberries
    Glowing moss, sold by the jar
    Salt from black pools, and silence`),
  lakeTrade: lines(`
    Crayfish, boats for hire and lake iron
    White sand for glass makers
    Water lilies for perfume, and swans for the rich`),
  desertTrade: lines(`
    Salt slabs, indigo and falcons
    Bones of old beasts, sold to scholars
    Incense, goat leather and the names of wells`),

  cityType: lines(`
    City of bridges
    City of two rulers
    University city
    City of canals
    City built inside an older one
    City that never finished its walls
    Gambling city
    City of exiles`),
  townType: lines(`
    Town of printers and quarrels
    Garrison town without a garrison
    Town of horse breeders
    Town of brewers
    Town that was meant to be a capital
    Free town
    Court town
    Town of glass blowers`),
  villageType: lines(`
    Fishing village
    Village of potters
    Village that moved
    Village at a ford
    Village of former soldiers
    Village of weavers
    Lonely village
    Village that belongs to a monastery`),
  portType: lines(`
    Free port
    Port of shipbuilders
    Whaling port
    Old port, half silted up
    Port for pilgrims
    Port that is open only in summer`),
  fortressType: lines(`
    Fortress at a pass
    Sea fortress
    Star-shaped fortress
    Prison fortress
    Fortress that changed sides
    Fortress of a knightly order`),
  campType: lines(`
    Hunters' camp
    Winter camp of wanderers
    Camp of road builders
    Army camp without an army
    Camp of treasure seekers
    Camp of pilgrims who got stuck`),
  underType: lines(`
    Underground town
    Town in a dead mine
    City in a cavern
    Town in the cellars of a lost city
    Settlement along an underground river
    Refuge below the ground`),
  wanderingType: lines(`
    Town on wagons
    Town of boats, tied together
    Town on the back of something very old
    Town that is taken down and put up again each season
    Sledge town
    Town of airships and balloons`),
  holyType: lines(`
    Place of pilgrimage
    Monastery town
    Town around a relic
    Town of a living saint
    Burial town of kings
    Oracle town`),
  ghostType: lines(`
    Half-abandoned town
    Town after the plague
    Town whose mine ran dry
    Town that was sold
    Town nobody came back to, except a few
    Former capital`),

  cityDefenses: lines(`
    Canals that can be flooded, {1d4+3} drawbridges and a watch that rows
    No walls at all. The city trusts in its treaties and its {2d4+2} thousand crossbows
    Old walls in the middle of the city, new walls around it, and nobody on either after midnight
    {2d6+8} towers, each paid for by a family that wants to have the tallest one`),
  townDefenses: lines(`
    A palisade, {2d10+10} guards and a cannon that has never been fired
    Houses built wall to wall, with the windows inward
    A river on one side, a hill on the other, and volunteers with good bows
    Watch fires on {1d4+2} hills, and a treaty with somebody stronger`),
  villageDefenses: lines(`
    Geese. They are better than one thinks
    A palisade on three sides. The fourth is under discussion
    An old soldier and everything that the soldier has taught the children
    A charm above every door, and a pitchfork behind it`),
  portDefenses: lines(`
    Fire ships, always ready, and a harbor master who wants to use them
    {1d4+1} towers with mirrors that blind helmsmen
    A breakwater, a garrison and a pact with the pirates`),
  fortressDefenses: lines(`
    Double walls, and between them {beasts}
    {2d6+10} catapults and enough grain for {1d4+1} years
    A single narrow bridge, and {3d6*30} people who have practiced defending it
    Tunnels from which one can fall on the back of every siege`),
  campDefenses: lines(`
    Dogs, tripwires and bad tempers
    A lookout in the tallest tree and {2d6+4} good shots
    A ditch, and stakes that are renewed every evening`),
  underDefenses: lines(`
    {1d4+1} stone doors that can only be opened from the inside
    Darkness. Whoever brings a light is seen first
    A passage so low that one has to enter on the knees
    Bridges over a chasm that can be dropped within a minute`),
  wanderingDefenses: lines(`
    It leaves. So far that has always worked
    Outriders in every direction, a day ahead
    The wagons or boats close into a ring at a signal
    {2d10+15} archers and a beast that frightens horses`),
  holyDefenses: lines(`
    Nobody dares. That is the whole defense
    Armed monks, {2d10+20} of them, friendly and very well trained
    A wall for show and an order of knights for the rest
    A curse on whoever draws blood here. It has been tested`),
  ghostDefenses: lines(`
    Walls for ten times as many people, and {2d6+3} guards for all of them
    Its bad reputation
    Barricaded streets around the few that are lived in
    Gates that are rusted open`),

  cityLook: lines(`
    It has burned down {1d4+1} times, and each time it came back with wider streets and narrower minds. {crowd}
    Gardens hang from its roofs, and below them it is always a little damp and green. {crowd}
    The old families live uphill, the new ones downhill, and the stairs between them are always full. {crowd}
    At noon a cannon is fired, at midnight a bell rings, and in between nobody agrees on the time. {crowd}
    Bridges connect the upper floors, and some people have not touched the ground for years. {crowd}
    Each street belongs to a trade, and one can find the way by smell. {crowd}`),
  crowd: lines(`
    Every third door is a tavern, and every fourth a temple.
    Letters are written for a copper on every corner, and read aloud for two.
    Players, preachers and pickpockets share the same steps, in shifts.
    The cats are fat, the landlords are fatter, and both own the night.
    Everybody has a cousin who can get it cheaper.
    People argue on balconies, and passers-by take sides.
    One can buy anything here, apart from a quiet room.
    Students sing, apprentices fight, and the watch arrives after both.`),
  townLook: lines(`
    Its houses are narrow and tall, since once there was a tax on width.
    A river of geese, sheep or schoolchildren blocks the main street at every hour.
    Every house has a bench in front of it, and every bench has an opinion.
    The roofs are of {blue|green|red} tiles, and seen from the hill it looks like a spilled toy box.
    Half of its shops sell the same thing, and all claim to have been the first.
    A tower without a door stands on the square. Children say they know who lives in it.
    Paintings cover its walls and tell its history, apart from one that was painted over.
    The streets are named after the people who died in them.`),
  villageLook: lines(`
    The well, the smithy and the gossip are all in the same place.
    Bread is baked together once a week, and quarrels are saved up for that day.
    Every house has a stork's nest, and the one without has a story.
    There is one street, one dog that belongs to everybody, and {1d4+1} families that do not greet each other.
    The fields are neat, the fences are straight, and nobody can say who mends them.
    All roofs point in the same direction, and there are no windows on that side.
    Scarecrows stand in its gardens, and are given new clothes before the children are.
    Strings of shells, bones or bells hang between the houses and are never silent.`),
  campLook: lines(`
    There are {2d6+6} fires, one cook and no secrets.
    The best tent is the tavern. The second best is the chapel, and it used to be the tavern.
    Paths of planks lead everywhere, apart from the one place where nobody goes.
    Washing lines and prayer flags hang side by side.`),
  fortressLook: lines(`
    Crows live in the upper towers, and it is said that they count the garrison.
    Everything is swept, oiled and ready, and has been for {2d10+20} years.
    Names are scratched into the stones, those of the besieged inside and those of the besiegers outside.
    The kitchens alone are as large as a village. So is the prison.`),
  portLook: lines(`
    The harbor speaks {2d4+3} languages and swears in all of them.
    Houses are made of ships' planks, and some of them still creak as if at sea.
    Lanterns hang in every window on the harbor, one for each ship that is late.
    The fish market begins at four in the morning and ends with a fight at nine.`),
  underLook: lines(`
    Light comes from mushrooms, mirrors and a single shaft where people queue for the sun.
    Every sound comes back, so people speak softly and never insult anybody.
    Streets are told apart by the feel of the handrail.
    The ceiling is painted with stars. They are not the stars that one sees above.
    Houses are cut into the walls, and the rich live where the water does not drip.`),
  wanderingLook: lines(`
    Chimneys smoke while it moves, and children do their lessons on the step.
    Each family has its fixed place in the line, and wars have been fought about it.
    Where it stops a market stands within an hour, and where it leaves nothing remains but a ring in the grass.
    Gardens grow on its roofs, and hens travel first class.`),
  holyLook: lines(`
    Bells ring for {1d6+5} different reasons, and the locals can tell them apart in their sleep.
    Sellers of candles, souvenirs and forgiveness line the road for the last mile.
    Pilgrims walk the streets barefoot and in circles, always to the left.
    It is quiet. Even the smiths have agreed on certain hours.`),
  ghostLook: lines(`
    Curtains still hang in the empty houses, and now and then one of them is clean.
    Grass grows on the market square, and {2d10+8} chimneys still smoke.
    Each evening somebody lights all the lanterns, also in the streets where nobody lives.
    The statue in the middle has a new coat of paint. Everything else has not.`),

  cityRule: lines(`
    {ruler} signs the laws. Who writes them is a question for late evenings.
    Each quarter elects a speaker, the speakers elect {ruler}, and then the real bargaining begins.
    {ruler} came to power after three others fell down the same stairs.
    The city belongs to a bank, and {ruler} is allowed to run it.`),
  townRule: lines(`
    {ruler} knows everybody by name, and everybody's debts by heart.
    {ruler} rules for an absent lord who has not answered a letter in {1d10+3} years.
    There are two town halls and two councils. {ruler} leads the one with the seal.
    {ruler} holds court on the market, standing, so that it goes quickly.
    The office is drawn by lot. {ruler} has drawn it four times in a row.`),
  villageRule: lines(`
    {ruler} has the only horse, the only books and therefore the last word.
    Nobody rules here, people say, and then look at {ruler}.
    {ruler} took the job for one winter, {2d6+5} years ago.
    Everything is decided at the well, by the women and men who get up first. {ruler} then announces it.`),
  portRule: lines(`
    {ruler} controls the lighthouse, and turns it off for those who do not pay.
    {ruler} was a pirate once, and everybody sleeps better for it.
    Three trading houses rent the harbor, and {ruler} is what they could agree on.`),
  fortressRule: lines(`
    {ruler} obeys a crown that has not sent pay for {1d6+2} years.
    Military law applies to everybody, also to the baker. {ruler} makes exceptions on feast days.
    {ruler} has never lost a fight, and never won an argument with the cook.`),
  campRule: lines(`
    {ruler} found the place, and that still counts.
    There is a vote on everything, and {ruler} counts the hands.
    {ruler} leads as long as the food lasts.`),
  underRule: lines(`
    {ruler} decides who may go up, and when.
    {ruler} keeps the lamps, and darkness is the only punishment here.
    The oldest families own the air shafts. {ruler} has to ask them for everything.`),
  wanderingRule: lines(`
    {ruler} chooses the way. Whoever disagrees may stay behind, and some have.
    {ruler} is the only one who can read the old route, or says so.
    There are no laws for longer than one stop. {ruler} announces the new ones on arrival.`),
  holyRule: lines(`
    {ruler} speaks softly and is obeyed at once.
    The town belongs to the god. {ruler} only looks after the income.
    {ruler} interprets the signs, and lately they have been very practical.`),
  ghostRule: lines(`
    {ruler} still holds all the offices: mayor, judge, gravedigger and band.
    {ruler} stayed when the others left, and would like to know why.
    {ruler} rules over more houses than people, and rents them out to whoever does not ask.`),

  lawHere: lines(`
    Whoever whistles after dark pays a fine, and nobody will say why.
    Nobody may be refused water.
    Every stranger needs a local who answers for them.
    Oaths are sworn on {a smallThing} that hangs in the town hall.
    Masks are forbidden, apart from one week in which faces are.
    Theft is punished by wearing a sign. The signs are very detailed.
    Horses have the right of way, then carts, then the rich.
    Gambling is forbidden and taxed.
    Lying to the watch is a crime. Keeping quiet is an art.
    Each house must keep a bucket of sand, a rope and one spare bed.
    Duels are allowed on {Mondays|Thursdays}, before breakfast.
    Nobody may own a map of the town. The watch has all of them.
    The name of the last ruler must not be spoken.
    Bells may only be rung for fire, war and weddings.
    Strangers must leave by the gate through which they came.`),
  mood: lines(`
    People speak quickly, eat slowly and take bets on the weather.
    People are friendly to strangers and terrible to neighbors.
    People are tired of war stories, and have nothing else to tell.
    People have learned not to look up when horses come through the street.
    People dress well, even for the fields.
    People are waiting for something, and get quiet when asked what.
    People have money for the first time in years, and do not trust it.
    People joke about everything apart from {trouble2}.
    People live for the next festival and recover from the last.
    People are polite, in a way that makes one check the purse.
    People stick together: who insults one of them drinks alone.
    People have divided into two camps about {trouble2}, and families eat in shifts.
    People talk to visitors as if they had been expected.
    People work hard, go to bed early and have remarkable nightmares.`),
  trouble2: lines(`
    the new priest
    the missing children
    the color of the water
    the price of salt
    the wedding at the big house
    the stranger who buys old bones
    what the miller saw
    the second bell
    the fire last month
    the letter from the capital
    the birds
    the locked tower`),

  trouble: lines(`
    {Society} has lent money to half of the town, and now asks for favors instead.
    Since the new bridge was opened, somebody falls from it every month, always on the same day.
    The river brings shoes, dozens of them, all of them left ones.
    Two people claim the same inheritance. One of them has been buried already.
    The well has been sealed by order of {official}, and water is sold by the cup.
    Counterfeit coins are everywhere, and they contain more silver than the real ones.
    A statue has been found that looks exactly like somebody who was born last year.
    The watch has not been paid for {1d4+2} months, and has begun to pay itself.
    Somebody paints {a sign} on doors. So far nothing has happened to those who live there. So far.
    The harvest is excellent. It was sown by nobody.
    {person} came back from the dead on market day, with a good appetite and no memory.
    The bell rings by itself before each death, and last night it rang {2d6+2} times.
    The bridge toll has tripled, because something below the bridge demands its share.
    A traveling circus has camped outside the walls, and the animals are afraid of the audience.
    Half of the council has the same handwriting lately.
    An army is camped two valleys away. Both sides have asked the town for bread.
    All clocks stopped at the same moment, apart from the broken one.
    The young people leave by night, one after the other, with lanterns, singing.
    {Known} is expected next week, and there is something that has to be hidden by then.
    The mine has broken through into a cellar that is older than the mountain, as the miners put it.
    A murder was seen by forty people, and each describes another murderer.
    The bread makes people tell the truth. The baker has fled.
    A family has moved into the haunted house, and it is the ghost that complains.
    The old border runs through the middle of the market, as a clerk has found out, and both lands send tax collectors.
    The trees are coming closer. Slowly, but somebody has measured it.
    The judge has vanished and left {2d6+4} sealed verdicts. One has already come true.
    Someone buys up all the {candles|salt|mirrors|rope}, and pays double.
    The prisoners in the tower sing at night, and the guards have begun to join in.
    Everybody who signed the peace {2d10+5} years ago dies in the order of the signatures.
    A sickness makes people forget faces. They are very polite about it.
    The temple has a new relic, and since then all wounds heal badly.
    Smugglers and customs officers have fallen in love, and now nothing works any more.
    L| Two bakers are at war, and nobody dares to eat either bread in public.
    L| The goat that was elected as a joke {1d4+1} years ago refuses to step down, and rules rather well.
    L| A play about the council has opened, and the council has arrested the man who played the donkey.
    L| A prize pumpkin was stolen, and the town is ready to fight for it.
    D| The orphanage has no more orphans, and nobody has adopted any.
    D| Something wears the voices of the missing, and calls from the cornfield.
    D| The new graves are empty by morning, and the butcher is doing well.
    D| The healers let the poor die first, and sell what is left.
    M| Every evening one street is there that is not there by day, and people have begun to live in it.
    M| The moon stood still for an hour. Since then no child has been born here.
    M| Everybody here dreams of {person}, who arrived this morning.
    H| The dam is breaking, and there are boats for only half of the people.
    H| A tyrant's men come for {2d6} hostages, and the town has decided to say no.`),

  sightCity: lines(`
    **The Stair of {virtue}**, {3d6*20} steps long, which the condemned climb and the newly married run down
    **The Clock House**, whose figures act out a murder every noon, and not always the same one
    **The Exchange**, where ships, debts and harvests are sold that do not exist yet
    **The {Color} Baths**, where treaties are made, since nobody can hide a knife there
    **The Street of Masks**, where everybody has to wear one and nobody asks for names
    **The House of {virtue}**, a prison whose cells are rented to those who seek peace
    **The Observatory**, whose telescope points at the ground these days
    **{person}'s Theater**, which burned down {1d4+2} times, always during the same play
    **The Old Harbor Gate**, far from any water, with fresh barnacles on it
    **The Museum of Lost Things**, where one may take back one's own, if one can prove it
    **The Bell Foundry**, silent since its last bell was sent back
    **The Gallery of Rulers**, with one frame that has already been hung for the next
    **The Animal Court**, where beasts are tried, and sometimes win
    **The Night School**, attended by students of whom nobody casts a shadow, according to the caretaker
    **The Wall of Letters**, where people leave messages for the dead and now and then get an answer
    **The Spice Bridge**, which one can find blindfolded`),
  sightTown: lines(`
    **The Hanging Oak**, under which people now celebrate weddings
    **The Mill of {lastName}**, whose wheel turns against the current
    **The Smithy at the Gate**, where swords are mended in exchange for the story of how they broke
    **The Town Hall**, with a throne in it that is kept covered
    **The Old School**, closed since the day on which all pupils gave the same wrong answer
    **{inn}**, where the guests of {1d6+10} years have left one shoe each
    **The Pillory**, which is well kept and seldom empty
    **The Apothecary**, whose cellar is larger than the house
    **The Wash House**, where every secret of the town is known by noon
    **The Toll House**, in which a family of {2d4+5} lives and nobody pays
    **The Stone Garden**, whose stones are turned around every night
    **The House of {person}**, with no door to the street
    **The Dovecote**, which gets letters from places that no longer exist
    **The Market Cross**, on which bargains are sworn and broken
    **The Little Theater**, run by children, and surprisingly cruel
    **The Cider Press**, in use for only one night a year, and then by nobody one knows`),
  sightVillage: lines(`
    **The Smoke House**, which also serves as the prison
    **The Flat Stone**, on which oaths are sworn, and rain never stays
    **The Burned Barn**, never rebuilt, and never spoken of
    **The Tree of Ribbons**, one for each child, and some of them are black
    **{person}'s Hut**, where one gets remedies, advice and insults
    **The Ford**, with stepping stones, one more than last year
    **The Old Wagon**, in which a stranger lived for a winter and left behind all the books
    **The Long Table**, at which everybody eats on feast days, outdoors, in any weather
    **The Empty Cottage**, heated every night by the neighbors, as they always have
    **The Beehives**, which are told about every birth and every death
    **The Pond**, without fish, without frogs, and without a bottom, as the children say
    **The Lookout**, from which one sees three lands and the weather of tomorrow`),

  // ---- more buildings ----
  tavernLook: lines(`
    The ceiling is covered with {coins|spoons|keys|boots}, and every one has a story, and the stories get longer.
    The best table is always reserved for somebody who has not come in {2d10+5} years.
    It was a chapel once, and people still lower their voices near the bar.
    The floor slopes, so that mugs slide slowly towards {owner}.
    {beast} trophies hang on all the walls, and all of them look surprised.
    A tree grows through the middle of the room, and the guests are not allowed to water it with beer.
    There is music every night, and it is free, and it is clear why.
    The fire burns green on certain evenings. {owner} says it is the wood.
    The house is tiny outside. Inside there is always one more room.
    Notices cover a whole wall: work, warnings, marriage offers and one poem that gets a new verse each week.
    The rooms are named after virtues. “Patience” has the draft.
    {owner} writes the menu by heart and the bill by mood.`),
  dish: lines(`
    Barley stew with one surprise in it
    Pickled herring on toast
    Roast chestnuts and lard
    Rabbit in mustard
    Onion tart
    Pea soup that holds the spoon upright
    Stuffed cabbage
    Dumplings as large as fists
    Grilled river crabs
    Lamb shank with plums
    Fried cheese with berries
    Cold pie, filling unknown
    Snails in butter
    Pumpkin baked in ashes
    Boiled beef and horseradish
    Flat bread with seeds and oil
    Spiced beans with egg
    Venison that is surely venison
    Sweet rice with saffron
    Apple cake, still warm
    Leek soup, {owner}'s own recipe
    Trout baked in clay
    Black pudding with pears
    Honey cake, hard as a roof tile`),
  drink: lines(`
    Pale ale with a taste of hay
    Birch wine
    Smoked beer
    Hot milk with brandy
    Elderberry wine
    Spiced cider
    Juniper spirit
    A red wine that has traveled badly
    Ginger beer
    Honey liqueur
    Black tea with butter
    Goat milk
    Cherry brandy
    Something blue
    A bitter “for the stomach”
    Rye spirit, two fingers
    Pear wine
    The house beer, which is called “{a beast}'s breath”`),
  tavernGuests: lines(`
    - {person}, celebrating something and crying a little
    - {person}, who sells places in a queue that does not exist yet
    - {person}, drawing everybody in the room, and one person who is not there
    - {person}, hired to watch somebody, and bad at it
    - {person}, whose dog orders for both of them
    - {person}, a deserter in very new clothes
    - {person}, waiting for a coach that was discontinued years ago
    - {person}, who knows a way into {a ruinPlace} and is looking for strong backs
    - {person}, writing a farewell letter, now on page {1d8+6}
    - {person}, who has won all evening and would like to leave alive
    - {person}, on the way to a wedding, unsure whether as guest or groom
    - {person}, with a cage under the table, covered with a cloth
    - {person}, who claims to be {Known} in disguise
    - {person}, a tax collector, sitting very much alone
    - {person}, arm wrestling for the right to tell the next story
    - {person}, who recognizes one of the party and hides behind the menu
    - {person}, a widow or widower for the {1d4+2}th time, and in search of company
    - {person}, a priest drinking away the contents of the collection box
    - {person}, asking everybody the way to {Town}, and not liking the answer
    - {person}, in full armor, eating soup`),

  shopSells: lines(`
    Lamps, lenses and spectacles
    Rope, nails and everything for the roof
    Toys, some of which were made by children
    Poisons, for rats, as is stressed
    Dried meat, hard bread and advice for travellers
    Birds that sing, and birds that speak
    Wedding dresses and funeral clothes, for rent
    Seeds from places nobody has heard of
    Tattoos and ointments
    Tea, tobacco and news
    Stuffed animals, and one that only looks it
    Hats
    Keys without locks
    Wine, by the glass, the bottle or the secret
    Glass eyes, wooden hands and good teeth
    Signs, seals and false papers, if one asks nicely
    Kites, flags and fireworks
    Old armor, hardly pierced`),
  shopLook: lines(`
    A bell rings when one enters, and another, deeper one, when one lies.
    The shelves go up to a ceiling that cannot be seen from below.
    {owner} sits behind a grille and pushes everything through a slot.
    The shop moves house every month, and the regulars always find it.
    Every object has a label with the name of its last owner and the word “sorry”.
    The best pieces are not for sale, and {owner} is happy to talk about them.
    Children are paid here to touch things.
    It smells of cinnamon and burned hair.
    {owner} takes payment in coins, in stories, or in both if they are bad.
    There are two doors. By one of them everything costs less.`),
  shopWares: lines(`
    - {wonderSmall}, {3d6*5} gold, “not for you, I think”
    - {wonderSmall}, in exchange for an honest answer
    - {a smallThing}, {2d6} silver, {owner} would like to see it gone
    - A sealed box, {2d6} gold. What is in it is not known and not refunded
    - {a smallThing}, {1d6} silver, “belonged to {Known}”
    - Half of a pair. The other half is in {Town}, {1d6} gold
    - A bargain of the day: {trade}, slightly damp`),

  templeLook: lines(`
    {owner} keeps bees in the bell tower, and the whole building hums.
    The steps are worn by knees, and the floor by dancing.
    Mosaics tell the story of the god, with one scene scratched out.
    It was built on top of an older temple, and that one still gets flowers.
    Sunlight enters through one single hole, and where it falls people leave their worries on slips of paper.
    There is an echo that finishes prayers.
    Cats sleep on the altar, and that is taken as approval.
    Its doors have no lock. Something has been stolen once. It came back on foot, as they say.
    It smells of oranges, wax and wet wool.`),
  templeCustom: lines(`
    Visitors wash the hands of the person behind them.
    Nobody turns the back to the altar. People leave it slowly and bump into each other.
    Each guest must ring the small bell, and wait for the large one to answer.
    Bread is broken here, and the larger half is given away.
    Laughing is allowed, and considered lucky.
    Sins are knotted into a rope, and the rope is {3d10+50} steps long.
    Newborn children are weighed against salt, and the salt is given to the poor.
    One brings a lie, tells it to the statue, and has to live without it from then on.`),

  builder: lines(`
    a merchant who wanted to buy off death
    monks who had taken an oath never to leave
    an empire of which only the roads are left
    a people without a written language, and with very large hands
    two brothers who never spoke to each other, as the stairs show
    the losers of a war, as their last place
    somebody who loved somebody very much
    an order of astronomers
    miners who found something, and built around it
    a tyrant, for those who were not grateful
    nobody, if one believes the records
    a school for gifted and dangerous children
    a mad king, to one single plan, in {2d10+10} years`),
  ruinLook: lines(`
    Moss covers everything, apart from one clean path through the middle.
    There are beds for {2d10*10} people, and all of them are made.
    Half of it slid into the valley, and one can see the rooms like in a doll's house.
    The walls are scratched up to the height of a tall person. Then up to twice that.
    Birds fly around it, never over it.
    Somebody has started to repair it, badly, and at night.
    The mosaic on the floor shows the land as it is today.
    Wind goes through it and makes a tone that stays in the ears for days.
    Everything of metal has been taken, down to the last nail, apart from one bell.
    Snow does not lie here, and neither do dogs.
    Its gate is intact, and locked, with no wall on either side of it.`),
  dweller: lines(`
    a family of refugees, and the thing that protects them
    smugglers, who have trained {beasts}
    a knight who swore to guard it and has forgotten why
    {beasts}, very well fed
    a scholar with {1d4+1} assistants, one fewer than last week
    deserters from both sides, in an uneasy peace
    something that repeats what one says, always one room further on
    children who ran away, and have their own laws by now
    a creature that was chained here, and holds the chain in its hand
    squatters, a still, and a ghost who complains about both
    an old couple who rent out rooms and do not seem to know that it is a ruin
    {Society}, who use it for meetings and hate visitors
    stone guards that move only when nobody is looking
    an injured {beast} of unusual size, and the one who feeds it`),
  treasure: lines(`
    a library, damp but alive, with one book chained to the wall
    the crown jewels of a land that nobody can find
    {wonderSmall}, still in the hand of the last one who looked for it
    a wine cellar, {2d6*10} bottles, two of them poisoned
    a mirror that shows the builder
    {2d6*20} gold, and a list of whom it belongs to
    a healing spring, no larger than a bowl
    the true history of {Town}, carved into stone
    a sleeping person in strange old clothes
    the other half of {a wonder}
    tools of silver for work that nobody knows any more
    an unfinished portrait of one of the party
    a seed that is still warm
    {a smallThing}, for which somebody in town would give everything`),
  trap: lines(`
    The corridor gets narrower with every step, and wider only for those who walk backwards.
    The chest is real. The room is the trap.
    A bridge bears everything but metal.
    Dust that puts people to sleep, for an hour or for a winter.
    Statues hold out their hands. Whoever gives nothing will not find the door again.
    Water rises as long as somebody speaks.
    The floor is an eggshell of stone above a very deep cellar.
    Ropes, bells and {beasts} that have learned what the bells mean.
    A lever with the word “no” above it. It is meant honestly.
    The ceiling comes down slowly, and stops for anybody who kneels.
    Each torch that is lit puts out another one somewhere behind.
    Two identical keys. One opens the lock, the other closes all the rest.
    A voice asks for help from behind a wall. It is the wall.
    The stairs count: after the {2d6+6}th step they begin again.`),
  level: lines(`
    - **The library**, whose books were all written by the same hand
    - **The nursery**, with {1d4+2} cradles, and one of them rocks
    - **The bath**, whose water is warm and as still as glass
    - **The hall of masks**, one of which has been taken down recently
    - **The storeroom**, full of bread, fresh
    - **The cells**, which can be locked from the inside only
    - **The garden below ground**, white as bone, and growing
    - **The court**, where stone judges sit, with one seat free
    - **The bridge hall**, with {1d4+2} bridges and one way across
    - **The workshop**, in which something has been left half finished, and it breathes
    - **The dining hall**, laid for a feast {2d10*10} years ago
    - **The map room**, whose floor shows this place, with small moving lights
    - **The echo chamber**, where one can hear the last talk that was held here
    - **The ossuary**, in which everything is sorted by size
    - **The mirror passage**, in which one of the reflections is late
    - **The treasury**, open, empty, and with a note of apology
    - **The stable**, with hoof prints on the ceiling
    - **The shrine**, in front of which somebody has left {a smallThing} today
    - **The cold room**, where breath freezes and candles burn blue
    - **The false exit**, painted so well that there are marks of foreheads on it`),

  castleLook: lines(`
    It was built for a siege that never came, and people are almost disappointed.
    It stands on an island of rock, and the drawbridge is let down twice a day.
    Peacocks walk on the walls. Behind them there is no lack of crossbows.
    One wing is a ruin, one is a building site, and in the third {owner} holds feasts.
    Every room has a name, and the servants refuse to enter “Aunt”.
    Ivy holds it together, as the builder says, who has not been paid.
    The great hall could seat {2d6*50}, and {owner} eats there alone.
    It is heated by hot springs, so the walls sweat and the roses bloom in winter.`),
  castleSecret: lines(`
    The real {owner} is in the east tower. The one at the table is paid by the month.
    There is a second set of stairs inside the walls, and somebody uses it.
    The well in the yard is no well, and it was not dug from above.
    The family portraits have been repainted to hide whom they all resemble.
    The heir was exchanged, and both children know it.
    A guest arrived {2d10+20} years ago and has never left, or aged.
    The castle has been sold. {owner} has not told anybody.
    The gallows in the yard are a door.
    {Society} holds its meetings in the cellar, and {owner} only brings the wine.
    One has to feed the tower. {owner} says it as if it were about a cat.`),

  towerLook: lines(`
    It has no door at ground level, and the basket comes down only for those who are expected.
    Its windows show other weather than outside.
    Lightning strikes it every night, also when the sky is clear.
    It is {2d4+4} floors high from outside. {owner} uses {2d4+10} of them.
    It leans, and every month in a different direction.
    Plants climb up on it that cannot grow in this land.`),
  towerLife: lines(`
    An apprentice opens, apologizes, and asks whether it is still spring.
    Broken experiments live in the yard, and are fed on Fridays.
    People bring their cursed things here, and {owner} takes them without asking.
    One floor has been closed since somebody in there started knocking.
    The stairs know visitors by their step, and some steps are missing for a reason.`),
  libraryLook: lines(`
    The shelves are on rails, and now and then a whole aisle moves without being pushed.
    It was built around a tree from which the first book was made.
    There is a reading room for every kind of silence.
    Owls keep the mice away, and the ladders are older than the house.
    It smells of leather, dust and, near the end of the letter P, of smoke.`),
  libraryLife: lines(`
    Books are lent in exchange for a book, or a memory that is written down at the desk.
    One reader has sat at the same table for {1d10+5} years, and is thought to be nearly done.
    Catalog and shelves do not agree, and {owner} takes the side of the shelves.
    A shelf with books that have not been written yet is kept under a cloth.
    Students copy by candlelight, and now and then a sentence comes out different in every copy.`),
  bathhouseLook: lines(`
    Steam fills blue-tiled halls, and voices come out of it long before the faces.
    A hot spring feeds {1d4+2} pools, each of another color.
    It is a palace of marble, with a cellar full of furnaces and people who never see the marble.
    It stands half in the river, and in winter guests jump from the steam into the ice.`),
  bathhouseLife: lines(`
    Rank is left at the door with the clothes, which is why everybody speaks here.
    Those who wash backs know more than any spy, and charge accordingly.
    One pool is said to take away sorrows. People come out of it very calm and a little stupid.
    Women and men have alternating days, and the council has its own hour, in the dark.
    A very old guest lies in the hottest pool and has not been seen to get out.`),
  theaterLook: lines(`
    Gold leaf is peeling off the balconies, and the best seats are behind a pillar.
    It is a round building of wood, open to the sky, and the audience is part of every play.
    The curtain is older than the house, and nobody knows what the picture on it shows.
    It was a slaughterhouse once, and it has excellent acoustics.`),
  theaterLife: lines(`
    Tonight they play “{inn}”, a comedy in which {1d4+2} people die.
    The leading role is played by somebody else every evening, without anybody having been told.
    One box is always paid for and always empty.
    The censor sits in the first row and has begun to hum along.
    The ghost of an old actor corrects everybody, and is usually right.`),
  graveyardLook: lines(`
    The graves are arranged like streets, with numbers, and the rich have a view.
    Trees grow on it, one for each grave, and there are two in some places.
    It lies inside the walls, since the dead were considered good defenders.
    The stones are blank. Names are handed on by word of mouth, from keeper to keeper.`),
  graveyardLife: lines(`
    Once a year families picnic here and set a plate for everybody.
    Lanterns are lit on certain graves, and {owner} does not know by whom.
    A grave has been dug for which there is nobody yet. {owner} was paid in advance.
    The oldest corner is fenced in, and the fence is mended from the inside.
    Mourners can be hired by the hour. The best of them, {person}, really weeps.`),
  shipLook: lines(`
    She is old, fast and painted {black|green|red}, with sails that have been mended in every color.
    She was built for war and now carries {trade}.
    Her figurehead has its eyes closed. The crew says that this is for the best.
    She has {1d3+1} masts, {2d10+14} sailors and {1d6+1} cats, and is run by the cats.
    She creaks in two tones, and old sailors can tell the weather by the second one.`),
  shipLife: lines(`
    Everybody on board has one free wish after ten years. Nobody has used it so far.
    There is a passenger in cabin four whom only the cook has seen.
    The course is known to {owner} and to the helmsman, and they do not agree.
    The crew sings while working, and stops at one certain place of the sea.
    Something is towed behind her at night, on a very long rope.`),
  estateLook: lines(`
    An avenue of {2d10*10} poplars leads to the house, and not one of them is straight.
    The barns are larger than the house, the house is larger than the income.
    It lies in a hollow, always a little warmer and quieter than the land around it.
    Dogs, children and laundry fill the yard, and a tower of an older house stands in the middle.`),
  estateLife: lines(`
    Farmhands come for the harvest and some have never left.
    The wine of one certain slope is not sold, not served and not explained.
    Every evening a place is laid for the first owner.
    The animals are remarkably clever, and the neighbors remarkably silent.
    {owner} experiments with new plants. One of them has to be tied up.`),
  arenaLook: lines(`
    Sand covers the floor, and below it there is more iron than one would like to know.
    It is a pit with benches, and it is full by noon.
    The stands hold {2d10*100} people, and the roof belongs to those who cannot pay.
    Trophies of famous fighters hang above the gate, including some of the fighters.`),
  arenaLife: lines(`
    {person} has won {2d10+10} fights in a row and would love to lose one.
    Debts can be fought off here. The rate is posted at the door.
    On holy days there are only poets in the arena, and the audience is no kinder.
    Bets are taken on everything, also on visitors.
    The beasts below have begun to help each other.`),
  placeSecret: lines(`
    {owner} is not the owner. The owner is tied up with other matters, literally.
    There is a room behind the room, and {Society} pays the rent for it.
    Everything that is lost in {Town} turns up here, in a chest, with dates.
    The cellar is connected with {a ruinPlace}.
    Somebody died here, and {owner} still talks to them in the evening.
    The place burned down {2d10+10} years ago. Most guests do not know that.
    {owner} keeps a list of visitors and sells it each month to {official}.
    A fugitive lives under the roof, and is the real reason for the good cooking.
    The deed to the land is false, and {person} has the true one.
    Once a month everything closes, and one hears chains and laughter.
    {a wonder} lies here, and has been used as a doorstop for years.
    {owner} has never left the place. {They} cannot.
    The accounts have two columns, and the second one counts people.
    A door in the cellar is walled up. {owner} pays somebody to check it every night.
    The prices are so low because something else is taken from the guests, and they do not notice.
    {owner} won it in a game and is waiting for the loser to return.`),

  towerName: lines(`
    {lastName}'s Tower
    The {Color} Needle
    The Tower of {virtue}
    The Tower without Stairs
    The Lightning House
    The {beast} Tower`),
  libraryName: lines(`
    The {lastName} Library
    The Library of {Town}
    The House of Unread Books
    The Archive of {virtue}
    The {Color} Reading Room`),
  bathhouseName: lines(`
    The {Color} Spring
    The Baths of {lastName}
    The House of Steam
    The Laughing Water
    The Baths of {Town}`),
  theaterName: lines(`
    The {Color} Curtain
    The {beast} Theater
    The House of a Thousand Faces
    The {lastName} Stage
    The Lantern Theater
    The Broken Mask`),
  graveyardName: lines(`
    The Field of {virtue}
    The Old Graveyard of {Town}
    The Garden of Names
    The Quiet Quarter
    The {Color} Graves`),
  shipName: lines(`
    The {Color} {beast}
    The {virtue}
    The Widow of {Town}
    The {firstName}
    The Late Arrival
    The Seventh Wave
    The Daughter of {God}
    The Salt and {virtue}
    The Honest Mistake`),
  estateName: lines(`
    {lastName} Farm
    {lastName} Hall
    The Estate of {Town}
    The {Color} Orchard
    The Hollow
    {beast} Acre`),
  arenaName: lines(`
    The Arena of {Town}
    The Pit
    The Ring of {virtue}
    The {Color} Sands
    {lastName}'s Yard`),
  innName: lines(`
    The {Color} {smallThing}
    The {beast}'s {Supper|Secret|Elbow|Wedding|Tail}
    The Drunken {Saint|Goose|Admiral|Bishop|Mapmaker}
    The {virtue} and {virtue}
    The Empty {Cradle|Purse|Saddle|Throne}
    The Two {beastsOf}
    The Second {Breakfast|Chance|Moon|Wife}
    The {Hanged|Polite|Lucky|Honest|Forgotten} {Miller|Ferryman|Duke|Widow|Thief}
    The {beast} in the {Well|Attic|Moon|Bath}
    {lastName}'s Rest
    The {Salty|Singing|Limping|Golden-Eyed|Blind} {beast}
    The Kettle and {smallThing}
    The Old {Anchor|Gallows|Bridge|Oven|Toll House}
    The End of the {Road|Rope|World|Song}
    The Bed of {virtue}
    The {Broken|Silver|Borrowed|Last} {Wheel|Crown|Spoon|Lute}`),
  shopName: lines(`
    {lastName} and Nephew
    {firstName}'s {virtue}
    The {beast} and Feather
    Nothing but the Best
    The Left Shoe
    {firstName} Knows
    The {Color} Counter
    Almost New
    The House of {lastName}`),
  templeName: lines(`
    The Temple of {God}
    The {Color} Temple
    The Shrine at the Crossroads
    The Chapel of the Last Light
    The House of {virtue}
    The Shrine of the {beast}`),
  ruinName: lines(`
    {lastName}'s Mistake
    The Headless Tower
    The Old Baths of {Town}
    The Unfinished Palace
    The Fallen Bridge
    The Hall of a Hundred Doors
    The {beast} Stones
    The Ash House`),
  dungeonName: lines(`
    The Undervault of {lastName}
    The Stairs of {virtue}
    The Cellars of {Town}
    The {beast}'s Maze
    The Well of {virtue}
    The Forgotten Prison
    The Lower Gallery
    The House below the House`),
  castleName: lines(`
    {lastName} Keep
    Castle {virtue}
    The {beast}'s Seat
    Castle {Color}
    {lastName} Rock`),
} satisfies Record<string, string[]>;
