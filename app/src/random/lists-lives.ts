// What somebody does, looks like, has been through, hides and wants.
import { lines } from "./write";

export const LIVES = {
  commonerJob: lines(`
    Goose herder
    Weaver
    Chimney sweep
    Toll collector at a small bridge
    Basket maker
    Salt boiler
    Wet nurse
    Dyer
    Snail gatherer
    Undertaker's assistant
    Cook for too many people
    Water carrier
    Fortune teller at fairs
    Barber who also pulls teeth
    Knife grinder
    Seamstress
    Peat cutter
    Mole catcher
    Village teacher
    Soap boiler
    Keeper of the lock on a canal
    Broom maker
    Orchard keeper
    Washer of the dead
    Mussel diver
    Street sweeper who hears everything`),
  merchantJob: lines(`
    Dealer in second-hand wedding dresses
    Tea importer
    Broker of ships that are late
    Seller of remedies
    Trader in exotic animals
    Dealer in bones and ivory
    Buyer of debts
    Cheese merchant
    Seller of ice
    Dealer in glass and mirrors
    Peddler with a very large pack
    Owner of a chain of pawnshops
    Importer of perfumes
    Agent for a buyer who never appears
    Timber merchant
    Seller of weapons to both sides
    Dealer in rare seeds
    Trader in news and letters`),
  soldierJob: lines(`
    Drummer
    Night watchman on the wall
    Master of the kennels
    Recruiter who believes every word of it
    Trainer of recruits
    Courier on horseback
    Keeper of the armory
    Former prisoner of war
    Guard of a door that is never opened
    Sapper
    Commander of a fort that was forgotten
    Duelist for hire in matters of honor
    Lookout
    Army cook with a sword arm
    Hostage who stayed
    Champion of a small lord
    Military judge
    Last one of the old guard`),
  nobleJob: lines(`
    Master of ceremonies
    Heir who would rather not
    Diplomat without a country
    Guardian of a royal tomb
    Widow or widower of a great name
    Owner of a castle that is falling down
    Cupbearer
    Collector of strange animals
    Secret author of scandalous plays
    Twin of the real heir
    Lord or lady of three villages and a swamp
    Keeper of the royal stables
    Hostage at a foreign court
    Inventor with too much money
    Matchmaker of the great houses
    Founder of an orphanage, for appearances
    Poet with a title
    Claimant to a throne that no longer exists`),
  mageJob: lines(`
    Mender of broken spells
    Weather reader for the harbor
    Mage of a small village, paid in hens
    Teacher at a school that burned down
    Inspector of magic items
    Maker of glass that remembers
    Diviner who sees only the past
    Keeper of familiars without owners
    Translator of dead languages
    Lifter of curses, no refunds
    Specialist for doors and thresholds
    Transmuter who owes the mint an explanation
    Hunter of stray magic
    Builder of golems
    Ghost interpreter
    Student for the nineteenth year
    Bearer of a power that nobody taught
    Alchemist with no eyebrows`),
  priestJob: lines(`
    Bell ringer of a temple without a bell
    Keeper of a relic that may be false
    Chaplain of an army
    Judge in matters of faith
    Priest of two gods who do not get along
    Collector of confessions
    Builder of a temple, for thirty years now
    Exorcist, by appointment
    Speaker at funerals
    Nurse in a house for the dying
    Missionary whom nobody has invited
    Priest who has lost the faith but not the job
    Interpreter of omens
    Keeper of the sacred animals
    Abbot of four monks
    Saint, if one believes the neighbors
    Painter of holy pictures
    Former priest of a forbidden god`),
  criminalJob: lines(`
    Bookkeeper of a gang
    Hired mourner who robs the house meanwhile
    Seller of false relics
    Getaway driver, with an ox cart
    Kidnapper with good manners
    Counterfeiter of wine
    Poacher
    Lookout for three gangs at once
    Trainer of young pickpockets
    Impostor
    Saboteur
    Safe breaker in retirement
    Body snatcher for scholars
    Owner of an illegal arena
    Corrupter of officials
    Assassin who has never managed it
    Highway robber with a code
    Marriage swindler`),
  adventurerJob: lines(`
    Diver for sunken ships
    Crosser of deserts
    Specialist for traps, with nine fingers
    Carrier of other people's torches
    Collector of monster teeth
    Retired hero
    Hero's former squire
    Climber
    Finder of shortcuts
    Negotiator with creatures that talk
    Expert for curses, from experience
    Translator for expeditions
    Survivor of a famous failure
    Seeker of one particular door
    Gambler who bets on expeditions, and joins them
    Courier to places without roads
    Healer on dangerous journeys
    Chronicler who needs a hero`),
  villainJob: lines(`
    Beloved benefactor of the town
    Collector of living things
    Commander without an army, for the moment
    Head of a polite secret police
    Landlord of half a city
    Mage who was mistaken once
    Priest of a god that does not exist yet
    Slave trader with a seat on the council
    Brother or sister of a hero
    Puppet master of three small wars
    Scholar who needs more subjects
    Former victim, now with power
    Judge, jury and heir
    Queen or king of beggars
    Breeder of monsters
    Healer who chooses who gets well
    The one whom the last heroes spared
    Founder of a perfect village`),
  scholarJob: lines(`
    Historian of a war that both sides deny
    Archivist
    Astronomer
    Tutor in a noble house
    Naturalist who sketches everything
    Professor without students
    Translator
    Anatomist
    Collector of dialects
    Mathematician with a theory about dice
    Author of a dictionary, now at the letter F
    Expert for ruins, never been in one
    Librarian who reads the returned letters
    Critic of everything
    Geographer correcting other people's maps
    Philosopher in a tavern
    Law scholar for hopeless cases
    Examiner at the academy
    Genealogist who knows too much
    Student of insects`),
  performerJob: lines(`
    Singer
    Puppeteer
    Juggler
    Actress or actor of villains
    Fiddler at weddings and hangings
    Court jester
    Tightrope walker
    Storyteller who is paid not to finish
    Dancer
    Mimic
    Animal trainer with one old bear
    Stage magician without magic
    Composer
    Knife thrower looking for a partner
    Prompter who knows every role
    Strongman
    Writer of satirical songs
    Theater director without a theater
    Fire eater
    Ballad singer under a false name`),
  sailorJob: lines(`
    Captain of a small ship
    Helmsman
    Ship's cook
    Pilot of a dangerous river mouth
    Ship's carpenter
    Whaler who has seen enough
    Navigator
    Former pirate
    Lighthouse keeper
    Ferry captain
    Shipwrecked sailor who stayed
    Diver
    Ship's surgeon
    Sailmaker
    Harbor pilot
    Mutineer
    Deckhand on the run
    Captain whose ship was sold
    Figurehead carver
    Ship's cat keeper, officially`),
  hunterJob: lines(`
    Trapper
    Falconer
    Gamekeeper
    Tracker
    Wolf hunter
    Guide over the pass
    Forester
    Fur hunter
    Hermit in the woods
    Herb collector
    Honey hunter
    Keeper of a border stone
    Poacher turned gamekeeper
    Charter of animal paths
    Bear warden
    Hunter of one particular stag
    Reindeer herder
    Bird catcher
    Snake catcher
    Ranger of a forest that is growing`),
  healerJob: lines(`
    Village healer
    Surgeon
    Midwife
    Herbalist
    Bone setter
    Plague doctor
    Army medic
    Animal doctor
    Apothecary
    Dentist by force
    Nurse
    Healer of minds
    Brewer of tonics
    Doctor of a rich family
    Leech keeper
    Poison expert who became a healer
    Eye doctor
    Healer who was banned
    Head of a hospital with nine beds
    Keeper of a healing spring`),
  outcastJob: lines(`
    Beggar with a good memory
    Exile
    Escaped prisoner
    Former executioner
    Deserter
    Disgraced knight
    Last speaker of a language
    Leper, or so people think
    Runaway heir
    Scapegoat of an old scandal
    Madman, by general agreement
    Rag collector
    Former slave
    Child of a monster, people say
    Banished priest
    Gambler who lost a house, a name and a family
    Ghost, according to the register of deaths
    Survivor of a village that was burned for a reason
    Prophet to whom nobody listens
    Traitor of the last war`),

  build: lines(`
    Broad in the shoulders and soft in the middle
    Thin as a fence post
    Short, with very long arms
    Tall, and always bending down to people
    Sturdy and sunburned
    Delicate, like somebody made of paper
    Built like a door
    Compact and full of energy
    Gaunt, after a long illness
    Well fed, and proud of it
    Long-legged, like a heron
    Square in every direction
    Youthful, apart from the hands
    Graceful even when sitting
    Crooked from years of carrying
    Wiry, and never still`),
  hair: lines(`
    hair the color of wet sand
    a wild red beard or an equally wild red mane
    one long plait wound around the head
    silver hair, too early
    hair cut by somebody who was angry
    hair dyed {blue|green|red}, and growing out
    shiny black hair with a straight parting
    hair that stands up on one side
    a few hairs, each treated with respect
    curls full of {sawdust|flour|petals|ash}
    hair singed at the ends
    hair pinned up with {a smallThing}`),
  eyes: lines(`
    grey eyes that miss little
    eyes that laugh before the mouth does
    dark eyes with long lashes
    eyes reddened by smoke
    eyes the color of weak tea
    narrow eyes, always against the sun
    large eyes that make others talk
    eyes that never meet yours
    eyes that are older than the face
    amber eyes
    eyes with a ring of gold
    a glass eye that is a little too blue`),
  feature: lines(`
    ears that stick out
    hands that are never still
    a row of small scars, like tally marks
    a crooked smile
    eyebrows that meet
    a burn in the shape of {a sign}
    very white teeth
    a broken front tooth
    a tattooed {map|name|line of a song} around the wrist
    an old rope mark on the neck
    nails painted black
    a dimple that appears when {they} lies
    ink on the lips, from licking the quill
    a wooden hand, beautifully carved
    bandages that are changed daily
    a nose red from every wind
    a mole above the lip
    a face that one thinks one knows
    strong hands that hold things very lightly
    an earring made from {a tooth|a coin|a fish hook|a key}
    a missing earlobe
    one shoulder higher than the other
    a voice roughened by smoke
    a scent of {oranges|cloves|wet dog|lamp oil|fresh bread}`),
  clothes: lines(`
    a uniform of {their} own invention
    a shirt with somebody else's monogram
    layers of shawls
    work clothes with one expensive button
    a coat turned inside out
    white, and never a stain on it
    a fisherman's sweater in every weather
    a robe burned at the sleeves
    clothes borrowed from somebody larger
    striped trousers and no shame
    leather, patched with other leather
    mourning clothes, for somebody nobody remembers
    a belt with {2d6+6} small bags
    an embroidered waistcoat with one scene missing
    gloves, also at table
    wooden shoes, loud ones
    a wedding coat, every day
    a scarf that is longer than necessary
    a cloak pinned with {a smallThing}
    sensible clothes in senseless colors`),
  thing: lines(`
    {a smallThing} on a chain
    a stool, to be able to sit anywhere
    a basket with a lid, and something in it that moves
    an umbrella full of holes
    a dog that belongs to somebody else
    a bundle of unpaid bills
    a jar with something floating in it
    a bow that is never strung
    a bell on a string
    a small portrait, face down
    a cane that hides {a blade|a flute|a flask|nothing at all}
    an apple, for later
    a pouch of earth from home
    a rolled-up flag
    chalk, for marks that only some can read`),

  goal: lines(`
    To see {person} once more, and say nothing this time.
    To find out who the real parents were.
    To be buried at home, and to get there before it is necessary.
    To win one single time against {person}.
    To learn to read before anybody notices.
    To hold an office for one day, and correct one thing.
    To have the last word in a quarrel that is {2d10+5} years old.
    To collect all {1d6+6} parts of a broken {statue|window|crown|song}.
    To find a place where nobody asks questions.
    To clear the name of {relative}.
    To marry, be it only to surprise everybody.
    To see {Town}, of which a grandmother told stories.
    To warn {Known}, who does not want to listen.
    To stop drinking, starting tomorrow.
    To be invited to sit at the table, and not to stand behind it.
    To give back something stolen without being seen.
    To build something that will stand for a hundred years.
    To get rid of {a wonder} that always comes back.
    To find out what happened in the night that is missing from memory.
    To deliver a message whose receiver died {1d8+1} years ago.
    To become the person whom everybody already believes in.
    To save up for a boat, a small one, and leave.
    To prevent a marriage.
    To hear the truth about the war from somebody who was there.
    To see a promise kept that was made by {Known}.
    To forget. There are people who sell that.
    To find the other survivor.
    To outlive {person}, out of spite.
    L| To grow the largest pumpkin in the history of {Town}.
    L| To get an apology from a goose, or from its owner.
    L| To publish a book of poems that everybody begged not to be published.
    D| To find the five who were there that night. Two are left.
    D| To keep what is in the cellar asleep for one more year.
    M| To find the house from the dream. The key already exists.
    M| To be somewhere else when the clock strikes thirteen again.
    H| To hold the bridge, should it ever come to that again.
    H| To bring light to one place where nobody else will go.`),
  commonerGoal: lines(`
    To pay the rent once before it is asked for.
    To see a child become more than {they} did.
    To buy the field with the three oaks.
    To taste everything that the rich eat, once.`),
  merchantGoal: lines(`
    To be accepted by people who owe {them} money.
    To sell one thing that cannot be sold.
    To open a shop in every town between here and the sea.
    To retire, as soon as it is enough. It is never enough.
    To get a royal seal for the shop sign.`),
  soldierGoal: lines(`
    To find out whether the war was worth it.
    To bring a fallen comrade's ring to {their} family.
    To earn back a rank that was taken away.
    To train one pupil who survives.
    To see the enemy of those days, and have a drink.`),
  nobleGoal: lines(`
    To be loved by the people, or at least greeted.
    To end a feud without losing face.
    To find an heir who deserves it, which excludes the family.
    To burn certain letters before they are read.
    To be taken seriously by {their} own mother.`),
  mageGoal: lines(`
    To find out where a spell goes when it fails.
    To be admitted to the school that laughed.
    To keep a power under control that grows each {winter|year|full moon}.
    To speak with the voice that answers from the mirror.
    To prove that {person} stole the discovery.`),
  priestGoal: lines(`
    To find out whether the miracle was one.
    To forgive {person}, as the teaching demands.
    To fill the temple once, even if it takes free soup.
    To translate the last page of the holy book, which others advise against.
    To die as a saint, and live a little before that.`),
  criminalGoal: lines(`
    To be caught by nobody but the best.
    To get {relative} out of prison, with or without the wall.
    To find out which of the partners talked.
    To go straight. It is harder than expected.
    To rob {Known} out of principle.`),
  adventurerGoal: lines(`
    To be the first at a place, for once.
    To repay the one who cut the rope, in either sense.
    To find something that cannot be sold, and keep it.
    To bring everybody back this time.
    To find an end that is good enough for the song.`),
  villainGoal: lines(`
    To save everybody, whether they want it or not.
    To be stopped by somebody worthy.
    To turn a whole town into an apology.
    To prove that everybody can be bought, and to find the one who cannot.
    To become a god, or at least to take the place of {God}.
    To collect one thing from each of those who laughed.
    To make the dead vote.
    To end magic, all of it, at one stroke.
    To find the child who will defeat {them}, and bring it up well.
    To pay a debt with other people's lives, one at a time.
    To keep a promise that was made to something below {Town}.
    To win the last war by starting it.`),
  scholarGoal: lines(`
    To finish the great work before the money runs out.
    To find the source that everybody quotes and nobody has seen.
    To prove that {Town} was built on something else.
    To be quoted.
    To find the one error in the calendar.
    To meet a {beast} that can speak, for one short interview.
    {goal}`),
  performerGoal: lines(`
    To play before {Known}, and be paid for it.
    To write the song that everybody will hum without knowing by whom.
    To find the partner who vanished in the middle of a show.
    To leave the stage while they still clap.
    To perform a play that was forbidden {2d10+20} years ago.
    To hear one honest opinion.
    {goal}`),
  sailorGoal: lines(`
    To get back the ship, whatever it is called now.
    To find the island that was there, and then was not.
    To learn to live on land.
    To know who cut the anchor rope.
    To sail past the edge of the chart.
    To bring home the crew's names, at least the names.
    {goal}`),
  hunterGoal: lines(`
    To see the white {beast} once more, without a bow.
    To keep the roads out of the forest.
    To find out what frightens the animals.
    To track down the one who sets the iron traps.
    To need nobody until spring.
    To find a successor who can be quiet.
    {goal}`),
  healerGoal: lines(`
    To find a cure for {relative}.
    To find out why this illness skips every third house.
    To save more than {they} once failed to save.
    To get the secret of a remedy out of a dead teacher's notes.
    To treat {Known} and survive it.
    To open a hospital where nobody asks for money.
    {goal}`),
  outcastGoal: lines(`
    To be called by name again.
    To come home, just once, by daylight.
    To make {person} say in public what really happened.
    To find others like {them}.
    To burn the list on which the name stands.
    To be forgotten properly.
    {goal}`),

  relative: lines(`
    a grandfather
    a grandmother
    a stepsister
    a godchild
    a wife or husband
    a rival
    an uncle
    a niece
    a foster brother
    a comrade
    an apprentice`),
  vanished: lines(`
    left a note with one word on it
    was last seen on a ship
    went into {a ruinPlace} for a bet
    took another name
    was sent away by the family
    followed a light
    never came back from the market
    was chosen for something, and nobody says for what
    joined the other side
    went to look for {person}`),
  season: lines(`
    the longest night
    midsummer
    the next wedding in the house
    the first frost
    the thaw
    the next storm
    the day of the dead
    the return of the birds`),
  creditor: lines(`
    a woman who never raises her voice
    the crown
    {Society}
    somebody who is long dead, and whose heirs are not
    the own mother
    a mage who takes years instead of money
    half of the harbor`),

  background: lines(`
    {name} comes from {origin}. {turn} {now}
    Before all this there was {origin}, and {name} speaks of it only after the second glass. {turn} {now}
    In {origin} one learns to {lesson}, and {name} learned it well. {turn} {turn} {now}
    {turn} Until then {name} had lived in {origin} and expected to stay there. {now}
    People think {name} was always here. In truth {they} arrived {2d10+3} years ago from {Town}, with {a smallThing} and no explanation. {turn} {now}
    {name} tells three versions of {their} past. In the likeliest one {they} comes from {origin}. {turn} {now}
    As a child {name} wanted to become {childWish}. {turn} {now}
    {name} was brought up by {relative} in {origin}. {turn} {now}`),
  childWish: lines(`
    a knight
    a pirate
    a saint
    the best baker of all time
    a {beast}
    invisible
    a mage, like everybody
    the ruler of a very small land
    a bell ringer
    rich enough to be rude
    a singer
    somebody else's child
    a dragon, or at least its friend
    a judge`),
  origin: lines(`
    a lighthouse
    a village that had one rule too many
    a house with {1d8+4} aunts
    a circus that was always one day ahead of its debts
    the kitchens of a castle
    an island with one well
    a school for other people's children
    a family that moved every spring, always by night
    a ship, between two harbors
    a temple, left on the steps in a basket
    a prison, where the mother was the warden
    a prison, where the father was not the warden
    the quarter of the dyers, where the river has a new color each day
    a valley without a road
    a clan that no longer uses the name
    a rich house that became poor in one evening of cards
    an inn at a crossroads
    the workshop of a famous and terrible master
    a camp of refugees
    a colony of artists in an old mill
    a farmhouse beside a battlefield
    a graveyard, as the child of the keeper
    the palace, by the back stairs
    a town under siege
    a forest, more or less alone
    a caravan of salt traders
    a house in which nobody spoke after sunset
    a sect that expected the end of the world on a certain Tuesday
    a mining town whose mine was empty
    the household of a mage, as the one who cleans up`),
  lesson: lines(`
    sleep lightly
    say thank you and mean something else
    swim against the current
    tell good lies
    tell bad liars
    walk without a sound
    cook for forty
    hold the breath
    sign with another name
    wait
    laugh at the right moment
    hide money in three places
    read weather and moods
    take a blow
    pray loudly and think quietly
    find the second way out
    eat what there is
    treat wounds`),
  turn: lines(`
    At nineteen {they} inherited a debt, a donkey and a feud.
    Then {person} came through the door, and nothing was simple any more.
    A prank went wrong, and somebody died of it.
    {They} won {a wonder} at cards and lost it the same night. The winner was found dead.
    A wedding was called off one hour before it began, and {they} has not said by whom.
    {They} was taken for somebody else, and went along with it for a year.
    An army marched through and took the horses, the harvest and {their} brother.
    {They} found a body, and with it a letter that was addressed to {them}.
    A healer said that {they} had one year left. That was {1d10+4} years ago.
    One winter {they} was the only one who came back down from the mountain.
    {They} refused an order, and somebody else carried it out.
    An old stranger left {them} a house in {Town}, and nobody knows why.
    {They} became famous for a day, for something {they} did not do.
    Then the school was closed, and the teachers were led away in chains.
    {They} fell in love with the wrong side of a war.
    {They} signed something without reading it.
    For {1d4+1} years {they} was a prisoner. The guards still write at {season}.
    A dream came three nights in a row, and on the fourth day {they} packed.
    {They} betrayed {person}, for good reasons that sound worse each year.
    {They} went to sea for one season and stayed for ten.
    There was a trial. {They} was found innocent, and nobody believed it.
    {They} pulled a child out of a river. The child turned out to be important.
    A fever took {their} voice for a year, and {they} learned to listen.
    {They} gambled with {Known}, and won, which was the mistake.
    Somebody paid all {their} debts at once. The name on the receipt is {person}.
    The family business went to a younger brother, and {they} went out of the door.
    {They} uncovered a fraud at the temple, and was asked to leave by both sides.
    {They} spent a summer with {Society}, and does not speak of the autumn.
    One night {they} opened a door that had always been locked. It was empty. That was the worst.
    A plague came, and {they} was the one who had to close the gate.
    L| A letter meant for a duke reached {them} by mistake, and {they} went to the ball.
    L| {They} entered a cheese into a contest and was elected to the council. It is a long story.
    L| A goat ate the only proof of {their} noble birth.
    D| {They} came home one evening, and the village was still warm.
    D| {They} did what the soldiers asked, and showed them the house.
    D| {They} buried {1d4+2} people with {their} own hands, and was the only one who knew why.
    M| {They} got lost in the mist for an hour. At home a year had passed.
    M| One morning everybody in the house greeted {them} by another name. Only {they} remembers the old one.
    M| {They} met {themself} on a bridge, older, and was told to turn back.
    H| When the wall broke {they} stood in the gap until morning, with a shovel.
    H| {They} gave up {their} place on the last boat.`),
  now: lines(`
    Today {they} has a roof, two friends and a plan, and that is more than ever before.
    Now {they} tries to be a better person, on weekdays.
    {They} earns well these days, and looks over the shoulder more often.
    Since then {they} has changed the town four times and the name twice.
    Now {they} is respected, and waits for somebody to notice the mistake.
    {They} says that it is over. The packed bag under the bed says something else.
    These days {they} teaches others what nobody taught {them}.
    Now people ask {their} advice, and {they} gives it with a bad conscience.
    Now {they} drinks a little, works a lot, and answers no letters.
    {They} has settled down, in the way a cat settles on a fence.
    Since then {they} has kept a light in the window each night.
    Today {they} laughs about it, if the right people are in the room.
    It was the best thing that could have happened, {they} says, and looks out of the window.
    {They} has never told anybody here the whole story.
    Today {they} runs things from above {a workshop}, and the town pretends not to know.
    Now {they} is waiting. Ask for what, and the talk is over.
    {They} sends money home. It always comes back.
    Since then {they} owes {creditor}, and pays on time.
    {They} is happy, more or less, and distrusts it.
    Today {they} would do it all again, apart from one evening.
    {They} came here for a week, and the week is not over.
    Now {they} knows every stone here, and still has the accent of a stranger.`),
  workshop: lines(`
    bookbinder's shop
    chandler's store
    sailmaker's loft
    laundry
    fishmonger
    coffin maker
    candle shop
    brewery
    shop for musical instruments
    barber`),

  secret: lines(`
    {short} writes the anonymous letters that the whole town is talking about.
    {They} is married. Twice. In towns that are {2d6+2} days apart.
    {They} knows where {person} is buried, because {they} dug the hole.
    {Their} skill is not a skill. It is {a wonder}, and it is beginning to fail.
    {They} was sent here to kill somebody, and has made friends with them instead.
    The child that everybody takes for a nephew or niece is {their} own.
    {They} has a twin who takes over on certain days. Nobody has noticed the scar.
    {They} sold the plans of the town's defenses, years ago, when they seemed worthless.
    {They} can hear what {person} thinks, and only {person}.
    {They} bought the title. The papers are excellent.
    {They} hides a deserter in the attic, and the deserter is the enemy's {prince|general|cook}.
    {They} made up the saint to whom half of the village now prays.
    {They} is the one who rings the bell at night.
    {They} still works for {Society}, and every report is a little shorter than the last.
    {They} has found gold on land that belongs to the temple.
    {They} was the last to see {Known} alive, and has kept the glove.
    {They} owes {their} good luck to a fox, and feeds it on a grave.
    {They} stole a dead person's name. The family has just arrived in town.
    {They} is not ill at all. The illness keeps certain people away.
    {They} started the rumor that everybody is now afraid of, and it has come true.
    {They} keeps the real book of accounts. The other one is for the tax collector.
    {They} poisoned a well, believing it was medicine.
    {They} lets a prisoner go each year, and replaces them with a name.
    {They} has read the will. Nobody will like it.
    {They} was replaced as a baby, and the other child is {Known}.
    {They} has a map tattooed on the back, and has never been able to read it.
    {They} ate at the table of the enemy, and it was the best evening of {their} life.
    {They} knows the day of {their} death. It is a {Monday|Thursday} at {season}.
    {They} once sold a dream to a stranger, and has not slept properly since.
    {They} set up the robbery in which {they} was the victim.
    {They} wrote the law under which {relative} was sentenced.
    {They} is paid by both sides, and has lost track of which one is right.
    L| {They} cannot stand {their} own famous {soup|beer|cheese}, and has never eaten it.
    L| {They} lost the town's sacred {cup|bell|hat} in a game, and a copy made of painted wood has hung there since.
    L| {They} talks about war wounds. It was a chair.
    L| {They} is the masked poet who insults everybody, {themself} included.
    D| Something in the cellar calls {them} by {their} childhood name, and {they} has begun to answer.
    D| {They} keeps {relative} alive with something that has to be fetched from other people.
    D| Each year somebody has to go into the lake, and it is {they} who draws the name.
    D| {They} killed the real {short} on the road and liked the life that was in the bags.
    M| {They} has no reflection on {Mondays|rainy days}, and stays at home.
    M| {They} finds notes in {their} own hand, with dates that are yet to come.
    M| {They} was found as a child in a room without a door.
    M| {Their} shadow sometimes leaves a moment later than {they} does.
    H| {They} is the nameless giver who has kept the orphanage alive for years.
    H| {They} took the blame for {person}, and would do it again.`),

  hook: lines(`
    {short} buys the whole party a meal and asks for nothing. That is the strange part.
    {short} has seen a wanted poster with one of their faces, and has hidden it. So far.
    {short} has to be at {a place} by {season}, and the road is closed.
    {short} has invented a past with the party in it, and now needs them to play along.
    {short} is selling something that was stolen from the party a year ago.
    {short} looks for witnesses who have seen nothing.
    {short} has inherited {a wonder}, and would like to be rid of it by tonight.
    {short} challenges the party to a harmless contest, and someone has bet far too much on it.
    {short} has received a threat that quotes something a member of the party said yesterday.
    {short} leaves town in a hurry and gives the party a key.
    {short} asks them to deliver an apology. The receiver is armed.
    {short} mistakes one of them for {person}, and is very, very afraid.
    {short} wants to learn something that only one of the party can teach.
    {short} has lost a wager and must obey the party for a day.
    {short} claims that the party will save {their} life this evening, and will not say how {they} knows.
    {short} needs somebody to sit beside {them} at a family dinner.
    {short} is writing down the deeds of the party, and some of them have not happened yet.
    {short} needs an alibi for last night, and offers one in exchange.
    {short} has the only room, the only boat or the only cure, and wants a favor for it.
    {short} pays them to break into {their} own house.
    {short} warns them not to go to {Town}, and asks them to take a parcel there.
    {short} is being followed by a child who never says a word.
    {short} offers the party a share in a mine, a ship or a mistake.
    {short} collapses in front of them, and whispers the name of {Known}.
    {short} bought {a smallThing} at the market, and since then strangers bow to {them}.
    {short} swears that the party has met {them} before, and describes it in detail.
    {short} has to choose between {person} and the truth, and wants somebody else to choose.
    {short} looks for people whom nobody would miss. {They} at least says so openly.
    {short} needs a party that looks dangerous, and hopes that they are not.
    {short} has found the diary of somebody who describes the party's next days.
    L| {short}'s pig has eaten a contract, and a court wants to question it.
    L| {short} needs a judge for the contest of soups, preferably one with armor.
    D| {short} asks them to lock {them} in tonight, whatever {they} says later.
    D| {short} sells {their} house for one coin, and only to people who have no children.
    M| {short} greets them as old friends. Tomorrow {they} will not know them.
    M| {short} gives back a cloak that one of them has not lost yet.
    H| {short} stands alone before an angry crowd, and will not step aside.
    H| {short} wants to cross the front line to fetch the wounded, of both sides.`),
} satisfies Record<string, string[]>;
