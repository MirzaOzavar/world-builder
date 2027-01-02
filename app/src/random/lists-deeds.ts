// More quests and objects.
import { lines } from "./write";

export const DEEDS = {
  // ---- quests ----
  rescueName: lines(`
    The Child from {Town}
    One Too Few
    The Seventh Cell
    {lastName}'s Ransom
    Down Where the Bells Are
    The {beast} and the Bride
    A Light in the Mine`),
  huntName: lines(`
    What Came Down from the Hills
    {lastName}'s {beast}
    The Price on a Head
    Tracks That End
    The Thing in the Corn
    The {beast} That Could Not Die
    A Bell for the {beast}`),
  mysteryName: lines(`
    The Woman Who Was Buried Twice
    Nine Guests, Eight Chairs
    The Last Page
    The Clock of {Town}
    Somebody Else's Shadow
    The Honest Liar
    {lastName}'s Will
    The House That Was Not There`),
  escortName: lines(`
    The Reluctant Heir
    The Wagon That Hummed
    Five Days to {Town}
    The Witness
    A Bride for {Town}
    The {beast} on a Leash
    Fragile`),
  heistName: lines(`
    The Empty Crown
    Eleven Minutes
    {lastName}'s Safe
    The Wedding Gift
    The Forger's Daughter
    The {beast} of Glass
    Up the Chimney
    Somebody's Birthday`),
  exploreName: lines(`
    The Stairs in the Lake
    The Island That Was Not There
    {lastName}'s Last Map
    North of Everything
    The Door in the {Color} Cliff
    The Forest Inside the Hill
    The Second Moon
    As Far As {Town}, and Then On`),
  defendName: lines(`
    The Wall of {Town}
    Until the Morning
    Forty Farmers
    The Night of the {beastsOf}
    The Last Bridge
    Hold the Mill
    The Siege of {Town}
    Nobody Gets Through`),
  peaceName: lines(`
    The Third Chair
    A Wedding in {Town}
    Two Flags, One Well
    The {Color} Treaty
    Words and Knives
    The Feud of {lastName} and {lastName}
    The Hostage Supper
    Salt and Bread`),
  escapeName: lines(`
    The Wrong Side of the Door
    The Tower of {Town}
    Before They Count Again
    Out by {Sunrise|Midnight|Morning}
    The Galley
    The Guests of {lastName}
    Forty Feet of Rope
    The Kind Jailer`),
  contestName: lines(`
    The Tournament of {Town}
    The {Color} Cup
    The Race to {Town}
    The Night of Riddles
    Winner Takes the Crown
    The Great Hunt
    A Duel of Cooks
    The Ninth Round`),
  curseName: lines(`
    The Curse of {Town}
    Asleep for a Hundred Days
    The {Color} Mark
    What the Well Wants
    The {beast} Who Was a Duke
    The Song That Will Not Stop
    Seven Years of Winter
    {lastName}'s Bargain`),

  rescueAsk: lines(`
    {person} was arrested in {Town} under another name, and {giver} needs them free before the mistake is noticed.
    A mine has collapsed. {giver} says that {1d6+2} people are alive down there, and that the owner has stopped the digging.
    {giver}'s child follows a wandering troupe, happy and willing, and does not blink any more.
    {person} has been a hostage for {1d4+1} years, and now {giver} has lost what paid for their safety.
    A ship lies on a reef off {Town}. {giver} wants one person from it, and only one, before the storm.
    {giver} has found out that {relative}, mourned for {2d6+2} years, is being kept in {a place}.
    The bridge fell, and {person} sits on the last pillar. {giver} promises anything, and it is raining.`),
  huntAsk: lines(`
    {person}, once a friend of {giver}, has become something else, and comes home on certain nights. {giver} wants it to be quick.
    {giver} breeds {beasts}. One of them has got out, and it was the clever one.
    A bounty of {2d6*25} gold hangs on every door in {Town}, and {giver} offers the same again if the target is brought in alive.
    Three hunters have gone after {a beast} that nobody sees twice. {giver} wants the hunters back, and the animal left in peace.
    Somebody hunts people for sport near {Town}. {giver} suggests that the party look like easy prey.
    {giver} needs the heart of {a beast} for a remedy. There is only one left, and it is as old as the town.
    Pirates, {1d4+1} ships of them, hide among the islands. {giver} can supply a ship and one traitor.`),
  mysteryAsk: lines(`
    {giver} receives letters from {relative}, who has been dead for a year, and the letters know what happened yesterday.
    A body was found in {a ruinPlace}, in clothes of a fashion that is {2d10*10} years old, and it is still warm. {giver} will not call the watch.
    {person} is poisoned at every dinner, a little. {giver} wants to know by whom, without spoiling the dinners.
    All portraits of {Known} in {Town} have been stolen, and only the portraits. {giver} is the next owner on the list.
    {giver} has lost one week. Everybody else remembers it, and nobody wants to talk about it.
    The bell of {Town} rang in the night, and {1d6+2} people got up, left and have not been seen since. {giver} was held back by a dog.
    Somebody confesses to a murder that has not happened. {giver} is the one who is to be the victim.
    {giver} has bought a house with {2d4+6} windows. From outside there is one more.`),
  escortAsk: lines(`
    {giver} must bring a witness to court in {Town}. {2d4+2} people would rather have no trial.
    The remains of {official} are to go home, with honors. {giver} says that the coffin knocks, and that one should not answer.
    {giver} wants {beasts}, {1d4+1} of them, taken to {a place}, alive, on foot.
    {person} is {1d4+5} years old, will rule a land one day, and does not want to go. {giver} pays in advance.
    {giver} sends out three coaches, and only one is the real one. The party is not told which.
    Pilgrims, {2d6+6} of them, want to cross {a ruinPlace}. {giver} has sworn that nobody will carry a weapon.
    {giver} has to be in {Town} by {season}, and has made enemies in every town on the way.`),
  heistAsk: lines(`
    {giver} wants one page cut out of a book in the archive of {Town}. The book is never alone.
    There is an auction in {Town}. {giver} wants {a wonder} to be bought, paid for, and gone before the money is counted.
    {giver} plans to rob {Society}, who rob everybody else. The plan is good. It needs {1d4+2} fools.
    {giver} wants something put into a vault, and nobody may notice that it is there.
    The crown of {Town} is a copy, and {giver} has the real one. They must be exchanged before the coronation.
    {person} wears the key around the neck, day and night, and is the best swordfighter in {Town}. {giver} knows a weakness.
    {giver} wants a prisoner stolen, along with the cell door.`),
  exploreAsk: lines(`
    {giver} has dreamed of {a ruinPlace} for {1d6+2} months, and has drawn the way. Everything on the drawing has been right so far.
    A river has changed its course and left behind a road, paved, leading down. {giver} wants to know where to.
    {giver} sent {2d6+4} people to the far side of the mountains. Their reports still arrive, and have got very strange.
    An island has come up in the lake of {Town}. {giver} has a boat, a flag and no patience.
    {giver} pays {2d6*10} gold for every mile beyond the last name on the map.
    The old road to {Town} is shorter by a week. {giver} would like to know why it was given up.
    {giver} owns half of a map. The other half has been tattooed on {person}, who ran away.`),
  defendAsk: lines(`
    {2d6+10} raiders will be back at {season}. {giver} has pitchforks, a wall with a hole in it and {1d6+4} days.
    {giver} asks the party to guard a house for one night, and has removed every mirror from it.
    The bridge has to hold until everybody is across, says {giver}, and that will take until dawn.
    Something comes out of the water near {Town} each night, a little further each time. {giver} has marked the spots.
    {giver} owns the last well that is still clean, and everybody knows it.
    A witness, a child and {a smallThing} are in the chapel. {giver} has barred the door, and outside they light torches.
    {giver} believes that {Known} will be attacked at the feast, and that {Known} will laugh at any warning.`),
  peaceAsk: lines(`
    Two families in {Town} have fought for {2d10+10} years over a tree. {giver} wants them at one table, without the knives.
    {giver} has to marry somebody from the other side by {season}, and asks the party to find out whether that would be a mistake.
    An envoy has been murdered on the way to the talks. {giver} needs somebody who can play the envoy.
    {beasts} and villagers fight over the same valley. {giver} swears that the animals have sent somebody to talk.
    {giver} wants {person} and {person} to sign the same paper. Each will sign second, and neither first.
    The war is over, but {1d4+1} villages have not believed it. {giver} sends the party with a flag and no escort.
    {Society} and the temple both claim {a wonder}. {giver} has to judge, and would like to survive it.`),
  escapeAsk: lines(`
    The party wakes up in a cell beside {giver}, who has a plan, a spoon and {1d6+4} years of experience.
    {giver} has locked everybody in the inn and swallowed the key. Outside something is trying the shutters.
    The ship is sinking, the boats are gone, and {giver} knows that there is an air shaft.
    {giver} invited the party to a wonderful feast, {1d4+2} days ago. It is time to admit that nobody can leave.
    The party is accused of murder in {Town}. {giver} knows that it is a lie, a back gate, and the time when the guards change.
    The labyrinth below {Town} closed behind them. {giver} has lived here for a while, and asks what year it is.`),
  contestAsk: lines(`
    The winner of the tournament may ask {Known} for one thing. {giver} needs a champion, and does not care about fairness.
    {giver} has entered the party in a race to {Town}, without asking. The stake is {giver}'s house.
    Every {1d4+6} years {Town} holds a contest of riddles. The losers stay. {giver} lost a brother there.
    {giver} has to cook for {Known}, against the best cook in the land, and has burned both hands.
    A will says that the heirs must spend three nights in {a ruinPlace}. {giver} is allowed to bring friends.
    {giver} bets {2d6*50} gold that the party will lose, and asks them, as a friend, to make it look real.`),
  curseAsk: lines(`
    Nobody in {Town} can leave. Whoever walks out through one gate comes back in through the other. {giver} has tried it {2d10+10} times.
    {giver} gets a day younger each day, and is running out of time in the wrong direction.
    Whoever speaks the name of {person} forgets the own one. {giver} has written it down, and the paper is going around.
    The {beast} at the gate says that it is {Known}. {giver} believes it, since it is so rude.
    {giver} took {a smallThing} from a grave as a child. Since then somebody has stood at the foot of the bed each night, a little closer.
    All of {Town} has fallen asleep, apart from {giver}, who has not slept since.
    The last of every generation in {giver}'s family turns to stone at {season}. {giver} is an only child.`),

  obstacle: lines(`
    The map is right, but it was drawn in a mirror.
    {person} offers twice as much if the party fails, and is very pleasant about it.
    There is a law against it, and a judge who loves that law.
    It can only be done on one night, and there is a feast on that night.
    The bridge, the ferry and the pass all belong to {Society}.
    Somebody has already told the other side everything.
    A child has followed the party and refuses to go home.
    The one who has the key does not know it, and must not find out.
    A plague flag hangs at the only inn.
    Half of the locals depend on things staying as they are.
    The place is holy, and visitors must be unarmed, barefoot and silent.
    Somebody must stay behind, and the place chooses who.
    {Known} takes a personal interest, and sends gifts.
    It rains, it has rained for {1d6+3} days, and the cellar where everything lies is filling up.
    The guide is good, cheap and in love with somebody on the other side.
    Another group wears the same clothes as the party and is ahead of them everywhere.
    What is needed is in use. Somebody lives in it.
    Everybody tells the truth, and none of it fits together.`),
  twist: lines(`
    {giver} is the one they are warned about.
    It has been done before, by the parents of somebody in the party.
    The thing they are after is asking for help as well.
    {giver} died a while ago. Somebody else has the clothes, the voice and the problem.
    The enemy has the better arguments.
    What is to be found was never lost. It was hidden from {giver}.
    The reward belongs to the person whom they are sent against.
    Everybody in town knows, and has decided to be ashamed in silence.
    If they succeed, {Known} falls, and with {Known} the peace.
    {giver} has made a bet on the outcome.
    There are two of them. Twins, copies or something worse.
    It is a test for a much worse job.
    {giver} tells the truth about everything, apart from the date. It happened {2d6+3} years ago.
    The danger has been paid for by {official}, month by month, with receipts.
    Somebody in the party has met the culprit, and liked them.
    It can only be solved by leaving something alone.
    {giver} would like to be stopped, and cannot say so.
    The monster is the last one who knows the way.
    It was love, and it still is, and that makes it harder.
    Whoever finishes it takes the place of the one who began it.`),
  reward: lines(`
    {2d6*10} gold, in {trade}, since coins leave traces
    A ship, small, leaking and entirely theirs
    The right to be heard by {Known}, once, without being interrupted
    A pardon, with an empty line for the name
    {a wonder}, which {giver} would like to see gone
    Land: {2d6+4} acres, a swamp and a title that goes with it
    A teacher for something that cannot be learned anywhere else
    {3d6*10} gold, and {giver}'s silence about the party's last adventure
    A song that will make them famous, for better or worse
    Membership in {Society}, which cannot be given back
    A letter of recommendation that opens one door and closes three
    {1d4+1} horses of a breed that is not for sale
    The answer to one question, from somebody who knows
    An heirloom: {wonderSmall}
    A debt is forgotten. They did not know that they had it
    A grave with a view, paid for in perpetuity`),
  ignored: lines(`
    {person} tries in their place, and there is a funeral at {season}.
    Nobody reproaches them. People only stop talking when they come in.
    {Society} takes care of it, and now owns the town.
    It gets worse by about one house a week.
    {giver} sells everything, hires worse people, and then it is {giver} who has to be stopped.
    The truth comes out anyway, in the version that harms them most.
    It spreads to {Town}, where they have friends.
    {Known} blames the weather, then the strangers, then the party.
    The child of {giver} sets out alone, with a kitchen knife.
    Everything turns out well, apparently. In {1d4+1} months they understand why that was bad.
    A border closes, and the road home with it.
    The same request comes again in the next town, from somebody else, in the same words.`),

  // ---- objects ----
  weaponThing: lines(`
    crossbow
    sabre
    mace
    sickle
    throwing knife
    halberd
    whip
    trident
    hunting knife
    flail`),
  armorThing: lines(`
    pair of boots
    gorget
    scale coat
    buckler
    great helm
    pair of greaves
    quilted jacket
    belt of plates`),
  jewelThing: lines(`
    signet ring
    diadem
    string of beads
    locket
    ear cuff
    hairpin
    anklet
    chain of office`),
  bookThing: lines(`
    cookbook
    register of births
    bestiary
    travel journal
    grammar
    book of hours
    songbook
    herbal
    logbook
    children's book`),
  toolThing: lines(`
    pair of scissors
    music box
    spinning wheel
    spyglass
    weighing scale
    door knocker
    quill
    pair of dice
    kettle
    umbrella
    lock
    weathervane`),
  potionThing: lines(`
    silver flask
    gourd with a stopper
    thimble of glass
    bundle of herbs for a tea
    lozenge wrapped in paper
    candle whose smoke is inhaled
    bar of soap`),
  clothingThing: lines(`
    cloak
    pair of gloves
    hat
    wedding dress
    pair of shoes
    scarf
    belt
    mourning veil
    traveling coat
    nightshirt
    apron`),
  instrumentThing: lines(`
    lute
    violin
    drum
    horn
    harp
    hurdy-gurdy
    set of pipes
    tambourine
    hand bell
    singing bowl
    zither`),
  relicThing: lines(`
    finger bone in a casket
    splinter of an altar
    cup
    shroud
    lamp that was lit by a saint
    staff
    nail
    blindfold
    statuette
    bell rope
    stone from the first temple`),
  paperThing: lines(`
    map
    letter
    treaty
    will
    deed of ownership
    sheet of music
    wanted poster
    page from a diary
    contract
    star chart
    family tree`),
  material: lines(`
    horn
    copper, polished by many hands
    white leather
    petrified wood
    iron from a fallen star
    woven hair
    volcanic glass
    silver and grief, as an inscription says
    ivory that no known animal has
    oak from a gallows
    blue enamel
    lead, painted to look like gold
    spider silk
    jade
    clay, fired only once
    brass from a melted bell`),
  detail: lines(`
    The initials of {person} are scratched into it, and below them, in another hand, “no”.
    It casts a shadow that is slightly too large.
    A scene is shown on it: {1d4+2} people at a table, and one is looking out of the picture.
    It ticks, very slowly.
    Someone has hidden a strand of hair in it.
    It is worn in one place, where a thumb has been rubbing for a hundred years.
    There is a maker's mark, {a sign}, which no workshop admits to.
    It is beautiful from the left and hideous from the right.
    It is always dry, always clean, and attracts moths.
    A crack runs through it, and light shows in the crack.
    It was clearly made for a hand with six fingers.
    It looks cheap. Experts get very quiet when they see it.
    Small teeth have gnawed at it, and then stopped.
    It comes with a case that is newer than it, and lined with {lead|velvet|salt|fur}.
    Dust does not settle on it, and neither do flies.
    The inscription reads: “{virtue} first.”`),
  weaponPower: lines(`
    It can only strike those who strike first.
    Whoever is wounded by it must answer one question truthfully.
    It sings in the presence of {iron|water|kings|the dead}, badly.
    It cuts shadows, and the owner of the shadow feels it.
    It has never missed, and it chooses the target itself.
    It remembers every fight, and shows its bearer how the last owner died.
    Thrown, it comes back by nightfall, with somebody's hat on it or with news.
    Its blows make no sound. Neither does the one who is hit.
    It gets sharper with every lie that its bearer tells.
    It refuses to harm {beastsOf}, children and one certain family.`),
  armorPower: lines(`
    It takes one deadly blow for its wearer, and then another person must wear it.
    Whoever wears it is taken for a member of any army.
    It is silent, as is everything that its wearer does.
    It grows warm when somebody stands behind its wearer.
    Its wearer cannot be knocked down, and cannot kneel either.
    Each wound that it prevents shows up on it as a small picture.
    It lets the wearer carry a person as easily as a child.
    While it is worn nobody can remember the face behind it.`),
  jewelPower: lines(`
    Once a day it takes its wearer back by the length of one breath.
    It opens every gate to its wearer, and announces them.
    The wearer can tell what somebody wants most, and has to say it aloud.
    It glows in the presence of a blood relative.
    Animals take the wearer for one of their own.
    It lets the wearer sleep for one hour and wake as after a whole night. The other hours are owed.
    Whoever gives it away as a gift is never forgotten by the one who gets it.
    The wearer cannot be lied to, and is told much less from then on.
    It shows the color of the sky above its first owner.`),
  bookPower: lines(`
    The pictures in it move as long as nobody else is looking.
    Whoever falls asleep over it wakes up knowing it by heart.
    It contains a description of its reader, up to this morning.
    A word that is crossed out in it is missing from the world for a day.
    Flowers pressed in it bloom again when it is opened.
    It translates everything that is laid upon it, with malicious footnotes.
    Each chapter can only be read in the weather that it describes.
    The names in it are of people who will meet one day. Two of them are in the party.
    It gives the recipe for whatever its reader is hungry for, including revenge.
    It closes when somebody comes who must not see it.`),
  toolPower: lines(`
    It points at whoever spoke last of its owner.
    It finishes whatever work it is left alone with overnight.
    It makes a copy of any sound, and lets it out again when shaken.
    It weighs guilt, in ounces.
    It can be used once by every person, and always does what they should have asked for.
    It calls everybody within a mile to dinner.
    It works everywhere apart from the place where it was made.
    It shows the way home, and has a very old idea of where that is.
    It mends things by taking the damage from something else nearby.
    It makes the rain stop over one person, and fall twice as hard beside them.
    It keeps a door shut against anybody, or open.`),
  potionPower: lines(`
    It makes the drinker as light as a leaf, which is good on cliffs and bad in the wind.
    The drinker sees heat, blood and lies in different colors until midnight.
    It turns fear into appetite.
    The drinker understands animals for a day, and will never again enjoy a roast.
    It makes one day of the drinker's life count double. One cannot choose which.
    Whoever drinks it is taken for dead by everybody, doctors included, for {1d4+1} days.
    Two people who share it feel each other's pain for a month.
    The drinker can breathe water, and cannot breathe air, for one hour.
    It cures every illness, and the drinker coughs up something small that runs away.
    The drinker grows a year older, and stronger for it, or a year younger.
    One forgets the face of the person one loves, or of the one whom one hates. It is a question of dosage.`),
  clothingPower: lines(`
    It makes its wearer look expected, wherever they arrive.
    Its pockets hold what the last owner would have needed.
    It changes its color with the truth of what is said near it.
    The wearer leaves the tracks of {a beast}.
    It protects from cold, rain and small talk.
    Whoever dances in it cannot fall, and cannot easily stop.
    It lets the wearer pass through a crowd as if it were empty.
    It turns the gaze of guards to whoever stands beside its wearer.`),
  instrumentPower: lines(`
    Whoever hears it remembers the best day of their life, and then the day after.
    Played at a grave, it lets the dead finish one sentence.
    Its music puts children, dogs and soldiers to sleep.
    It cannot play a tune that its player does not mean.
    Glass, ice and alibis break at its highest note.
    It is heard only by those for whom it is played.
    It makes a whole room feel what the player hides.
    Whatever is played on it in the evening is hummed by the whole town the next day.`),
  relicPower: lines(`
    Oaths sworn upon it cannot be broken. Some have tried, and their names are on the list.
    It heals those who do not ask for it.
    It weeps before disasters, {1d4+1} days ahead, and nobody can say which disaster.
    Nothing dead can come nearer than {2d6+4} steps to it.
    In its presence everybody hears a prayer in the voice of their mother.
    It makes bread, water and hope last three times as long.
    Whoever carries it over a threshold blesses the house, whether the house wants it or not.
    It is a fake, and works all the same, which the priests find very hard to explain.`),
  paperPower: lines(`
    It changes as soon as somebody believes it.
    Whoever signs it is found, wherever they are.
    It proves that {Known} has no right to anything.
    Held against the light, it shows a second text, which is an apology.
    It leads to {a ruinPlace}, and has one fold that is always in the way at the crucial spot.
    It burns without being consumed, and is easier to read while it does.
    It is a copy. Whoever compares it with the original will find one word that differs, and that word is worth a war.
    It was written by one of the party, in a few years' time.`),
  history: lines(`
    It was wagered in {inn} and won by somebody who never came to collect it.
    {maker} made it as a wedding gift. The wedding did not take place, and the gift was not returned.
    It has been stolen {2d6+1} times, and {1d4} of these times by the same family.
    It hung above the bed of {Known}, until the dreams began.
    It was found in the stomach of {a beast}, and was in excellent condition.
    Two towns claim it, and each keeps an empty case for it.
    It was thrown into the sea by {official}, in front of witnesses. That was last year.
    It was a toy. Nobody knew, for {2d10+20} years.
    It has been described in {1d4+2} books, each time as the cause of something else.
    {person} was buried with it, and dug up because of it, by their own children.
    It was part of something larger, and the other parts are in {Town}, in a museum and in a river.
    It belonged to somebody good, and did them no good.
    It turned up on the day when {Town} burned, and was the only thing that did not.
    Smugglers brought it over the border inside a cheese.
    It was promised to a god, and delivered to a collector.`),
  maker: lines(`
    a carpenter who had never made anything like it
    an apprentice, in secret, at night
    a queen with too much time
    the last of a guild that took its art to the grave
    a child, if one believes the signature
    a smith who was paid in years
    {person}, whose other works all exploded
    somebody who signed with {a sign}
    a mother for her son, who went to war
    a machine that has since been destroyed
    nuns under a vow of silence
    a rival of a much more famous master`),
  price: lines(`
    Whoever uses it is a little less easy to remember each time.
    It must be used every day, otherwise it uses somebody.
    Milk turns sour around it, and so do friendships.
    Its owner hears footsteps, always one street behind.
    It takes the warmth of the hands, and it never comes back completely.
    For every favor something small is missing from the house the next morning.
    The bearer cannot cry, and after a while cannot remember why one would.
    Somebody else feels what it does, somewhere, and is looking for the reason.
    It works better and better, and that is how it begins.
    It has to be fed: {salt|songs|secrets|a drop of blood|a coin} each week.
    Its owner can never again sleep under the same roof for more than {2d6+6} nights.
    On the day when it changes hands the last owner has an accident.
    It makes its owner right about everything, and lonely.`),

  itemName: lines(`
    The {virtue} of {lastName}
    {firstName}'s Regret
    The {thing} That Waits
    The {beast}'s {thing}
    The Second {thing}
    {virtue}'s End
    The {thing} of the {Color} {beast}
    The Widow's {thing}
    {lastName}'s Folly
    The Patient {thing}
    The {thing} without a Name
    The {Color} {virtue}
    The Thief of {Town}`),
  potionName: lines(`
    The {beast}'s Mercy
    Seven Drops
    {lastName}'s Mistake
    Liquid {virtue}
    The Borrowed Hour
    Grandmother's Answer
    {Color} Sleep
    The Last Sip
    Bottled {virtue}`),
} satisfies Record<string, string[]>;
