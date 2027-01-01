// What people are like. All of it is written for Eä and belongs to no setting.
import { lines } from "./write";

export const PEOPLE = {
  // ---- what they do ----
  commonerJob: lines(`
    Ferry keeper
    Beekeeper
    Gravedigger
    Miller
    Baker
    Washer of wool
    Shepherd
    Midwife
    Candle maker
    Cooper
    Roof thatcher
    Charcoal burner
    Stable hand
    Net mender
    Brewer
    Rat catcher
    Lamplighter
    Bell ringer
    Well digger
    Cobbler
    Herb gatherer
    Carpenter
    Potter
    Messenger`),
  merchantJob: lines(`
    Spice trader
    Seller of old books
    Cloth merchant
    Horse dealer
    Moneylender
    Wine merchant
    Dealer in curiosities
    Salt trader
    Ship owner
    Jeweler
    Fur trader
    Pawnbroker
    Map seller
    Caravan master
    Grain merchant
    Auctioneer`),
  soldierJob: lines(`
    Captain of the watch
    Gate guard
    Veteran of a lost war
    Scout
    Bodyguard
    Sergeant
    Crossbow instructor
    Deserter
    Standard bearer
    Jailer
    Mercenary
    Border rider
    Siege engineer
    Quartermaster`),
  nobleJob: lines(`
    Youngest heir of a poor house
    Head of an old house
    Ambassador
    Judge
    Keeper of the seal
    Collector of taxes
    Patron of the arts
    Regent for a child
    Last of a family of heroes
    Exiled courtier
    Master of the hunt
    Royal cousin
    Landowner
    Chamberlain`),
  mageJob: lines(`
    Court mage
    Hedge witch
    Student who was sent away
    Maker of charms
    Reader of stars
    Summoner
    Keeper of a forbidden library
    Weather worker
    Illusionist on the stage
    Healer with strange methods
    Enchanter of blades
    Rune carver
    Collector of curses
    Dream reader`),
  priestJob: lines(`
    Keeper of a small shrine
    High priest
    Wandering preacher
    Healer of the poor
    Novice
    Confessor of the powerful
    Singer of hymns
    Hunter of heretics
    Hermit
    Copier of holy books
    Keeper of the dead
    Oracle
    Temple guard
    Pilgrim without an end`),
  criminalJob: lines(`
    Cutpurse
    Smuggler
    Forger
    Fence
    Burglar
    Con artist
    Head of a gang
    Poisoner
    Card cheat
    Blackmailer
    Grave robber
    Spy for hire
    Pirate
    Informer`),
  adventurerJob: lines(`
    Treasure hunter
    Monster hunter
    Guide through the wilds
    Sword for hire
    Explorer of ruins
    Bounty hunter
    Wandering duelist
    Singer of old tales
    Last of a broken company
    Finder of lost people
    Mapmaker
    Bearer of a family oath`),
  villainJob: lines(`
    Warlord
    Leader of a cult
    Adviser who rules from behind the throne
    Necromancer
    Betrayed general
    Merchant of war
    Judge who sells verdicts
    Prophet of the end
    Heir to a fallen throne
    Alchemist without limits
    Hunter of the chosen
    Lord of the underworld`),

  // ---- what one sees ----
  appearance: lines(`
    {build}, with {hair} and {feature}. Wears {clothes}.
    {build}, with {feature}. Wears {clothes}. Never goes without {thing}.
    {hair}, {eyes} and {feature}. Wears {clothes}.
    {build}. What one remembers is {feature}. Wears {clothes}.`),
  build: lines(`
    Tall and thin
    Short and broad
    Small and quick
    Heavy, but light of step
    Strong and a little bent
    Slender and very upright
    Round and restful
    Bony, all elbows and knees
    Of middle height and easy to overlook
    Large enough to fill a doorway
    Lean like a runner
    Old, but not weak`),
  hair: lines(`
    grey hair in a long braid
    hair cut short with a knife
    black curls tied with a red cord
    thinning hair combed with care
    hair as white as salt
    a shaved head
    copper hair that is never tidy
    dark hair with one white lock
    hair hidden under a cloth
    long hair full of small beads`),
  eyes: lines(`
    pale eyes that hardly blink
    tired eyes
    eyes of two colors
    warm brown eyes
    eyes that look past you
    one clouded eye
    quick eyes that count everything
    very green eyes`),
  feature: lines(`
    a scar from ear to chin
    hands stained with ink
    a nose that was broken twice
    a missing finger
    a small tattoo of {a beast} behind the ear
    burn marks on both arms
    a gap between the front teeth
    a limp that gets worse in the rain
    rings on every finger
    a voice much deeper than expected
    freckles everywhere
    a laugh that is too loud
    a faint smell of {smoke|herbs|horses|the sea|old paper}
    teeth of silver
    a birthmark in the shape of {a sign}
    perfect posture`),
  clothes: lines(`
    a coat with too many pockets
    good clothes that were mended often
    plain grey wool
    a cloak in the colors of {a beast} hunter
    boots worth more than all the rest
    black from head to foot
    clothes of a fashion long gone
    a leather apron over everything
    bright colors that do not match
    an old uniform without its badges
    a travelling cloak, still dusty
    silk, even on muddy days
    a hat with {a beast} feather
    furs, whatever the weather`),
  thing: lines(`
    a walking stick with a silver head
    a ring of keys that open nothing in town
    a worn book without a title
    a small locked box
    a knife made for peeling fruit
    a flute
    a set of bone dice
    a letter with a broken seal
    a pocket full of seeds
    a tame {crow|rat|ferret|lizard|toad}
    an hourglass that runs too slowly
    a coin with a hole in it
    half of a medallion`),

  personality: lines(`
    {good} and {bad}. {habit}.
    {good}, but {bad} when {trigger}. {habit}.
    Seems {bad} at first and is {good} once trust is won. {habit}.
    {good} towards {whom}, {bad} towards everybody else. {habit}.`),
  good: lines(`
    patient
    generous
    honest to a fault
    curious
    calm
    brave
    funny
    loyal
    careful
    warm
    clever
    stubborn in a good cause
    polite
    full of plans
    a good listener
    forgiving`),
  bad: lines(`
    greedy
    proud
    suspicious
    short of temper
    lazy
    jealous
    careless with secrets
    cold
    cowardly
    quick to judge
    vain
    bitter
    reckless
    sly
    gloomy
    impossible to please`),
  trigger: lines(`
    money is involved
    somebody mentions the war
    a child is in danger
    it gets dark
    contradicted
    the past comes up
    somebody with a title gives orders
    drinking
    others laugh
    hungry`),
  whom: lines(`
    children
    animals
    strangers
    old people
    the rich
    soldiers
    fellow {drinkers|travellers|workers}
    the family`),
  habit: lines(`
    Hums an old song while thinking
    Never sits with the back to a door
    Answers questions with questions
    Counts steps without noticing
    Gives everybody a nickname
    Speaks very quietly when angry
    Collects {buttons|feathers|proverbs|keys|debts}
    Always offers food first
    Cannot tell a lie without smiling
    Writes everything down
    Talks to the {beast} that lives on the roof
    Knocks on wood three times before every journey
    Ends most sentences with “so they say”
    Cleans already clean things
    Remembers every face and no name
    Bets on everything`),

  // ---- what they want ----
  goal: lines(`
    To find {relative} who {vanished}.
    To buy back the family's {house|ship|land|good name}.
    To be remembered for one great deed.
    To leave this place before {season}.
    To pay a debt to {creditor} without anybody knowing.
    To prove that {official} took bribes.
    To finish the work that a teacher left behind.
    To be left in peace, at any price.
    To see the sea once more.
    To find out who sends the letters that arrive every {new moon|winter|feast day}.
    To gather enough money for {relative}'s {healing|freedom|wedding|studies}.
    To be forgiven by {relative}.
    To win a place in {a society}.
    To find a worthy heir for a trade that is dying out.
    To break a promise without paying the price.`),
  commonerGoal: lines(`
    To build a house with real windows.
    To keep {relative} out of the army.
    {goal}
    {goal}
    {goal}`),
  merchantGoal: lines(`
    To own the only {trade} trade on the road.
    To ruin a rival who once laughed.
    To find the route that an old map shows.
    {goal}
    {goal}`),
  soldierGoal: lines(`
    To find the officer who gave the last order.
    To get everybody in the company home alive.
    To never draw a blade again.
    {goal}
    {goal}`),
  nobleGoal: lines(`
    To marry for love, against the will of the house.
    To hide how empty the treasury is.
    To win back the favor of the court.
    {goal}
    {goal}`),
  mageGoal: lines(`
    To repeat an experiment that worked only once.
    To find the second half of a torn spellbook.
    To undo one spell, cast long ago.
    {goal}
    {goal}`),
  priestGoal: lines(`
    To hear the god's voice again.
    To rebuild a shrine that everybody has forgotten.
    To save one soul that does not want to be saved.
    {goal}
    {goal}`),
  criminalGoal: lines(`
    To do one last job and disappear.
    To take over from the current boss.
    To steal back what was stolen first.
    {goal}
    {goal}`),
  adventurerGoal: lines(`
    To find the ruin that the others never came back from.
    To see every corner of the map.
    To lay a dead friend's sword where it belongs.
    {goal}
    {goal}`),
  villainGoal: lines(`
    To bring back {relative} from the dead, whatever it costs others.
    To unite all lands under one rule, because nobody else will end the wars.
    To open what was sealed under {a wonder}.
    To make {official} kneel in public.
    To live for ever.
    To erase one day from the memory of the world.
    To take the throne that was promised.
    To punish the town that looked away.`),

  relative: lines(`
    a brother
    a sister
    a daughter
    a son
    a father
    a mother
    a twin
    an old love
    a childhood friend
    a former teacher`),
  vanished: lines(`
    went to sea and never wrote
    was taken by soldiers
    joined a cult
    walked into the {wood|mist|hills} one night
    left with a stranger
    was sold to pay a debt
    is said to be dead`),
  season: lines(`
    the first snow
    the harvest
    the spring storms
    the next full moon
    the next market day`),
  creditor: lines(`
    a smuggler
    the temple
    a noble house
    somebody who is not quite human
    a very patient banker
    an old comrade`),

  // ---- background, secrets, ways in ----
  background: lines(`
    Born in {origin}, {name} learned early to {lesson}. {turn} {now}
    {name} grew up in {origin}. {turn} {now}
    Nobody here knows much about {name}, except that {they} came from {origin}. {turn} {now}
    The family has always lived here. {name} is the first who wanted more. {turn} {now}`),
  origin: lines(`
    a fishing village that no longer exists
    a house full of brothers and sisters
    a travelling theater
    an orphanage run by {strict|kind|greedy} priests
    a rich house, as the child of a servant
    a mining camp
    a border town that changed rulers four times
    the poorest street of a large city
    a lonely farm
    a monastery
    a caravan, somewhere on the road
    a family of soldiers`),
  lesson: lines(`
    stay quiet and listen
    work before sunrise
    read faces
    trust nobody with a title
    share everything
    run fast
    bargain
    keep promises
    fight for a place at the table`),
  turn: lines(`
    Then a {fire|flood|plague|hard winter} took everything in one night.
    At sixteen {they} ran away with {an old love|a childhood friend|a circus|a travelling theater}.
    A stranger paid for {their} training and never said why.
    The war took {their} youth, and it still wakes {them} at night.
    One wrong word to {official} ended a good career.
    A lucky find in {a ruinPlace} changed everything.
    {They} was blamed for a theft that somebody else had committed.
    After a great love ended badly, {they} started again from nothing.
    An illness should have killed {them}. Since then {they} sees things differently.
    {They} once saved {official}, and has lived on that story ever since.`),
  now: lines(`
    Today people come to {them} with their troubles, and {they} seldom sends anybody away.
    Today {they} knows everybody, and everybody thinks they know {them}.
    Now {they} lives alone above {a workshop}.
    {They} has been here for {2d10+1} years and still says it is only for a while.
    These days {they} sleeps badly and works too much.
    Life is quiet now. {They} does not expect that to last.
    Some respect {them}, some owe {them} money, and a few do both.`),
  workshop: lines(`
    bakery
    stable
    tavern
    dyer's workshop
    shop that is always closed
    smithy
    chandlery`),

  voice: lines(`
    Speaks slowly, and finishes other people's sentences.
    Whispers, so that everybody leans closer.
    Uses long words, some of them wrongly.
    Talks fast and touches your arm.
    Leaves long pauses and enjoys them.
    Swears like a sailor and apologizes each time.
    Sounds bored until money is mentioned.
    Tells every story as if it happened yesterday.
    Always speaks of “we” and never explains who that is.
    Laughs before the joke.
    Looks at your hands, not at your face.
    Repeats the last word you said. Said.`),

  secret: lines(`
    {short} is not the real name. The real one is on a wanted poster two towns away.
    {They} sends half of {their} money to {a place} and tells nobody.
    {They} saw who killed {official}, and is paid to stay silent.
    {They} cannot read, and goes to great lengths to hide it.
    {They} is the last descendant of a family that everybody believes dead.
    {They} reports everything {they} hears to {a society}.
    {They} once left a friend to die, and that friend has come back.
    {They} keeps {a wonder} under the floor and does not know what it is.
    {They} is being followed by {a beast} that nobody else can see.
    {They} made a bargain with something in {a ruinPlace}. The price is due at {season}.
    {They} is slowly losing {their} memory and writes everything down at night.
    {They} is in love with the one person who wants {them} dead.
    {They} set the fire that made {them} a hero.
    {They} has been dead for a year. Nobody has noticed yet, and neither has {they}.`),
  hook: lines(`
    {short} recognizes one of the party, or believes so.
    {short} needs somebody to carry a sealed letter, and to ask no questions.
    {short} is arrested in front of the party and throws them {a smallThing}.
    {short} offers a good price for something the party carries.
    {short} has a map, but only half of it.
    {short} is found unconscious with the party's name on a scrap of paper.
    {short} bets that nobody dares to spend a night in {a ruinPlace}.
    {short} hires the party to follow somebody. That somebody has hired a guard as well.
    {short} asks for help, and lies about the reason.
    {short} owes money to the same people as the party.
    {short} swears that {relative} was replaced by a stranger with the same face.`),
} satisfies Record<string, string[]>;
