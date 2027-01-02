// What is talked about, found and met on the way, and the small words of all pages.
import { lines } from "./write";

export const TALK = {
  rumor: lines(`
    {Known} has not been seen in daylight since {season}.
    They have closed {a ruinPlace} again. From the outside, this time.
    If you have a debt with {Society}, pay it. If you have none, check again.
    The road to {Town} is safe. That is exactly what is wrong with it.
    Somebody in this room is not what they seem. I mean apart from me.
    The {beast} that the hunters brought in was wearing a ring.
    {person} dreamed of the fire before it happened, and sold the house in time.
    A door washed ashore. Somebody knocked from the other side.
    The prince or princess is ill, they say. My sister does the laundry there. Nobody is ill there.
    They dug a new well in {Town} and stopped after one day. Nobody who was down there wants to talk.
    There is good money in {trade} now, if you do not ask why the last buyer stopped.
    The old map in the town hall shows one more street than we have.
    {Known} pays for silence. I got nothing, and here I am talking.
    The grave of the saint is empty. The priests have known it for years.
    Do not follow the music. It sounds like a feast, and it is none.
    Three towers stood on that hill when I was a child. Nobody else remembers the third.
    {person} wins every wager. Every one. Would you play with somebody like that?
    The bees have left. All of them, in one line, towards {Town}.
    The gold of {Known} is counted every night by a blind man. Ask yourself why blind.
    A {beast} sat in the judge's chair this morning, and they held court anyway.
    In {Town} they pay for hair. Any hair.
    Somebody is digging under the wall. From both sides.
    The ferryman takes people across for free these days. Count them on arrival.
    My grandfather's sword hummed last night. The last time it did that there was a war.
    They have found the old king's will. It was in {a smallThing}, and it is not good news.
    {Society} does not exist. They sent me a letter to say so.
    There is a cure for the fever, and there are people who do not want it known.
    At {season} the dead of {Town} walk to the river and back. They do no harm. Do not count them.
    {person} has come home after {2d10+5} years, and is not a day older.
    The new tax is for a wall. Against what, they will not say.
    They say that {Known} has a double. They say the double is the nicer one.
    Whoever sleeps in {a ruinPlace} wakes up with an answer, and then has to find the question.
    The singer at {inn} knows a verse that nobody else knows. Two men have already asked her to stop.
    Ships avoid the bay at new moon. The fish do as well.
    A caravan arrived yesterday. It left {1d6+2} years ago, and they think it was last week.
    {God} has answered a prayer. The wrong one, unfortunately.
    There is a second wine cellar in the temple, and it is not for wine.
    They are looking for somebody with a birthmark like {a sign}. They were very friendly about it.
    The stars are off by a finger's width. Ask any sailor. Ask a sober one.
    There will be a wedding between two houses that swore to kill each other. I am going. I am taking a helmet.
    If a child offers you {a smallThing}, take it, say thank you and do not look back.
    The executioner has resigned. He says that one of them came back to thank him.
    {Known} buys old doors. Only doors.
    The bridge was built in one night. We never asked who sent the bill.
    The soldiers at the border play cards with the other side. It is the officers who want a war.
    Something has been eating the statues.
    They hanged the wrong one. Everybody knows it, and the right one brings flowers.
    L| The mayor's wig is alive. I have seen it eat.
    L| {person} trained a pig to find truffles, and now it finds only husbands who should be at home.
    L| There is a cheese in the cellar of {inn} that is older than the town and has to be asked for permission.
    L| The ghost at the mill only wants somebody to play cards with. It cheats, though.
    D| The butcher has meat again. Nobody has missed any animals.
    D| They found the lost children. All of them. I would rather not say how.
    D| The plague wagon goes around again, and it rings at the houses of the healthy.
    M| I have told you this before. Tomorrow, I think.
    M| Nobody was born here in the year of the comet. Nobody. Ask for a birth certificate and watch them.
    M| The tide came in yesterday and has not gone out. It is just standing there, listening.
    H| Somebody stopped the soldiers at the ford, alone. Nobody knows the name. They left a shield there, and people bring flowers.
    H| The old order of knights is gathering again. {1d6+3} of them, all over seventy.`),

  loot: lines(`
    {2d6} copper, a button and an invitation to a funeral
    {3d8} silver, sewn into a belt
    {1d6*10} gold in the currency of a land that no longer exists, {2d6} gold for a collector
    {wonderSmall}, with a warning tied to it
    {wonderSmall}, in a box that is worth more than it
    {wonderSmall}, and a receipt made out to {Known}
    {a smallThing} that belongs to {Known}, as everybody in {Town} would recognize
    A pair of spectacles through which everything looks a little older
    A bundle of love letters in two different hands, both signed by the same person
    A pouch of seeds, labeled “only if necessary”
    A sketchbook with portraits of people asleep
    A bronze medal for bravery, and a cheaper copy of it
    A set of lock picks, one of them made of {bone|glass|silver}
    A ring with an inscription: “not yet”
    A diary that ends in the middle of a sentence, yesterday
    A bag of salt, more valuable than one thinks, {2d6} gold
    A cook's knife, excellent, {1d6+2} gold
    A travel pass in the name of {person}, valid until {season}
    A rolled painting, {2d6*10} gold, and {5d6*10} if one notices who painted it
    A wooden leg with a hiding place, and in it {1d6*5} gold
    A bill of sale for a house in {Town}, signed and not yet paid
    {1d6+2} candles that smell of a place one knows
    A chess game, complete but for one queen, {2d6} gold
    A flask of oil that burns under water
    A cloth map of sewers, with times written beside the doors
    Perfume, expensive, {3d6} gold, the scent of {Known}
    A book of recipes, with one that is not for food
    An arrest warrant, blank but for the seal
    A bag of teeth, sorted
    A child's drawing of the party
    Good boots, in the size of one of the party
    A deck of cards with one card too many
    A wedding ring, {2d6} gold, and a second one just like it
    The collar of a very large dog
    A prayer book, hollow, with {1d4} vials in it, two full
    A jar of honey, {1d4} silver, in which something glitters
    A contract with {Society}, signed in an ink that never dried
    {1d4+2} uncut gems, {1d6*10} gold each, hidden in a loaf of bread
    A dented helmet with a letter in the lining
    A lute without strings that can be heard at night
    The key to a city, as a gift of honor, and as it turns out it fits
    A ledger that proves that {Known} is broke
    A small dragon of brass that turns its head towards gold
    A tin of excellent tea, {1d6} gold
    A folding ladder, {1d4} gold, seven steps, or eight
    A bell without a clapper
    Ashes in an urn, with a polite request
    A bag with {3d10} marbles, one of which rolls uphill
    A promise, in writing: “The bearer may ask once.” Signed by {Known}
    {1d6} letters of a code, and somebody who will look for them
    L| A badly knitted scarf, {2d10+10} feet long, still attached to the ball of wool
    L| {2d6} silver and a very angry ferret
    L| A trophy for third place in a contest of shouting
    D| A list of names with the party's at the end
    D| A bundle of braids, each in another color, each with a date
    M| {a smallThing}, which one of the party lost as a child
    M| A letter to the finder, by name
    H| The flag of a lost company. Its last members live in {Town}, and would weep`),

  road: lines(`
    A broken bridge, and on the other bank {person}, waving and shouting something that the river swallows.
    A tollgate has been built across the road since yesterday. {person} has a uniform and no papers.
    Two carts meet on a narrow road, and neither driver has moved since this morning.
    A dog joins the party. It wears a collar with an address in {Town}, and it is not going there.
    {person} walks backwards along the road, and has reasons.
    A scarecrow points in the other direction than the signpost.
    A wedding party has lost the groom, and is prepared to take a substitute for the ceremony.
    Hunters ask about a white {beast}. It is standing behind them.
    A mill without a miller, still grinding. There is flour for a whole village.
    {person} has fallen into a wolf pit and is in an excellent mood.
    A village celebrates, and everybody who passes must dance one dance. The dances are long.
    A herd of wild horses, and one of them carries a saddle with a fresh stain.
    Somebody has set a table on the road, with a cloth, for exactly as many as the party has members.
    A prisoner in a cage by the roadside calls for water, and warns the party not to open the door.
    A landslide has blocked the way and laid open a stair that leads down.
    Deserters, {1d6+2} of them, starving, trade a secret for bread.
    {person}, a painter, asks the party to stand still for an hour, and pays well for it.
    A messenger lies dead beside a living horse. The letter is for {Known}.
    The road ends. It went on yesterday, as the map shows, and as the wheel tracks show.
    A tax collector with an escort counts the party, twice, and writes down something else.
    A well with a sign: “Do not.” The rest is missing.
    {beasts} are fighting over something that shines.
    A group of children plays at being the party, with names and details.
    {person} sells protection against {beasts}. They come out of the woods as soon as one says no.
    A company of players rehearses a murder, or so they say when the party arrives.
    Hail. In the next barn sits everybody whom the party has annoyed lately.
    A stone circle, and in it a shepherd who cannot get out. The sheep can.
    The party overtakes {person}. An hour later it overtakes {person} again.
    A beautiful coach without horses stands in a field, and smoke comes from its chimney.
    An old woman carries wood and accepts no help, and it turns out later why that was good.
    Two armies camp to the left and right of the road. In the middle somebody sells soup to both.
    A chain of pilgrims, tied to each other with a rope. The last loop is empty.
    The trees beside the road are marked with {a sign}, fresh, and only on the side from which one comes.
    A flying messenger drops a parcel. It ticks.
    A lonely customs house, perfectly kept. The border moved {2d10+10} years ago.
    An injured {beast} lies on the road, and its young ones have formed a line in front of it.
    {person} needs a witness for a will, right now, here.
    Fire on the heath, and the wind is turning.
    Tracks of a cart that suddenly get deeper, as if something had got on.
    A hanged man on a tree greets, and asks what day it is.
    A bard has already heard of the party, and has got everything wrong.
    A river ford with a stone: “If you can read this, turn back.” It is easy to read.
    A child sells lemonade, or what is called that here, and news, which is excellent.
    A duel is about to begin, and one second has not come. {person} looks at the party hopefully.
    Night falls an hour too early.
    An abandoned camp. The food is warm, the dice have been thrown, and somebody had just won.
    {person} drives a cart full of bells to {Town}, where they have been forbidden.
    The echo in this valley answers a moment too soon.
    A knight guards a crossroads, for a vow, and is glad of any company and any fight.
    A flock of crows goes with the party from tree to tree. Each day there is one fewer.
    L| A goose has taken the bridge. It has defeated two soldiers and a monk.
    L| {person} is training a snail for a race, and asks for silence.
    L| A cart of cheese has turned over on the hill, and the cheese is faster than the party.
    D| A gallows with {1d4+2} ropes, and a list. Some names have been crossed out. One has been added.
    D| A farm with the lights on. Everybody sits at the table. Nobody has moved for days.
    D| Something walks along beside the party, behind the trees, and has learned one of their laughs.
    M| The party finds its own camp of last night, {2d6+10} miles too early, and the fire is still burning.
    M| A lamp comes towards them. Nobody is carrying it. It stops, as if to ask the way.
    M| {person} asks which year it is, nods, and says: “Then there is still time.”
    H| Villagers hold a ford against {2d6+6} riders, with pitchforks, and they are losing.
    H| A healer treats the wounded of a battle, alone, under fire from both sides.`),

  // ---- small words ----
  beast: lines(`
    badger
    swan
    goat
    spider
    eagle
    otter
    salamander
    ram
    viper
    crane
    bull
    lynx
    beetle
    dolphin
    hedgehog
    magpie
    pike
    bat
    weasel
    stallion`),
  beastsOf: lines(`
    badgers
    swans
    goats
    spiders
    eagles
    otters
    cranes
    bulls
    lynxes
    magpies
    vipers
    rooks
    salamanders
    bees`),
  beasts: lines(`
    giant centipedes
    wild dogs
    hyenas
    snakes, in every crack
    apes with human patience
    starving bears
    swarms of black moths
    toads the size of sheep
    crocodiles, pale and old
    owls that hunt in packs
    ants, each as long as a finger
    leathery things with wings`),
  sign: lines(`
    triangle
    raven's claw
    sun
    knot
    eye
    antler
    hourglass
    tower
    leaf
    mirror
    scale
    hook
    lantern
    labyrinth
    drop
    sickle`),
  signs: lines(`
    numbers that do not add up
    faces, one of which smiles
    letters that spell a name
    trees in the four seasons`),
  color: lines(`
    yellow
    violet
    amber
    ivory
    scarlet
    turquoise
    ash grey
    rust red
    pale blue
    bronze`),
  Color: lines(`
    Yellow
    Violet
    Amber
    Ivory
    Scarlet
    Turquoise
    Ashen
    Rusty
    Pale
    Bronze
    Emerald
    Speckled`),
  virtue: lines(`
    Charity
    Honor
    Obedience
    Temperance
    Loyalty
    Humility
    Reason
    Fortune
    Diligence
    Freedom
    Forgiveness
    Modesty
    Harmony
    Vigilance
    Endurance
    Sorrow`),
  trade: lines(`
    tea
    copper
    paper
    glass
    furs
    honey
    marble
    dyes
    incense
    fish
    gunpowder
    cheese
    pearls
    ink
    rope
    medicine`),
  official: lines(`
    the chief clerk
    the executioner
    the royal physician
    the head of the watch
    a bishop
    the keeper of the archive
    the master of the mint
    the customs officer
    a general
    the steward of the castle
    the town crier
    a famous heir
    the prison warden`),
  society: lines(`
    order of silent monks
    club of bored nobles
    family that never appears in public
    company with too many lawyers
    circle of old women
    league of thieves with a charity
    sect that counts days
    bank without a building
    school that nobody finishes
    brotherhood of gravediggers
    group of mages who have officially given up magic
    network of innkeepers`),
  ruinPlace: lines(`
    drowned village
    collapsed mine
    empty palace
    old battlefield
    ruined observatory
    sealed cellar
    wrecked ship
    dead forest
    walled-up chapel
    abandoned asylum
    dry well
    ring of standing stones
    plague house
    ruined aqueduct
    frozen cave
    bell tower without a church`),
  place: lines(`
    lighthouse
    house with green shutters in {Town}
    hospital
    convent
    farm beyond the border
    small island
    hunting lodge
    mill that has been closed for years
    grave without a name
    office in {Town} with no sign on the door`),
  smallThing: lines(`
    tin soldier
    silver spoon
    bronze bell
    deck of cards
    lock of hair
    brass button
    broken watch
    ivory comb
    rag doll
    wax seal
    snail shell
    bird's skull
    pocket sundial
    wooden horse
    bone flute
    tinderbox
    velvet glove
    spinning top
    magnifying glass
    blue ribbon
    clay figure
    ring box
    coin from nowhere
    small brass telescope`),
  wonder: lines(`
    cup that is never quite empty
    pair of shoes that knows the way
    violin that plays what one hides
    coin that always comes back
    portrait that ages
    egg that has been warm for a hundred years
    cloak cut from a night sky
    candle that burns backwards
    key that fits every lock once
    chair in which nobody can lie
    bone that points to its owner
    thread that cannot be cut
    mask with another face inside
    jar full of somebody's voice
    die that decides wars
    seed of a tree that is extinct
    hourglass full of snow
    chain that only holds the innocent
    drum that calls the dead to order
    letter that is addressed to whoever reads it`),
  wonderSmall: lines(`
    a pair of spectacles that shows the last thing their owner looked at
    a button that, once sewn on, keeps a coat clean
    a feather that always falls towards danger
    a jar whose lid only opens for the one who closed it
    a whistle that makes any dog sit
    a pin that hums near hidden doors
    a handkerchief that turns tears into small stones
    a compass that points to the nearest water
    an ink that can be read only by moonlight
    a match that can be lit again each day
    a spoon that sweetens whatever it stirs
    a mirror that answers one day late
    a shoe horn that makes any shoe fit for an hour
    a marble that gets heavy when one is followed
    a thimble that makes the finger it protects invisible
    a pouch in which bread stays fresh for a year
    a string that is always exactly long enough, minus an inch
    a small lamp whose light does not show through windows
    a flat stone that skips on water forever
    a comb that lets its user forget one worry
    a die that shows the number one is thinking of
    a dried flower that blooms near poison
    an earring that repeats the last sentence
    a glove that keeps the temperature of the last hand it shook
    a folding boat for one very brave mouse, or one letter
    a nail that holds up anything, until somebody says its name
    a tuning fork that makes glass sing out its past
    a cork that floats upstream`),
} satisfies Record<string, string[]>;
