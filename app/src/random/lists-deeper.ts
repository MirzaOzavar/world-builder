// More of what every page of its kind needs, so that many of them can be made in a row.
// Lists with the same name in the other files are added to these.
import { lines } from "./write";

export const DEEPER = {
  // ---- organizations ----
  orgStory: lines(`
    {name} was a choir at first. Some of the signals are still sung.
    {name} was set up to find one missing child. The child came back long ago. The group stayed.
    {name} was paid to dissolve, and used the money to grow.
    {name} started as a joke in a tavern in {Town}, and the joke has a seal and a treasury now.
    {name} was invented by {official} to frighten others, until people turned up and wanted to join.
    {name} rose from a burned archive, with the only copy of everything.
    {name} has had {1d6+4} founders, if one believes the portraits in the hall.
    {name} was created by a last will, which has to be read aloud each year.
    {name} came across the sea with {2d6+4} trunks, and one of them has never been opened.
    {name} was a punishment: whoever broke the law had to serve in it. Later people volunteered.
    {name} grew from a school for orphans, and still calls its members “children”.
    {name} made its fortune in one single night, about which there are {1d4+2} official versions.
    {name} was founded twice in the same week, by two people who did not know of each other.
    {name} exists since {God} spoke to a cook. The recipe is kept as well.
    {name} took over the house, the debts and the enemies of {Society}.
    {name} is the last remnant of an army that nobody ever told to go home.
    {name} began as a queue outside a closed office.
    {name} was formed by the servants of a great house, on the day after the family vanished.
  `),
  orgSize: lines(`
    It has {2d6+8} members, of whom {1d4+1} are on speaking terms.
    Its members are counted at each full moon, and the number is never written down.
    It is large on paper, and on paper only.
    It has one house, {1d6+3} rooms and far too many keys.
    There is somebody of theirs in every town with a market, and usually it is the one whom nobody suspects.
    It takes {1d4+1} new members a year, and turns away hundreds.
    Whole streets in {Town} belong to it, down to the cats.
    Half of its members have never met the other half, and have complained about it.
    It has about {2d6*100} followers, of whom perhaps ten know what it is about.
    Three generations work side by side there, and the youngest give the orders.
    {leader} knows every member by name, and their mothers as well.
    It has shrunk to {2d6+3} people, and they have become more careful, and more dangerous.
    Officially there is only {leader}, and {leader} gets a lot done.
    It pays {2d6+10} people, and is obeyed by ten times as many.
  `),
  orgWays: lines(`
    Every member learns a trade that has nothing to do with it.
    The minutes of each meeting are written by somebody who was not there.
    Nobody may refuse a duel of riddles.
    Gifts from outside are weighed, smelled and sent back.
    Each year one rule is abolished, by lot.
    Who breaks something pays for it with a story that {leader} has not heard before.
    Members do not marry each other. Those who do are congratulated and watched.
    Everything is done in threes: three witnesses, three knocks, three chances.
    The oldest member has to be disobeyed once a day, to keep everybody awake.
    The keys are handed on every week, in public, without a word.
    A bell is rung for each success, and nobody outside knows that it is theirs.
    Mistakes are read out at dinner. {leader} begins with the own.
    Whoever wants to speak has to hold {a smallThing}. It has been missing since {season}.
    Each member owes the group one secret, in writing, in a sealed envelope.
    Strangers are always received by the same friendly person, who knows nothing.
    There is a chair for somebody who has not arrived yet, and food is put in front of it.
    Punishments are mild, strange and remembered for years.
    Members greet each other as if they had quarreled.
    All accounts are kept twice: once for the crown, once for the truth.
    Nobody may work against their own home town. This has become a problem.
    Birds carry the small news, children the big ones.
    Newcomers must spend a night in {a ruinPlace}, and say what they heard there.
    The best work is never signed, and everybody is a little hurt about it.
    All decisions can be taken back until the candle has burned down.
    Members leave through another door than the one by which they came.
  `),
  orgTrouble: lines(`
    The map of all its hiding places has been sold at an auction, as a work of art.
    Nobody can find the vault since the architect died.
    Two members have disappeared, and both have left the same farewell letter.
    It has grown too fast, and nobody knows half of the faces at the table.
    {leader} has not been seen for {2d6+4} days. The orders still arrive.
    A rich patron wants something in return at last.
    Its oldest ally now asks for a price that would ruin both.
    The crown has offered to make it official, and half of the members feel insulted.
    Somebody has been answering the letters of {leader}, and better than {leader} did.
    Everybody agreed on the plan. Nobody will admit to having written it.
    A former member writes a book about it, and each week a chapter is nailed to the town gate.
    {Known} wants to join, and cannot be refused or trusted.
    The symbol has become fashionable, and now anybody could be one of them.
    One of them has made a miracle happen, and would like to keep it quiet.
    The heirs of an old victim have found the address.
    Its rival has gone bankrupt, and without the rival nobody knows what to do in the evening.
    Somebody has poisoned the soup, badly. Everybody lived, and everybody is thinking about it.
    The cook, the clerk and {leader} each believe that they are really in charge.
    The treasury is full of coins that were struck next year.
    A debt from the days of the founders has come due, and it cannot be paid in gold.
  `),

  // ---- nations ----
  nationLand: lines(`
    {name} hangs on the edge of the known maps, and the maps get vague there on purpose.
    {name} is so flat that one can watch a visitor arrive for two days.
    {name} is a land of bridges. Whoever owns no bridge owns nothing.
    {name} has one large city, and the rest of the land is there to feed it.
    {name} lies around a mountain that smokes, and the soil is so good that nobody leaves.
    {name} is cut in half by an old wall, and no one remembers which side was meant to be safe.
    {name} is known for fog. Travelers walk from bell to bell.
    {name} has a river that changes its bed every few years, and the borders change with it.
    {name} is an endless marsh with {1d6+3} dry hills, and there is a town on each of them.
    {name} was once the garden of an empire, and still has more orchards than houses.
    {name} sits on top of older cities. Whoever digs a cellar finds somebody else's.
    {name} is narrow, steep and terraced up to the clouds.
    {name} lost a third of its land to the sea, and still appoints mayors for it.
    {name} consists of two lands that have been one on paper for {2d10+30} years.
    {name} is rich in salt lakes, wind and people who can wait.
    {name} owns both banks of a strait, and everything that passes between them.
    {name} is crossed by one great road, and everybody lives within sight of it.
    {name} has summers without night and winters without day, and customs for both.
  `),
  nationPeople: lines(`
    Its people are patient in the field and impatient everywhere else. {custom}
    Poets are paid by the state there, and feared by it. {custom}
    Everybody is related to everybody, and says so before asking for a favor. {custom}
    Its people trust strangers more than neighbors, and neighbors more than brothers. {custom}
    Titles are bought and sold, and nobody finds this embarrassing except for the nobles. {custom}
    Women own the houses there, and men the animals. Quarrels are about gardens. {custom}
    Its people consider themselves simple, and have {2d10+30} words for it. {custom}
    Silence counts as an answer, and usually as a polite no. {custom}
    Every child learns to swim, to sing and to lie to tax collectors. {custom}
    Its people bet on everything: harvests, births, verdicts. {custom}
    Nobody there admits to being rich, and nobody believes it. {custom}
    Its people are known as good hosts and bad losers. {custom}
    The cities look forward, the villages look back, and the army looks at both. {custom}
    Its people are collectors. Every family has a cabinet that guests must see. {custom}
    Work begins at noon there, and ends when the song does. {custom}
    Its people have been occupied so often that they can be polite in {1d4+4} languages. {custom}
  `),
  nationRiches: lines(`
    It lends money to kings, and never asks what for. It only asks when.
    Everything there is taxed except for {trade}, so everything is declared as {trade}.
    Its mines are empty. Its maps of the mines are still worth a fortune.
    It sells its winters: ice, furs and the right to be left alone.
    Its horses are so good that nobody is allowed to buy a mare.
    Its harbors are full, its fields are empty, and its bread comes by ship.
    It lives from pilgrims, who pay for water, candles and the way out.
    One family holds the trade in {trade}, and owes its luck to {God}, or to arson.
    It pays in paper, and everybody accepts it as long as nobody asks for gold.
    It rents out its soldiers, its scholars and, in bad years, its coast.
    Its workshops make {trade} for the whole continent, with the names of other lands on them.
    It found a whole fleet on the bottom of a lake, and has been living on it for {1d6+4} years.
    The land is poor and the smugglers are generous.
    It owes its wealth to {a wonder}, and nobody is allowed to draw it.
    It lives from {trade}. All roads, songs and marriages lead there.
  `),
  nationArmy: lines(`
    {2d6*100} riders, and behind them {2d6*100} people who sell things to riders
    Gunpowder, which nobody else has, and nobody there really understands
    A palace guard in splendid armor, and spears for everybody else
    Archers on towers, always two days of arrows, never three
    Convicts in the first row, nobles in the last, and honest men in between
    An army that exists in lists. The pay for it is real
    A navy of fishing boats that has never lost at home
    Giant crossbows from the time of an old war, lovingly oiled and never tested
    Soldiers who also build the roads, and would rather go on building them
    Priests with hammers, who forgive first and strike afterwards
    One single fortress in which everybody fits, with food for {1d4+1} years
    Spies. The soldiers are only there so that people look at the soldiers
    Falconers, dog handlers and drummers, who are more useful than they look
    Veterans with land on the border, who defend their own cabbages
    {1d4+2} armies that must never be in the capital on the same day
    Duelists. Wars are settled by {1d6+2} against the same number, if the other side agrees
  `),
  nationTrouble: lines(`
    The royal seal is missing, and laws keep appearing.
    The well of the capital tastes of iron, and the palace has started to drink wine only.
    A general has won without permission, and is on the way home with the army.
    The next ruler is {1d6+2} years old, and has already begun to give advice.
    A comet has been announced, and the bakers sell out every morning.
    The roads are full of people who go west, and not one can say why.
    The border has been moved by {1d6+2} miles in the night, stones, trees and all.
    A play about the ruler is sold out. Everybody laughs, except for the police.
    Salt has become dearer than silver.
    Foreign monks have built a monastery in {1d6+2} weeks, and it has very thick walls.
    The bridges are counted every morning, since one of them was stolen.
    {Known} has been found with a map on which the land does not exist.
    The army has not been paid, and the army has noticed.
    Three provinces celebrate a new holiday that nobody has declared.
    An ambassador has been insulted so perfectly that there is no way back.
    The oldest law book is found to be a forgery, and with it every title.
    Wolves have been seen in the capital. They wait in front of the court house.
    Two children with the same birthmark have been brought to the palace.
    Every town has received the same letter with a different date.
    The dead of the last war have begun to send their pay home.
  `),
  custom: lines(`
    Bread is never cut, only broken, and the largest piece goes to the one who is angry.
    A new house is first given to a goat for one night.
    Names are written on shoes, so that the dead find their way back.
    Widows wear yellow, and may interrupt anybody.
    Each spring the village fools judge the judges.
    One may not thank a doctor before a year has passed.
    The first guest of the year must come through the window.
    Songs are property. One has to ask before one sings them.
    On the first warm day everybody swaps hats and keeps the one they get.
    The bride chooses a field, the groom a tree, and neither may say which one.
    Whoever breaks a cup has to invite the whole street.
    Fathers are silent for seven days after a birth.
    Soldiers leave a button at home, and get it sewn on when they return.
    Wine is poured for others, never for oneself. Lonely people drink water.
    Secrets are told to the bees, and nobody buys honey from a traitor.
    A knife as a present ends a friendship, a spoon begins one.
    Once in a lifetime one may change the own name, and all debts go with the old one.
    Every road gets a song, and travelers pay by singing it correctly.
    No fire may be lit from another man's fire without asking how he is.
    Cradles are borrowed, never bought, and carry the names of all who slept in them.
  `),

  // ---- gods ----
  teaching: lines(`
    Carry water to somebody who cannot ask for it.
    Do not count what you gave.
    The smallest light ruins the largest dark.
    Forgive once for them, and once for yourself.
    Begin. The rest is only work.
    Nobody is too late who comes running.
    Say the name of whoever taught you.
    Laugh at power, and hold its coat.
    Mend it twice before you throw it away.
    Do not mistake the map for the walk.
    If nobody sees it, do it well.
    Doubt is the door. Do not live in the doorway.
    Keep one place at the table free.
    Every harvest was mud first.
    Be the guest whom you would like to have.
    What you cannot carry, set down gently.
    The truth has time. You do not.
    Do not curse the storm that filled your well.
    A promise to a child weighs double.
    Never take the last of anything.
  `),
  darkTeaching: lines(`
    Everybody is for sale. The honest are only expensive.
    Forget those who forget you. Remember the others.
    There is no wrong door, only doors that close.
    The weak are a road. Walk.
    Your shadow is the only one who stays.
    Ask for little, often, until they have nothing.
    What is buried is only waiting.
    Smile. It costs nothing and hides the teeth.
    The first lie is heavy. After it you can fly.
    Fear is the one thing that everybody shares. Share it.
    An ending is a gift. Be generous.
    Light shows your enemies where you are.
    Keep them hoping. It holds better than chains.
    The gods you loved did not come. I did.
  `),
  holyDay: lines(`
    The day on which the river freezes, or the day on which it should have
    Every seventh day, until the soup is finished
    The evening before a battle, whichever battle it is
    The first night of full moon after the harvest, spent on the roofs
    The day of the unfinished work, when everybody leaves something undone
    {1d4+2} days that are in no calendar, between the old year and the new one
    The night when the shutters are painted, and nobody asks with what
    The birthday of every child, which is why there is always a feast somewhere
    The day on which the oldest tree gets leaves
    The hour before dawn, every day, for those who are awake anyway
    The day of the two bells, when people speak only in questions
    Each eclipse, with drums, until it is over
    The day of the open graves, when one airs, tidies and tells the news
    The last warm evening of the year. One knows only afterwards which one it was
    The day of the lost, when a light is put in every window that faces the road
    The feast of knives, when nobody may cut anything
  `),
  godLook: lines(`
    {name} is a tall figure with a lamp, and the lamp is the more interesting part.
    {name} is carved only into living trees, and grows with them.
    {name} is shown as three siblings of whom one always looks away.
    {name} is a pair of hands, and nothing else, in every picture.
    {name} appears as somebody who has just got up from the chair in which you sit.
    {name} has the body of {a beast} and the face of whoever looks.
    {name} is painted very small, in a corner, and children are told to look for it.
    {name} is a giant who carries a town on the back, and walks carefully.
    {name} is a woman made of {rain|smoke|ropes|letters}, and comes in through closed windows.
    {name} is shown in armor that does not fit, since it belonged to {otherGod}.
    {name} is a shadow on the wall without anybody who throws it.
    {name} is drawn in one line, from birth to death, without lifting the pen.
    {name} comes as a beggar, and the pictures show only what the beggar was given.
    {name} is old at the feet and young at the head, and gets younger every century.
    {name} carries a bundle, and every temple has its own idea of what is in it.
    {name} is covered in eyes, all of them closed except for one.
  `),
  godStory: lines(`
    {name} once locked death in a cupboard. After {2d6+2} years people begged for it to be opened.
    {name} won the sun at dice, and {otherGod} got the moon as a consolation.
    {name} was the cook of the gods, and put something into the soup.
    When the first people were cold, {name} gave them wolves, and the wolves became dogs.
    {name} has a twin who is never mentioned, except in the last line of every prayer.
    {name} asked {otherGod} for forgiveness with a mountain. It was sent back.
    {name} was a thief who broke into heaven, and was caught, and was kept.
    Before there was time, {name} got bored. That was the beginning of time.
    {name} taught {the birds|the rivers|the winds} to sing, and has regretted it only on some mornings.
    {name} walked once around the world, and where {name} rested there are springs.
    {name} lost a child among mortals, and looks into every cradle since then.
    {otherGod} blinded {name}. Since then {name} sees what has not happened yet.
    {name} signed the first contract, and the last line of it is still being discussed.
    {name} held up the sky for a day, and has never given it back completely.
    {name} swallowed a star on a dare, and priests say that one can still hear it.
    {name} brought fire to people, got burned, and came back with water.
    {name} stands at the end of the world and turns people around, kindly, one at a time.
    The gods once put {name} on trial. The verdict has been sealed until the last day.
  `),
  followers: lines(`
    Followers build their temples without doors, and never with more than one candle.
    The priests are judges on weekdays, and nobody finds this odd.
    Every ship carries a small image of {name}, and it gets the first fish.
    The faithful eat together once a week, and whoever comes late washes up for everybody.
    The priesthood is inherited by the second child, and the first ones are jealous.
    There are {1d4+2} schools, and each holds the others for a regrettable mistake.
    Followers tattoo one line for each year, and the old ones can hardly be read.
    The great temple in {Town} is always under construction, and that is intended.
    Young people find the faith old-fashioned, until the first child is born.
    Priests may not own anything that casts a shadow larger than their own.
    Wandering priests tell the stories for a meal, and change the ending according to the meal.
    Everybody can become a priest for a day. Some forget to stop.
    Followers write their prayers on {leaves|shells|bread|ribbons}, and leave the rest to the wind.
    Kings swear by {name}, and farmers only when they mean it.
    The choir has {2d6+10} voices. One of them belongs to nobody.
    Believers keep their shoes in their hands when they pray, in order to be ready.
  `),
  gift: lines(`
    The faithful can walk through any crowd without being touched.
    Each prayer weighs something, and some priests have bent backs.
    The favored get back one lost thing each year, never the one they hoped for.
    One may ask for another day. It is taken from somebody, and one learns from whom.
    Whoever wears the sign can read any letter that was written in tears.
    {name} lends courage. It has to be returned in the evening.
    The faithful speak with one kind of animal. It is not for them to choose which one.
    A blessed door opens only for those who mean well, which has led to embarrassing evenings.
    The chosen cannot be poisoned, and have lost all pleasure in food.
    Children who are blessed on this day remember everything, and it is not kind to them.
    The dying see {name} for a moment, and they always laugh.
    Priests can stop the rain for as long as they can hold their breath.
    The faithful wake up one hour before a catastrophe, somewhere in the world.
    Who prays for an enemy gets an ally, usually the wrong one.
    Nobody has ever received anything. This is called the gift of patience.
  `),

  // ---- items and quests ----
  detail: lines(`
    Rust has drawn a map on it, and the coastline is correct.
    It is too light for its size, as if something had been taken out.
    Somebody has scratched {2d6+4} small lines into it, and left room for one more.
    It hums when it is put near {bread|a grave|a mirror|a liar}.
    It is signed, which is rare, and the signature is that of a child.
    It was painted over {1d4+1} times. The lowest color glows a little.
    It always lies differently from how one has put it down.
    A tiny door is set into the back, and it is locked.
    There are fingerprints on it that cannot be wiped away.
    Its pattern has no beginning, and people who look for it get headaches.
    It matches nothing, and looks good with everything.
    It is wrapped in a page from a cookbook, and nobody has dared to throw that away.
    A dried flower is stuck in a gap, and it has kept its smell.
    Its left half is older than its right half by a hundred years.
    It is warm, like a chair in which somebody has just been sitting.
    One can see that it was once split in two, and that the halves did not agree.
    Somebody has tried to burn it, more than once.
  `),
  history: lines(`
    It won a war without being used once. Both sides were told about it.
    It was left at the door of {an orphanage|a temple|a customs office}, with a note that said “sorry”.
    It belonged to {person}, and then to the widow, and then to the widow's second husband, briefly.
    It was the first thing of its kind, and all the later ones are only copies.
    It lay on the altar of {God} until somebody asked what it was doing there.
    A king wanted it so much that he gave away a province. The province is doing well.
    It was sold at {2d6+3} auctions, and was not in the box at any of them.
    It was forged in {Town} on a night without wind, and the smith never worked again.
    {maker} denied having made it, on the deathbed, without being asked.
    It was lent to a friend {2d10+30} years ago. The family of the lender still sends reminders.
    It sank with a ship and was the only thing to swim ashore.
    It was made for a hand that was never born.
    It was used as a doorstop in {inn}, until a guest turned pale.
    {Known} swore an oath on it, and everybody knows what came of that.
    It was in the possession of {Society}, who call it stolen. Others call it rescued.
    It was mentioned in a fairy tale first, and found {2d10+50} years later.
    A prisoner made it from what there was in the cell, and walked out with it.
    It was given to each of {1d4+2} brides in one family, and none of them kept it longer than a year.
    Nobody made it. It was found in the middle of a tree, and the rings were counted.
  `),
  price: lines(`
    Whoever uses it dreams the dreams of the last owner.
    It gets heavier with every lie that its owner tells.
    Its owner hears one word less each day, and cannot say which ones are gone.
    It may be used by anybody except for those who need it most.
    One candle in the house always goes out.
    After each use one has to tell a stranger the truth within a day.
    It works only if somebody is watching, and that person ages by a week.
    Its owner casts no reflection on Thursdays, and has to plan for it.
    It remembers whom it has hurt, and recites the names at night, very softly.
    Food loses its salt, music its bass, and sleep its depth.
    It ties its owner to the place where it was first used. Far away from there breathing gets hard.
    Nobody has died of it. Several have moved into the cellar.
    Every favor is written down somewhere, and the list is read by {God}.
    Its owner laughs at the wrong moments, and it becomes hard to stop.
    It can be used {2d6+3} more times. Nobody has written down what happens then.
    It cools down friendships: first the letters get shorter.
    There is always a small wound in the palm, and it never closes completely.
  `),
  obstacle: lines(`
    There is only one boat, and {person} has just lost it at cards.
    The only bridge is guarded by two brothers who have not spoken for years, and each wants a different password.
    Everybody there wears a mask, and it is the worst insult to ask for a name.
    The road runs through the middle of a battle that takes a break at noon.
    They need a permit from {Known}, who is on holiday.
    The way in is easy. Nobody has found the way out from inside.
    Fog has settled there, and in the fog distances are only suggestions.
    A rival for the same reward is charming, helpful and always one room ahead.
    It has to be done without waking anybody, and there are geese.
    The people there think that the party is a theater troupe, and have paid for tickets.
    The water has to be crossed, and something in it counts.
    The key was melted down to make a bell, and the bell hangs in {Town}.
    Somebody has put up signs, and every one of them is wrong in a helpful tone.
    The whole village has sworn silence, and begins to cry when one asks.
    The floor remembers each step, and plays them back.
    {beasts} are the smaller problem. They are running away from something.
    The place can only be found by people who are lost.
    One of the locks opens only for a promise that is meant.
    What must not get wet has to be carried through {2d6+2} miles of rain.
    Old soldiers still guard the place, for a king who has been dead for {2d10+10} years.
    The mules refuse to go on, and mules have reasons.
    The moment they arrive the price goes up, for everybody, by half.
    There is a second door, and behind it stand the same people with the same questions.
    A reward has been offered for the party, and it is insultingly small.
    Somebody has to play dead for a day, and convincingly.
    {official} travels the same way with a large escort and a strong dislike for company.
  `),
  twist: lines(`
    Two different people gave the same task to two groups, and both are right.
    {giver} has described everything correctly, and has left out that it is family.
    What they bring back is a copy. The original never left the house.
    The one who seems to lead the enemy is the hostage.
    {giver} is writing a book, and needs an ending.
    The curse is a cure that nobody has understood.
    The party was chosen because nobody would miss it.
    The villain has already given up, and only the servants carry on.
    It is not the first time for {giver}, who wakes up every morning on the same day.
    The reward is stolen, and the owner sits at the next table.
    They are looking for a person who exists in {1d4+1} places at once.
    The gold is real. It belongs to people who will come to ask for it.
    The danger began on the day when {giver} arrived in town.
    {Society} wants them to fail slowly.
    The letter with the task was never meant for them.
    The thing in the dark is the older sister of {giver}.
    Somebody will have to lie to a whole town, for its own good.
    The guards were hired to keep something in, not to keep people out.
    The evidence is real, the crime is not.
    What they are asked to destroy has just learned to speak.
    {person} did it, for a reason that the party would accept.
    The next one on the list is {giver}, and {giver} knows it.
    The map shows the place as it will be.
  `),
  ignored: lines(`
    The well dries up, then the next one, in a line that points at the party.
    Somebody writes a song about it, with names.
    {person} takes the blame, and is thanked for it with a rope.
    The ones who did it learn that nobody comes, and grow ambitious.
    Nobody speaks of it again. There is only one light less in the evening.
    {giver} forgives them, and that is hard to bear.
    The roads to {Town} are closed by order of {Known}, for good.
    Within {1d6+1} weeks a field of tents stands before the gate, and more people arrive each day.
    A statue is put up for those who went instead.
    The problem moves into the best house in town, and is elected.
    {beasts} come down from the hills, where they are no longer safe either.
    The next time they ask for help, people remember the answer.
    The last boat leaves without those who waited for the party.
    What was asleep turns over.
    {giver} makes a bargain with the other side, and it is a good one for both.
    A child asks them, years later, whether they were there.
  `),

  // ---- creatures ----
  creatureWay: lines(`
    It walks in circles around what it wants, and each circle is smaller.
    It takes the tools first, then the animals, then whoever comes to look.
    It is invisible as long as somebody is singing.
    It never leaves the sight of water.
    It plays dead, for days if it has to, and very well.
    It marks doors, and comes back a year later.
    It is friendly to children, and this is what worries the parents.
    It steals names. Its victims are found sitting by the road, in good health, unable to say who they are.
    It follows one traveler for weeks, and never anybody else.
    It eats only what has been given to it, and has learned how to be given things.
    It hates {iron|songs|the smell of bread|straight lines}, and will cross a valley to destroy it.
    It hangs its prey in trees, neatly, in order of size.
    It changes its shape a little each time it is described.
    It digs, and what it digs up it puts into a row.
    It moves house every {1d4+1} years, and everything else has to move too.
    It watches windows from outside, and breathes on the glass.
    It hunts in pairs. One of them lets itself be seen.
    It warns before it strikes, always three times, always politely.
    It stays small as long as nobody is afraid.
    It collects {bells|shoes|left gloves|keys|teeth}, and can be found by the sound.
    It sleeps in chimneys, wells and other places that one does not check.
    It answers questions, and each answer costs a year.
    It has a quarrel with {beasts}, older than the village, and the village is in between.
    It lies in wait under bridges that were built without its permission.
    It returns each thing that it has broken, mended and slightly wrong.
  `),
  creatureWeak: lines(`
    It cannot resist a riddle, and is bad at them.
    It loses its way as soon as its tracks are swept.
    It is slow in the cold, and sleeps when snow falls.
    Smoke of {juniper|old letters|wet wool|sage} drives it out of any hole.
    It is vain, and stays in front of any picture of itself.
    It cannot climb down again.
    One who has once been bitten by it is never seen by it again.
    It believes every word that is said to it in {an old language|a lullaby|a whisper}.
    It has only one eye that works, and the eye follows light.
    The mark on its forehead must not get wet.
    It is ticklish. This has been tested once.
    It is allergic to lies, and sneezes before it attacks a liar.
    It has to go back before its fire goes out, and the fire is small.
    It trusts one person. Everything goes through that person.
    It becomes weaker with every step away from {a ruinPlace}.
    Called by the name that it had before, it stops and listens.
  `),
  creatureTale: lines(`
    In {Town} there is a prize for the best story about it, and the same old man wins every year.
    Mothers threaten children with it. The children are not impressed, and leave it sandwiches.
    A monk lived with it for {2d6+3} years, and wrote one single sentence about that: “It snores.”
    It is said to appear before the death of a ruler. Rulers pay well for not being told.
    It was made in {a workshop} for a feast, and nobody had thought about the day after.
    Sailors tell of it too, which is odd, so far from here.
    Somebody has been selling its eggs at the market. They were painted stones, apart from one.
    There is a saying: who has seen it has {1d6+1} good years left.
    The old people take off their hats when they speak of it.
    {person} claims to be its child, and nobody laughs about that after dark.
    It was hunted to the last one {2d10+50} years ago. There is a monument to that.
    The temple calls it a punishment, the farmers call it Tuesday.
    Its picture is on the oldest coin of the land, where others have the king.
    It is said that there is only one of them, and that it is very fast.
  `),
  creatureGives: lines(`
    Its feathers, hair or bark turn grey when somebody lies nearby.
    A tooth of it in the pocket keeps away all smaller horrors.
    {Society} pays {2d6*50} gold for a whole one, and the same again for silence.
    Its milk heals fevers. The milking is described in no book.
    Its shadow, cut off at noon, makes a good cloak.
    Honey from its nest keeps people awake for {1d4+2} days.
    Its heart burns for a year, without smoke.
    Whoever saves one has a friend for life, and it is not clear whose life is meant.
    Its claws open any lock, once.
    Cooks swear by its fat. Their guests are not told.
    Dust from its den makes seeds sprout overnight, and in odd shapes.
    Its skin shows the stars of the night on which it died.
    Its voice can be kept in a jar, and is used in the theater.
    It knows where the old treasure lies, and has been sitting on it out of spite.
    Its eye, dried, still looks north.
    It is worth most alive, as long as it is a long way off.
    A reward, a feast and a title, all promised by {Known} and none of them paid so far.
  `),
  creatureNow: lines(`
    It has laid something into the bell tower of {Town}, and the bell may not be rung.
    It has taken {person}, and brings the same person bread each day.
    It has learned a new word, and it is the name of somebody in the party.
    A child from {Town} rides on it, and refuses to come down.
    It sits on the only bridge, and it has begun to ask for a toll.
    Its den is empty. It was left in a hurry.
    It has been seen in a place where it cannot live.
    {Known} keeps its young, and it has found out.
    It comes to every funeral now, and stands at the back.
    Two villages argue about whose it is, since somebody began to pay for a look at it.
    It lies sick on the road, and everybody hopes that somebody else will decide.
    It has made peace with its worst enemy, and nobody likes the sound of that.
    It is being painted by {person}, who has asked for silence and more blue.
    A trap has caught it, and the one who set the trap as well.
    It has moved into {a place}, and the rent is paid on time.
    There is a second one, smaller, which does everything in mirror image.
  `),

  // ---- peoples ----
  cultureTrait: lines(`
    They greet the house before they greet the people in it.
    They never say how many they are, how many they had, or how many children will come.
    They tie a knot for every promise, and carry the cord around the neck.
    They sleep twice each night, and visit each other in between.
    They tell directions by the wind, and are hopelessly lost indoors.
    They dance when they negotiate, and sit down when it gets serious.
    They hum while they think, and one can hear a council from far away.
    They write from the middle of the page outwards.
    They count in twelves, and think that others have lost two fingers somewhere.
    They wear bells when they are in a good mood, and take them off for strangers.
    They address animals formally, and officials by first name.
    They blacken one tooth for each journey across a border.
    They never finish a building. The last stone is kept in the family.
    They look at the hands of somebody, never at the face, to see if it is the truth.
    They call every older person “aunt”, men included.
    They bury their weapons before they bury their dead.
    They share out work by singing, and whoever loses the thread gets the worst part.
    They do not knock. They stand before the door and cough until somebody comes.
    They tell jokes only in the third person, and apologize to that person afterwards.
    They say goodbye on the evening before, and leave without a word.
    They braid messages into their hair, and some marriages have ended over a haircut.
    They keep time by the smell of certain flowers.
    They offer the best seat to the youngest.
    They own no locks, and a great many dogs.
    They weep in public and get angry in private.
  `),
  cultureRite: lines(`
    When a child walks for the first time, the whole street walks along.
    Twins are raised by two families, and meet on their seventh birthday.
    At the summer solstice the oldest songs are sung backwards, to loosen the year.
    Whoever becomes a grandparent may break one law.
    A marriage begins with a quarrel in front of everybody, so that it has been done.
    The dead are given letters to carry, and there is a queue at each funeral.
    Peace is made by exchanging {cooks|children|songs|dogs} for a year.
    On the first day of snow all work stops, and nobody has to explain anything.
    Before a hunt the hunters ask the youngest child for forgiveness.
    Widowers are fed by seven houses for seven weeks, and are expected to gain weight.
    A liar has to wear a {red|straw|very tall} hat until the next market day.
    Once a year everything borrowed is carried back, in a procession that takes all day.
    The names of the living are never carved into stone.
    Whoever leaves gets a handful of earth, and has to bring back a handful of another.
    New leaders are carried to the seat, and have to struggle a little.
  `),
  cultureFood: lines(`
    Every meal begins with something bitter, so that the rest can only get better.
    They bake a bread that lasts for a year, and use it as a hammer until then.
    Soup is served last, and it contains everything that came before.
    Nothing that has looked at them is eaten.
    Their spices are so hot that strangers hear voices, and some have taken down what was said.
    They cook in the ground, under hot stones, and dig lunch up in the evening.
    Cheese is inherited.
    The best piece is thrown into the fire, and everybody looks at it with regret.
    They eat in the dark on holy days, and find out a lot about each other.
    They smoke everything: fish, plums, tea and, now and then, a letter.
    Everybody brings a bowl of their own, and a broken one is buried.
    Their wine is made of {birch sap|sour milk|cactus|roses}, and is stronger than it smells.
    Eggs are a currency, and breakfast is a display of wealth.
    Who cooks may not speak, and who speaks may not cook.
    They know {2d6+10} kinds of porridge, and a stranger knows two: too hot and too much.
    At harvest they bake a loaf as large as a door, and carry it around the fields.
  `),
  cultureView: lines(`
    Children everywhere play at being them, and always want to be the chief.
    They are asked for advice in secret, and insulted in public.
    Merchants like them, since they never haggle. Merchants have begun to suspect something.
    Their name for themselves means “people”. The name that others use means “late”.
    They are blamed for every eclipse, and have started to sell tickets.
    The crown counts them as loyal. They have never said so.
    Doctors send for them when nothing else has helped, and through the back door.
    Travelers come home with two stories about them, and both are about being fed.
    Old treaties call them “the other owners of the land”, and the lawyers hurry past that line.
    Their songs are sung in every tavern, with worse words.
    They are feared for a battle that took place {2d10*10} years ago, and that they lost.
    Painters love them, and always put them in front of a sunset.
    It is said that they cannot lie. They have never denied it, which should give one pause.
    {Society} admires them, and has brought them nothing but trouble by it.
    People cross the street to them in bad times, and away from them in good ones.
  `),
  cultureTrouble: lines(`
    A road is being built, straight through everything that matters to them.
    The one who knew the songs has died, and had been putting off teaching the last one.
    The school in the city takes their children, and gives back clerks.
    Their herds, fields or nets have been empty since {season}.
    One of them has become rich, and nobody knows how to treat that person.
    They have been invited to settle in {Town}, and told that it is an invitation.
    Somebody has stolen the oldest thing they have, and it must have been one of them.
    They took in a stranger who now sits at the head of the table.
    An old law gives them the whole valley. {Known} has found out at the same time as they have.
    The signs for the great journey have come, {2d10+10} years too early.
    Missionaries of {God} are polite, patient and have bought the well.
    Two grandmothers have stopped talking, and with them {1d4+2} villages.
    Soldiers look for deserters among them, and do not look very closely whom they take.
    They are fewer each year, and the houses of those who left are still swept.
    A scholar has written down their secrets, with pictures, and it sells well.
  `),

  // ---- history ----
  eventAfter: lines(`
    A third of the houses in {Town} got new owners, who never asked about the old ones.
    The day was taken out of the calendar, and debts that were due on it are still disputed.
    An entire generation learned to sleep with their shoes on.
    The borders stayed where they were. Everything else moved.
    Somebody invented the lock with two keys, because of it.
    The bells were melted down, and for years nobody knew what time it was.
    The temples got rich in those years, and the priests got careful.
    The roads got wider, so that one can leave faster.
    The children of both sides were raised together, by decree, and it nearly worked.
    The language lost a word and gained a curse.
    There has been no king by that name since then.
    It brought {trade} into the land, and with it a whole new kind of quarrel.
    The survivors meet every year at {inn}. There are {1d6+2} left.
    Taxes were doubled for one year. That was {2d10+30} years ago.
    The river got a new bed, and the old bridge still stands in a meadow.
    People began to write things down.
    Every house in {Town} got a cellar, and every cellar a second exit.
    The guilds got the right to carry swords, and have never given it back.
    The forest came back, over the fields, in perfectly straight rows.
    For {1d6+2} years no wedding was held in the whole land.
    Poets got a subject, and the land got a great many bad poems.
  `),
  eventTrace: lines(`
    A tavern song names all who were there, and one name too many.
    The ground there stays warm, and cats know it.
    In a chapel in {Town} there are {2d6+4} helmets, and somebody polishes one of them.
    The trees still lean in one direction.
    A road leads there, well kept, and no map shows what it was for.
    {person} receives a pension for it, from an office that was closed long ago.
    There is a painting of it in which the painter has hidden an accusation.
    The chest with the documents stands in {a place}, under a tablecloth.
    Sheep will not graze there, and shepherds do not force them.
    A stain on the floor of {inn} comes back after every cleaning.
    One can still buy medals from it, cheaply, with the names on them.
    A wall in {Town} is full of names, and there is still room at the bottom.
    The uniform hangs in a wardrobe in {a ruinPlace}, freshly pressed.
    An echo in the valley repeats one sentence from that day.
    The old measuring posts stand in the fields, and the numbers on them have changed.
    There is a recipe from that time, which nobody cooks without a reason.
  `),
  eventDoubt: lines(`
    The letters that prove it are written on paper that did not exist yet.
    Both sides have thanked the same person, in secret.
    The maps of that time show nothing at the place, not even the place.
    There were more survivors than people.
    The bell rang an hour before it happened. The ringer could never explain it.
    Nobody can name a single person who was against it, which is impossible.
    The treasury paid for the monument a year earlier.
    Each witness describes the weather differently, and all of them swear to it.
    The body of {hero} was buried in {1d4+1} towns.
    {Society} has the same date on its seal, and is supposed to be much older.
    One name has been scratched out everywhere, by the same hand, over a hundred years.
    An account from abroad tells the same story, with the sides exchanged.
    The official report ends in the middle of a sentence.
    It is known only from one book, and its author was famous for novels.
    Somebody won a great deal of money on the outcome.
    The dead were counted in the evening. The battle, fire or flood came at night.
  `),

  // ---- scenes ----
  sceneWho: lines(`
    {1d4+2} children with a plan, and no adult in sight
    {person}, who has been waiting for exactly these people for {1d6+1} days
    a merchant with a locked wagon, and something in the wagon that hums
    two families with the same coffin
    an old woman with a loaded crossbow and excellent manners
    {official}, in the clothes of a servant
    {beasts}, tame, without their owner
    a choir of {2d6+3} people who do not stop singing
    {person}, who is being married against both their will and the schedule
    a soldier who guards something that was taken away long ago
    somebody who looks like one of the party, apart from the scar
    {1d6+2} monks, who have sworn silence and wave their arms wildly
    a judge, a rope and a very small crowd
    a tax collector who has been robbed down to the shirt
    {person}, half buried, in good spirits
    the crew of a ship, a day's walk away from any water
    a healer with more patients than hands
    a hunter and {a beast}, back to back
    {1d4+1} people with bags over their heads, and nobody who brought them
    actors in costume, who do not know that the knife is real
    somebody who is invisible, and eats an apple
    a messenger of {Society}, lost, proud and close to tears
    a knight who has sworn to let nobody pass, and has forgotten to whom
    {person}, with a list and a pencil, counting the party
  `),
  sceneWant: lines(`
    They want to be arrested, as soon as possible and for something small.
    They want to know what day it is, and the answer frightens them.
    They want to get rid of {a smallThing}, and it has to be taken willingly.
    They want to win a bet, and the party is the subject of it.
    They want a doctor, a priest or a carpenter, in this order.
    They want to hide somebody, and have put them in the worst possible place.
    They want to finish what they began, and need one more pair of hands.
    They want an apology. It does not matter much from whom.
    They want to be paid for something that the party has never ordered.
    They want to keep everybody here until the sun is down.
    They want to warn the party, and are not believed by anybody.
    They want to be taken along, all of them, to {Town}.
    They want to stop a wedding, a hanging or a letter.
    They want to have been the first, and the party has spoiled it.
    They want to lose, and it has to look real.
    They want the horse. Only the horse.
    They want to find out who talked.
    They want to bury something, in peace, and with somebody who says a few words.
    They want an honest answer to a dishonest question.
    They want to swap places with the party until tomorrow.
  `),
  sceneTurn: lines(`
    Somebody faints, and the mask slips.
    A dog runs up, full of joy, to exactly the wrong person.
    The money is counted, and there is too much of it.
    Everybody hears the same voice, and each hears something else.
    The rope breaks, the bridge holds, or the other way around.
    A letter falls out of a coat, and it is addressed to one of the party.
    Rain washes the color out of a beard, a flag or a horse.
    The child in the group gives a clear order, and it is obeyed.
    One side surrenders before anything has happened.
    Somebody pays for everything, and goes.
    The dead one sits up and asks for water.
    A flock of birds falls silent all at once, and everybody looks up.
    The old enemy steps in front of the party, and takes the blow.
    All the lights turn {green|blue|low} for the time of one breath.
    The thing in the box knocks from inside.
    It is discovered that both sides have been hired by the same person.
    Somebody begins to laugh, and cannot stop, and then it spreads.
    A name is said that should not be known here.
    The guards run away, and not from the party.
    The clock strikes, and everybody except for the party drops what they hold.
    One of them asks for a dance.
    Somebody has counted the people again, and there is one more.
  `),
  sceneEnd: lines(`
    They are invited to dinner, and it would be dangerous to refuse.
    {person} now believes that the party works for {Society}.
    The place is empty the next morning, as if nobody had ever been there.
    They have a horse too many, and somebody will come and ask about it.
    A rumor about it reaches {Town} before they do.
    Somebody has taken a strand of hair from each of them.
    The debt is settled, and a larger one begins.
    There is blood on the map, exactly where they wanted to go.
    One of the others writes to them from then on, long letters, once a month.
    They are heroes in a village that they will never find again.
    What they let go comes back, grown, in {1d4+1} years.
    {Known} hears of it, and laughs for the first time in a long while.
    They sleep well that night, all of them, and that is suspicious.
    Somebody thanks them with a word in a language that is no longer spoken.
    A song about it gets the names wrong, and the rest is too accurate.
    The right person gets away, and the wrong one is grateful.
    They find out a week later whom they have really helped.
    A door stays open behind them that had always been closed.
  `),

  // ---- characters, towns ----
  mood: lines(`
    People argue from window to window, and lower their voices for strangers.
    People are in mourning, and will not say for whom.
    People know the price of everything, and ask about it as a greeting.
    People have put their best chairs outside, and wait for somebody important.
    People are generous with advice and careful with names.
    People have a joke that nobody will explain to visitors.
    People are so used to miracles that they complain about the noise.
    People work in teams, eat in teams, and look with pity at those who travel alone.
    People hurry home at the same hour, all of them.
    People are proud of the worst cooking in the land, and serve second helpings.
    People greet one another with last night's dream.
    People have all been somewhere else once, and have decided against it.
    People pay their debts at once, and get uneasy when somebody does not.
    People are kind until sunset.
    People sing at work, and the song gets faster when somebody is watching.
    People have begun to lock their doors, and are ashamed of it.
    People mention {Known} in every second sentence, and look over the shoulder in every third.
    People are young, loud and only here until they have enough money.
    People let their animals decide whom to trust.
  `),
  background: lines(`
    In {Town} there is still a bed for {name}, made every week. Childhood was {origin}. {turn} {now}
    {name} has been declared dead once, in {Town}, and has never corrected it. {turn} {now}
    There were {1d6+2} children, and {name} was the one who was sent away from {origin}. {turn} {now}
    {name} left {origin} on foot, with {a smallThing} and the wrong directions. {turn} {now}
    {name} was born on the road, and {origin} was only the first long stop. {turn} {now}
    Ask about {origin}, and {name} talks for an hour. Ask about what came next, and it gets quiet. {turn} {now}
    {name} owes everything to {person}, who taught {them} to {lesson}. {turn} {now}
    For the first years there was only {origin} and the wish to get away from it. {turn} {now}
    {name} was the clever one in {origin}, and everybody else paid for the school. {turn} {now}
    Where others have a family, {name} had {origin} and {relative}. {turn} {now}
    {name} came here to become {childWish}, and has not quite given up. {turn} {now}
    Two families claim {name} as their own, and only one of them lives in {origin}. {turn} {now}
    What {name} tells about the early years is true, and happened to somebody else. In fact there was {origin}. {turn} {now}
  `),
  faith: lines(`
    Counts the beads of {God} in the pocket, without noticing it.
    Has converted {1d4+2} times, each time for love.
    Thinks that the gods are a kind of weather. One takes a coat.
    Lights a candle for everybody who is mentioned in an argument.
    Made a promise to {God} on a sinking ship, and is still looking for a cheap way to keep it.
    Collects holy pictures, for the frames.
    Argues with priests for fun, and goes home unhappy.
    Believes in signs, and finds the ones that suit.
    Keeps all the fasts of one faith and all the feasts of another.
    Was blessed by mistake, in place of somebody else, and feels like a thief.
    Prays standing, fully dressed, with one hand on the door.
    Says grace in the name of a god whom nobody knows.
  `),
  usualDay: lines(`
    The first hour belongs to the accounts, the last one to the cards, and in between people are in the way.
    {They} buys two breakfasts each morning, and gives one of them away, always to somebody else.
    {They} walks the same street up and down, and writes down who is missing.
    {They} can be found at {inn} from noon onwards, at the table from which one sees both doors.
    {They} does everything in the same order, and the day on which {they} did not is still talked about.
    {They} sleeps through the morning, apologizes through the afternoon, and comes alive at dusk.
    {They} feeds {beasts} at dawn, and says that somebody has to.
    Every day at four {they} looks at {the road|the harbor|the clock}, and every day at five {they} gives up.
    {They} teaches the children of the neighborhood things that their parents do not want to know about.
    Half the day is spent with looking for {a smallThing}, and the other half with what {they} finds instead.
    {They} leaves the house three times and comes back four times, say the neighbors.
  `),
  sightVillage: lines(`
    **The Last House**, whose owner is paid to keep a light on
    **The Stone Table**, where deals are made, and where somebody always wins
    **The Sheep Bridge**, too narrow for a wagon, and everybody has a story about that
    **The Cold Forge**, where the hammer can be heard on some Sundays
    **{person}'s Orchard**, from which everybody steals, as the owner intended
    **The Scarecrow**, which wears better clothes than most people here
    **The Ice Cellar**, in which something is frozen that is older than the village
    **The Bread Oven**, lit once a week, and the news is baked along with it
    **The Painted Barn**, with a picture of the whole village, and it is kept up to date
    **The Grave at the Crossroads**, without a name, with fresh flowers
    **The Weighing House**, where a cheat was once weighed in gold, and found too light
    **The Hollow Oak**, which is used as a post office
    **The Goat Shed**, in which the treasury is kept, since nobody would look there
    **The Singing Fence**, which whistles a tune when snow is coming
    **The Ferry Bell**, which one rings, and then waits, sometimes for days
    **The Common Kettle**, large enough for a cow, with a history that nobody tells at dinner
    **The Old Kennels**, empty, where one still hears barking
    **{person}'s Chair**, in front of the house, and nobody else has ever sat on it
    **The Half Tower**, whose stones were used for everything else
    **The Cherry Row**, one tree for each who did not come back
  `),
  sightTown: lines(`
    **The Clock Without Hands**, which strikes correctly
    **The Needle Market**, a street so narrow that one trades from window to window
    **The Salt Cellar**, whose tunnels are longer than the town
    **The Blue House**, which is for sale, always, to nobody
    **The Steps of {virtue}**, {2d6*10} of them, and lovers count them differently
    **The Dog Fountain**, where the animals drink first, by law
    **{person}'s Cabinet**, with wonders for two copper, and one that is free
    **The Duelists' Meadow**, where the grass grows very well
    **The Lamp Makers' Lane**, never dark, and never quite quiet
    **The Scales of the Market**, which are checked each morning by a child
    **The Upside-Down House**, built after a bet, and lived in by the winner
    **The Waiting Room**, a bench below the gate, with the same people on it every day
    **The Glove Bridge**, on whose railing lost gloves are put, and some of them wave
    **The Old Customs House**, where a parrot still asks for papers
    **The Wall of Notices**, in {1d4+2} layers, and one reads the town's history by peeling
    **The Garden of the Widows**, which men enter only when invited
    **The Echo Arch**, which answers with a short delay and, rarely, with other words
    **The Chess Square**, where the pieces are children on holidays
    **{inn}**, open at all hours, as the key was lost years ago
    **The Hospital of {virtue}**, with clean beds and one locked wing
  `),
  lawHere: lines(`
    Songs about the ruler have to be submitted in advance.
    Every visitor is counted in, and nobody has thought of counting them out.
    Weapons are allowed if they have a name.
    It is illegal to die here without having settled one's bill.
    The fine for a lie in court is a day in the kitchen of the one who was lied about.
    Cats may not be disturbed, and several have property.
    Taxes are paid in work, and the walls have got very high.
    There is only one law, and it is {2d10*10} pages long.
    Judges are brought from elsewhere, and leave the same evening.
    Windows that face the temple must be closed, or very clean.
    Every seventh prisoner is released, which has led to long discussions about who is sixth.
    Foreign coins are taken at half their value and given back at double.
  `),
};
