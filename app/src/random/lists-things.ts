// Organizations, gods, objects and quests, and small words that all pages use.
import { lines } from "./write";

export const THINGS = {
  // ---- for the table, one at a time ----
  loot: lines(`
    {3d6} copper, {1d8} silver and half of a theater ticket
    {2d6} silver in a sock
    {2d8*5} gold, all of it new, all of it with the same date
    {wonderSmall}
    {wonderSmall}
    {wonderSmall}
    {a smallThing}, wrapped in a page of an old diary
    {a smallThing} with a name on it: {person}
    A key with a number, {1d100}
    A map of a house, with one room marked in red
    A letter that was never sent. It is addressed to {person}
    A purse of {2d10} gold that belongs to somebody in the next town
    A bottle of good wine, already poisoned
    Dried meat, a whetstone and a love poem in clumsy letters
    Three rings, one of them {silver|gold|bone}, {1d6*10} gold together
    A list of names. {person} is crossed out
    A gem the size of a {pea|cherry|walnut}, {1d6*25} gold to the right buyer
    A seal of {a society}
    {1d4+1} healing potions, of which one is only red water
    A dagger with {a sign} on the handle, {2d6} gold
    A debt note: {person} owes {3d6*10} gold
    A tooth. Whose tooth, nobody wants to know
    A small idol of {a beast}, strangely warm
    A very good hat`),
  road: lines(`
    A cart has lost a wheel. {person} asks for help and hides what is under the blanket.
    The bridge is gone. It was there yesterday, say those who wait.
    {person} sells pies, in the middle of nowhere, and they are still hot.
    {1d4+2} robbers ask for a toll, and are so polite that it hurts.
    A funeral passes by. The coffin is empty, and everybody knows it.
    {beasts} follow at a distance and do not attack.
    A signpost points the same name in two directions.
    Rain, {1d4+1} hours of it, and the only shelter is {a ruinPlace}.
    A riderless horse comes towards the party, with a full saddlebag.
    A child sits beside the road and says that its parents will be back soon. The grass around it has not been walked on.
    {person} travels the same way and talks. And talks.
    Soldiers look for somebody whose description fits one of the party.
    An inn that is on no map. The beds are excellent, and the calendar on the wall is wrong by {2d10+10} years.
    Fresh graves, {1d6+3} of them, and one is open.
    Two travellers quarrel over {a smallThing}, and both ask the party to decide.
    The road is blocked by sheep. The shepherd has been asleep for two days.
    Smoke behind the hill. Somebody is burning papers.
    {person} challenges the strongest of the party, for honor and for {2d6} gold.
    A tree full of shoes, in pairs. One pair would fit.
    Pilgrims invite the party to sing along. They are going to {town}, which burned down long ago.
    Fog. Somebody walks beside the party who was not there before.
    A merchant gives away everything. “I will not need it after tonight.”
    A very large footprint, filled with rain. The next one is {2d6+10} steps away.
    Nothing happens, and that is noticed by everybody.`),

  // ---- small words ----
  beast: lines(`
    raven
    wolf
    stag
    heron
    fox
    bear
    serpent
    owl
    boar
    moth
    hound
    hare
    falcon
    toad
    lion
    crab`),
  beastsOf: lines(`
    ravens
    wolves
    stags
    herons
    foxes
    bears
    serpents
    owls
    boars
    hounds
    hares
    falcons
    lions`),
  beasts: lines(`
    wolves
    giant spiders
    bats as large as dogs
    blind white lizards
    wild boars
    rats, hundreds of them
    carrion birds`),
  sign: lines(`
    crescent
    key
    hand
    spiral
    closed eye
    crown
    feather
    ladder
    broken circle
    flame
    wave
    star`),
  signs: lines(`
    stars, keys and hands
    the phases of the moon
    animals of every kind
    numbers in an old script`),
  color: lines(`
    red
    grey
    golden
    black
    white
    green
    blue
    silver
    crimson
    copper`),
  Color: lines(`
    Red
    Grey
    Golden
    Black
    White
    Green
    Blue
    Silver
    Crimson
    Copper`),
  virtue: lines(`
    Mercy
    Patience
    Truth
    Silence
    Courage
    Memory
    Justice
    Hope
    Wisdom
    Peace`),
  trade: lines(`
    silver
    salt
    spice
    wool
    timber
    grain
    amber
    iron
    wine
    horses
    lamp oil
    silk`),
  official: lines(`
    the old mayor
    a judge
    the captain of the guard
    a royal messenger
    the high priest
    a tax collector
    an ambassador
    the harbor master
    a guild master`),
  society: lines(`
    secret society
    order with grey cloaks
    circle of collectors
    guild that is in no register
    brotherhood of former soldiers
    school of spies
    cult with very good manners`),
  ruinPlace: lines(`
    flooded mine
    burned monastery
    abandoned tower
    sunken temple
    cave behind a waterfall
    ruined fort
    forgotten crypt
    overgrown garden`),
  place: lines(`
    monastery in the mountains
    small grave
    prison
    shipyard
    school for orphans
    house by the sea`),
  smallThing: lines(`
    silver whistle
    chess piece
    music box
    bundle of letters
    child's shoe
    painted egg
    glass eye
    copper key
    prayer book
    pipe
    thimble
    compass
    pressed flower
    hand mirror`),
  wonder: lines(`
    crown without an owner
    bell that nobody has heard twice
    sword that refuses to cut
    book that writes itself
    mirror without a reflection
    lamp that burns under water
    map that shows the living
    stone with a heartbeat
    door without a house
    clock that runs towards something`),
  wonderSmall: lines(`
    a ring that gets warm when somebody lies
    a candle that burns for exactly one hour and needs no fire
    a rope that holds every knot
    a coin that always lands on its edge
    a quill that writes in the hand of the last person who held it
    a cloak pin that keeps the rain off
    a bottle that keeps its water cold
    a needle that always points home
    gloves that leave no traces
    a small bell that only its owner can hear
    chalk whose lines glow in the dark
    a cup that changes color when it holds poison`),

  // ---- organizations ----
  guildType: lines(`
    Guild of craftsmen
    Guild of merchants
    Guild of shipwrights
    Guild of healers
    Guild of masons`),
  thievesType: lines(`
    Thieves' guild
    Ring of smugglers
    Gang
    Network of forgers`),
  faithType: lines(`
    Religious order
    Order of holy knights
    Brotherhood of healers
    Keepers of a relic`),
  secretType: lines(`
    Secret society
    Hidden cult
    Circle of spies
    Conspiracy`),
  companyType: lines(`
    Mercenary company
    Company of monster hunters
    Free riders
    Company of explorers`),
  schoolType: lines(`
    School of magic
    Academy
    Library and its scholars
    School of arms`),
  guildPurpose: lines(`
    Keeps prices high and the quality of {trade} higher.
    Trains apprentices, pays widows, and lets nobody work without its seal.
    Protects its members from nobles, thieves and each other.`),
  thievesPurpose: lines(`
    Steals to order, and returns things for a fee.
    Moves goods past every gate, {trade} most of all.
    Sells protection, mostly from itself.
    Takes from the rich. What happens then is discussed every time.`),
  faithPurpose: lines(`
    Guards {a wonder} until somebody worthy comes.
    Cares for the sick, and listens closely to what they say in fever.
    Hunts what other priests deny.
    Keeps {1d6+3} shrines along the old roads alive.`),
  secretPurpose: lines(`
    Wants to put the right person on the throne, and cannot agree who that is.
    Collects secrets, and never uses one in the same year.
    Waits for a sign, and has begun to help it along.
    Hides the truth about {official}, generation after generation.`),
  companyPurpose: lines(`
    Fights for whoever pays, but never twice against the same town.
    Goes where the maps end, and sells what it finds there.
    Hunts beasts, and sometimes brings one along to be hunted.
    Was founded to bring one soldier home. That was {2d10+10} years ago.`),
  schoolPurpose: lines(`
    Teaches everybody who passes the test. Nobody may speak about the test.
    Collects every book, and returns none.
    Trains the children of the powerful, and learns much about their parents.
    Searches for {a wonder}, under the cover of teaching.`),
  orgSymbol: lines(`
    {a beast} on {a color} field
    {a color} {sign}
    {a sign} inside {a sign}
    {a smallThing}, worn on a cord
    {a beast} that holds {a smallThing}
    Two hands and {a sign}`),
  orgStory: lines(`
    {name} was founded {3d10+10} years ago by {1d4+2} friends. Only one of them died in bed.
    {name} began as a dinner among friends, and got serious after the last bottle.
    {name} grew out of an older group that nobody in it likes to mention.
    {name} was forbidden twice, which did more for it than any success.
    {name} claims to be {1d6*100+200} years old. The oldest paper says {2d6+14} years.`),
  orgSize: lines(`
    It has about {3d6*10} members and many more who owe it something.
    Nobody knows how many belong to it, and that includes {leader}.
    There are {2d6+6} full members, and each has people of their own.
    It has houses in {1d6+2} towns, and only one of them is known.`),
  orgWays: lines(`
    New members are never asked. They find {a smallThing} on their pillow.
    Members know each other by a question about the weather.
    Everybody starts at the bottom, even the child of {leader}.
    Who wants to join has to give something up, and {leader} decides what.
    Orders come in writing and are eaten afterwards.
    There are three ranks, and a fourth that is only whispered about.
    Every member pays a tenth of everything, or a favor.`),
  orgTrouble: lines(`
    {leader} is ill, and two deputies have begun to count their friends.
    Somebody sells its secrets, one at a time and in the right order.
    The money is gone. {leader} says that it is invested.
    The young members want to know why {leader} never travels.
    An old rule forbids what has to be done now.
    Their greatest enemy has offered peace, and it seems honest.
    One of the founders has been seen again, younger than before.`),

  guildName: lines(`
    The Masons of {town}
    The {trade} Traders of {town}
    The Weavers' Hall
    The {Color} Anvil
    The League of Honest Scales
    The Coopers and Brewers of {town}`),
  thievesName: lines(`
    The {Color} {beastsOf}
    The Night Market
    The Unseen Hand
    The Cellar Court
    The Five Fingers
    The Friends of {town}`),
  faithName: lines(`
    The Order of the {Color} {sign}
    The Keepers of {virtue}
    The Sisters of {virtue}
    The Brothers of {virtue}
    The Lantern Bearers of {town}`),
  secretName: lines(`
    The {Color} {sign}
    The Circle of {virtue}
    The Empty Chair
    The Friends of {virtue}
    The {Color} Masks
    The Last Thursday
    Those Who Remember
    The House without Windows`),
  companyName: lines(`
    The {Color} Company
    The {Color} {beastsOf}
    The Free Lances of {town}
    The Long March
    The Broken Banner
    The Company of {virtue}`),
  schoolName: lines(`
    The Academy of {town}
    The College of {virtue}
    The {Color} Tower
    The School of the {Color} {sign}
    The Archive of {town}`),

  // ---- gods ----
  domain: lines(`
    The sea and those who drown
    Harvest and hunger
    Thresholds, doors and journeys
    War and the peace after it
    Forgotten things
    Fire, forge and anger
    The moon and dreams
    Love and jealousy
    Winter and endurance
    Luck and debts
    Death and good memories
    Storms and sudden change
    Truth and the cost of it
    Roads and strangers
    Healing and poison
    Music and madness`),
  darkDomain: lines(`
    Plague and silence
    Betrayal
    The hunger that never ends
    Broken oaths
    Endless night
    Envy and mirrors
    The deep below the sea
    Rot, and what grows from it`),
  spiritDomain: lines(`
    One river and its fords
    A single old forest
    The hearth of every house
    Lost children
    The north wind
    Wells and wishes
    Mountain passes
    Cats, and those who feed them`),
  godSymbol: lines(`
    {a color} {sign}
    {a beast} with {sign|crown|lantern|flame}
    An open hand with {a sign} in it
    Two {beastsOf}, back to back
    An empty {circle|throne|bowl}
    {a sign} above still water`),
  teaching: lines(`
    What is given freely comes back changed.
    Every door wants to be opened once.
    Keep your word, above all to your enemies.
    Nothing is lost that is still spoken of.
    Be afraid, and go on.
    Share the last bread before you are asked.
    Do not pray for what your hands can do.
    Look at the thing you would rather not see.
    All debts are paid. Choose when.
    Who stands still is already walking back.`),
  darkTeaching: lines(`
    Pity is the last chain.
    Take before it is taken.
    Everybody breaks. Only the moment differs.
    The dark was here first, and it is patient.
    A promise is a knife. Hold the right end.`),
  holyDay: lines(`
    The longest night, when no fire may be lit before midnight
    The first day of harvest, on which the poorest eat first
    Every new moon, in silence
    The day after the first storm of the year
    Three days in spring, when everybody wears a mask
    The night of lanterns, when names of the dead are put on the water
    The shortest day, on which debts are forgiven
    A day that only the priests know, and announce in the morning`),
  godLook: lines(`
    {name} is shown as an old {woman|man} with {a beast} on the shoulder, and as a child in the oldest pictures.
    {name} is never shown with a face. Where others have a statue, here stands an empty chair.
    {name} appears as {a beast} with too many eyes, or as a traveller who knows your name.
    {name} is painted in {color} and gold, with the back to the viewer.
    {name} has two faces. Priests argue which one looks forward.`),
  godStory: lines(`
    It is told that {name} once lost a bet against a mortal and has been looking for another game ever since.
    In the oldest song {name} gave up an eye so that people could see the stars.
    {name} was once mortal. This is known to all priests and said by none.
    When the gods shared out the world, {name} came late and got what nobody wanted. It turned out to be the better part.
    {name} and {otherGod} were one being, until somebody prayed for two different things at once.
    {name} sleeps. What people take for answers are dreams.`),
  followers: lines(`
    Most followers are simple people who leave something small at the crossroads.
    The temples are rich, and the priests are not: everything goes into the roof.
    Priests wear {color} and never cut their hair. They are welcome everywhere except at weddings.
    There are no priests. Whoever needs {name} builds an altar and takes it down again.
    Followers know each other by {a smallThing}. In {1d4+1} lands it is better not to show it.`),
  gift: lines(`
    Those who are favored never get lost, but never feel at home either.
    Once in a life {name} answers a question. Nobody has been happy with the answer.
    The faithful hear a warning before great danger. They do not always understand it.
    Wounds heal faster near the altar, and lies get harder.
    The favored can see one thing that others cannot, and it is different for each.`),

  // ---- objects ----
  weaponThing: lines(`
    sword
    spear
    dagger
    war axe
    bow
    hammer
    glaive
    short sword`),
  armorThing: lines(`
    shield
    helmet
    coat of mail
    breastplate
    pair of gauntlets
    leather coat`),
  jewelThing: lines(`
    ring
    amulet
    crown
    brooch
    bracelet
    pair of earrings`),
  bookThing: lines(`
    book
    scroll
    diary
    atlas
    hymnal
    book of accounts`),
  toolThing: lines(`
    lantern
    compass
    bell
    mirror
    hourglass
    flute
    key
    mask
    chalice
    walking stick`),
  potionThing: lines(`
    small flask
    clay bottle with a wax seal
    glass vial
    jar of ointment`),
  material: lines(`
    dark steel
    bone
    silver that never tarnishes
    sea glass
    black wood
    bronze, green with age
    meteor iron
    pale gold
    amber with something inside`),
  detail: lines(`
    {a beast} is engraved on it, and its eyes follow the light.
    Along the edge runs a line in a script that nobody can read.
    It is heavier than it looks, and always a little cold.
    It has been repaired {1d4+1} times, each time by a better hand.
    One small piece is missing, and it has been filed smooth.
    It bears the {sign} of a house that was erased from all books.
    Whoever holds it smells {rain|smoke|roses|the sea}.`),
  weaponPower: lines(`
    It hums when somebody nearby draws a blade.
    Wounds made by it do not bleed until it is put away.
    In the hand of its owner it weighs nothing. For all others it is lead.
    It glows faintly when somebody is being hunted, hunter or prey.
    It returns to the last hand that held it in anger.`),
  armorPower: lines(`
    The first blow of every fight slides off, as if by chance.
    It fits everybody, and remembers the shape of those who died in it.
    The wearer feels no cold, and no fear. Both can be dangerous.
    Arrows turn aside. Words hurt twice as much.`),
  jewelPower: lines(`
    The wearer understands every language, and can no longer sing.
    It gets warm when somebody lies, also when the wearer does.
    Strangers believe that they know the wearer from somewhere.
    It lets its wearer hear what is said behind one closed door each day.
    The wearer does not dream any more. Somebody else dreams for them.`),
  bookPower: lines(`
    What is written in it today happened yesterday, somewhere else.
    Each reader finds a different last page.
    It answers questions in the margin, in a hand that gets more impatient.
    A spell stands in it that can be read only once, and then it is in the reader.
    Whoever reads it aloud is heard by its author.`),
  toolPower: lines(`
    Its light, sound or touch shows what was hidden in a room the day before.
    It works only for those who ask politely.
    Once each night it leads its owner to what they need, not to what they want.
    It stops time for one breath, and takes a day of life for it.
    It opens the way to a room that is always the same, wherever one is.
    When it breaks, and it can break, something comes free.`),
  potionPower: lines(`
    Who drinks it speaks with the voice of somebody else until sunrise.
    It heals every wound, and the scar appears on a person one loves.
    For one hour the drinker leaves no reflection, no shadow and no footprints.
    The drinker remembers one day of somebody else's life.
    It gives back one thing that was forgotten, and nobody chooses which.`),
  history: lines(`
    It was made by {maker} for {official}, who never paid for it.
    {1d4+2} owners are known. All of them gave it away on the same day of the year.
    It was lost in {a ruinPlace}, found again, and lost once more on purpose.
    {maker} made two of them. The other one is looking for it.
    It was buried with its first owner. Nobody can say who dug it up.
    It was the price for ending a war, and the reason for the next one.`),
  maker: lines(`
    a blind smith
    a mage on the last day of her life
    monks who had sworn never to make another
    an unknown hand
    a prisoner
    twins who finished each other's work`),
  price: lines(`
    Its owner forgets one name each month.
    It must never touch {salt water|iron|the ground|bread}.
    It wants to go back to where it was made, and it has ways.
    Somebody will always recognize it, sooner or later, and it is never a friend.
    It cannot be sold. It can only be given away, or taken.
    Animals avoid whoever carries it.
    As far as anybody knows, there is no price. That is what worries those who know such things.`),

  itemName: lines(`
    The {Color} {beast}
    {firstName}'s {virtue}
    The {thing} of {virtue}
    The {Color} {thing}
    {firstName}'s {thing}
    The {thing} of {town}
    The Last {virtue}`),
  potionName: lines(`
    Tears of {virtue}
    {firstName}'s Remedy
    The {Color} Draught
    Breath of the {beast}
    Water of {town}`),

  // ---- quests ----
  rescueName: lines(`
    The Prisoner of {town}
    Nobody Comes Back Alone
    The Empty Bed
    The Road to {town}
    Gone by Morning
    Three Knocks
    Before the Candle Goes Out`),
  huntName: lines(`
    The {beast} of {town}
    Teeth in the Dark
    The Hunger of {town}
    Blood on the Snow
    The {Color} {beast}
    The Last Hunt`),
  mysteryName: lines(`
    The Locked Room of {town}
    The Night of Broken Mirrors
    What the {beast} Saw
    The Seventh Witness
    The Silence of {town}
    The {Color} Letter
    A Question of {virtue}`),
  escortName: lines(`
    The Long Road to {town}
    The Sealed Box
    The Sleeping Guest
    Across the Border
    The Last Mile to {town}
    A Guest of {virtue}
    The {Color} Wagon`),
  heistName: lines(`
    The Feast at {town}
    One Night, One Key
    The Vault of {virtue}
    The Honest Thief
    The {Color} Key
    Nobody Was Here
    The Copy`),
  exploreName: lines(`
    Below {town}
    The Blank Part of the Map
    The {Color} Door
    Beyond the Last Village
    What the Ice Gave Back`),

  // ---- buildings ----
  innName: lines(`
    The {Color} {beast}
    The Laughing {beast}
    The {beast} and {sign}
    The Last {Lantern|Barrel|Candle|Door}
    The Sleeping {beast}
    The Crooked {Chimney|Mast|Spoon|Stair}
    The Three {beastsOf}`),
  shopName: lines(`
    {lastName}'s Curiosities
    The {Color} {sign}
    {lastName} and Daughters
    {lastName} and Sons
    The Open Drawer
    The Second Hand`),
  templeName: lines(`
    The Temple of {virtue}
    The Shrine of {god}
    The Chapel of the {Color} {sign}
    The House of {god}
    The Sanctuary of {virtue}`),
  ruinName: lines(`
    The Ruins of {town}
    The Broken Tower of {town}
    Old {town}
    The {Color} Arches
    The Silent Abbey
    {lastName}'s Folly
    The Drowned {Tower|Chapel|Gate}
    The Seven Pillars of {town}`),
  dungeonName: lines(`
    The {Color} Vaults
    The Deep below {town}
    The Crypt of {virtue}
    The Halls of {god}
    The {sign} Maze`),
  castleName: lines(`
    Castle {lastName}
    {strongTown}
    {beast}'s Rest
    The {Color} Keep
    {strongTown} Castle`),
  kingdomName: lines(`
    The Kingdom of {land}
    {land}`),
  empireName: lines(`
    The {land} Empire
    The Empire of {land}`),
  republicName: lines(`
    The Republic of {land}
    The Free State of {land}`),
  leagueName: lines(`
    The League of {land}
    The Free Cities of {land}`),
  clansName: lines(`
    The Clans of {land}
    The {Color} Hills of {land}`),
  theocracyName: lines(`
    The Holy See of {land}
    The Sacred Lands of {land}`),

  // ---- quests, what is asked ----
  rescueAsk: lines(`
    {giver} asks the party to bring back {person}, who was taken to {a ruinPlace} {1d6+1} days ago.
    {giver} has received {a smallThing} and a letter: pay, or {person} dies at {season}.
    {person} went into {a ruinPlace} on a dare. {giver} hears knocking from inside, but it is getting weaker.`),
  huntAsk: lines(`
    {a beast} as large as a cart kills by night, and {giver} pays {3d6*10} gold for its head.
    {giver} wants the party to find {person}, who escaped on the way to the gallows.
    Something takes the animals, then the dogs, and since yesterday {1d4} people. {giver} wants it dead.`),
  mysteryAsk: lines(`
    {official} died in a locked room, and {giver} is the only suspect.
    All mirrors in town broke in the same night. {giver} wants to know why.
    {giver} wakes up with {a smallThing} in the hand every morning, and never the same one twice.`),
  escortAsk: lines(`
    {giver} has to reach {a place} before {season}, and somebody does not want that.
    A wagon with a sealed box must go to {a place}. {giver} says not to open it, and says so three times.
    {giver} asks the party to bring {person} over the border, asleep, and without waking them.`),
  heistAsk: lines(`
    {giver} wants {a wonder} out of the house of {person}, tonight, while everybody is at the feast.
    {giver} asks the party to steal something back, and to leave a copy in its place.
    Papers lie in the vault of {official}. {giver} wants them burned, not read.`),
  exploreAsk: lines(`
    {giver} has found the way to {a ruinPlace}, and looks for people brave enough to go first.
    {giver} pays for a map of everything beyond the last village, and doubles the price for {a wonder}.
    The ice has pulled back and {a ruinPlace} has come to light. {giver} wants to be there before the others.`),
  obstacle: lines(`
    {person} looks for the same thing and is a day ahead.
    The only way leads through land whose owner hates {giver}.
    The locals know more, and warn each other with a whistle.
    The weather turns. In {1d4+1} days nobody gets through any more.
    {beasts} have made their home there.
    Somebody in the party's own inn is paid to slow them down.
    The guards are not bad people, only loyal ones.`),
  twist: lines(`
    There is no reward. {giver} hopes that nobody asks before the end.
    Who is to be found does not want to be found, for a good reason.
    {giver} has already sent another party. They did not come back, and nobody is told.
    Everything was arranged by {a society}, to see how the party works.
    The danger is real, but it protects the town from something worse.
    {giver} is responsible for all of it, and hopes that somebody finds out.
    The one who is accused is innocent, and the one who did it is a child.`),
  reward: lines(`
    {3d6*10} gold, and a favor that can be called in once
    {wonderSmall}
    A house in town, with a leaking roof and a good cellar
    The truth about something that one of the party has always wondered about
    {2d6*10} gold, half of it now
    A name, a door and a password
    Free food and beds in every inn that {giver} owns`),
  ignored: lines(`
    After {1d6+2} days it is too late, and everybody knows who was asked first.
    Somebody else solves it, badly, and becomes a hero.
    {giver} goes alone. What comes back is not {giver}.
    Nothing happens, for a month. Then it happens to the party's friends.
    The price of {trade} doubles, and there are soldiers in the streets.`),
} satisfies Record<string, string[]>;
