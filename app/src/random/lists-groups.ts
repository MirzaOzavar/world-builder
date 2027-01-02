// More of organizations, lands and gods.
import { lines } from "./write";

export const GROUPS = {
  guildType: lines(`
    Guild of bakers and brewers
    Guild of printers
    Guild of carters
    Guild of miners
    Guild of actors
    Guild of locksmiths
    Guild of gravediggers`),
  thievesType: lines(`
    Syndicate
    Brotherhood of beggars
    Pirate crew on land
    Family business, of a sort
    Ring of kidnappers
    Black market`),
  faithType: lines(`
    Order of pilgrims
    Silent order
    Temple guard
    Inquisition
    Order of beggar monks
    Missionaries
    Brotherhood of the dying`),
  secretType: lines(`
    Order behind the throne
    Club with a false name
    Society of the undead and their friends
    Brotherhood of assassins
    Circle of seers
    Hidden court`),
  companyType: lines(`
    Honor guard for hire
    Siege specialists
    Company of exiles
    Mounted archers
    Ship's company without a ship
    Rescue company`),
  schoolType: lines(`
    School of healers
    Conservatory
    School of thieves, officially of locksmiths
    Observatory
    School for diplomats
    Traveling school
    Museum with a research department`),
  houseType: lines(`
    Noble house
    Old merchant dynasty
    Royal side line
    House in exile
    Warrior clan
    House that was ennobled last year`),
  rebelsType: lines(`
    Rebel army
    Underground movement
    Peasant league
    Exiled government
    Freedom fighters, or bandits
    Resistance`),
  cultType: lines(`
    Cult
    Cult of the end
    Cult around a living person
    Forbidden faith
    Mystery cult
    Cult of a sleeping thing`),
  troupeType: lines(`
    Circus
    Theater company
    Orchestra
    Band of traveling players
    Ballet of the capital, in flight
    Puppet theater with an army of puppets`),

  guildPurpose: lines(`
    Tests, seals and overcharges.
    Keeps a technique secret that everybody has long guessed.
    Cares for its old people, its orphans and its monopoly.
    Negotiates with the crown, and lately for the crown.
    Fights against machines, with the help of very good machines.
    Sets the price of {trade} every morning behind closed doors.`),
  thievesPurpose: lines(`
    Runs everything that is forbidden, and is the reason why it is forbidden.
    Steals memories, letters and reputations. Gold is too heavy.
    Lends money at a rate that is measured in fingers.
    Gets people out of prison, and others in.
    Owns half of the watch and rents out the other half.
    Smuggles people over the border, some of them against payment.`),
  faithPurpose: lines(`
    Copies the holy book by hand, and each copy has one deliberate mistake.
    Accompanies the dying, and writes down their last words.
    Waits at the place where the god will return, and has run out of food twice.
    Protects pilgrims, for nothing, with very sharp swords.
    Prays without a break, in shifts, for {2d10*10} years. Nobody dares to find out what happens otherwise.
    Gathers forbidden books in order to burn them, and reads them first, to be sure.`),
  secretPurpose: lines(`
    Keeps a door shut. It is all they do, and all they talk about.
    Breeds a family line towards one certain child.
    Ends wars by removing {1d4+1} people before they begin.
    Protects the world from a truth, and is no longer sure which one.
    Swaps rulers for better copies.
    Was founded as a joke. Then somebody answered.
    Steers the price of bread, and with it everything else.`),
  companyPurpose: lines(`
    Takes on the hopeless contracts, for the songs.
    Guards caravans, and is suspiciously often attacked by people it knows.
    Buys prisoners free and lets them work it off.
    Serves as an army for cities that have none, and as a threat to all others.
    Looks for a land of its own, and would pay with blood.
    Finds the missing. The price is a year of service.`),
  schoolPurpose: lines(`
    Teaches what has been forbidden elsewhere, in the evening courses.
    Finds gifted children before others do.
    Measures the world, and quarrels about the result.
    Keeps dead languages alive by swearing in them.
    Sells answers to rulers, and questions to everybody else.
    Trains {2d6+4} pupils a year. Only as many leave as there are free places outside.`),
  housePurpose: lines(`
    Wants back what was taken from its grandparents: a castle, a title and a river.
    Marries its children into every other house, and waits.
    Keeps up appearances. It is a full-time occupation for {2d10+20} people.
    Holds one office at court that nobody understands and nobody can abolish.
    Collects debts of honor, and never forgets to mention them.
    Protects the land below its castle, and what lies under it.`),
  rebelsPurpose: lines(`
    Wants to bring down {Known}, and has made no plans for the day after.
    Robs tax wagons and returns the money, less expenses.
    Prints pamphlets, hides people and waits for a signal.
    Fights for a border that only old maps show.
    Wants to put a child on the throne who would rather keep goats.
    Was nearly beaten, until somebody began to send weapons. Nobody has asked who.`),
  cultPurpose: lines(`
    Wants to wake what sleeps below {Town}, gently, with songs.
    Prepares for a guest. There are already towels.
    Collects {trade}, names and firstborn animals for a day that only {leader} knows.
    Promises to take away all pain, and it does, and that is the trouble.
    Believes that the world has already ended, and behaves accordingly.
    Feeds something. At first it was milk.`),
  troupePurpose: lines(`
    Brings joy to small towns, and letters to people who must not receive any.
    Plays one single piece, a little different every time, until somebody in the audience confesses.
    Entertains the court and steals its secrets in the interval.
    Gives a home to everybody who does not fit in elsewhere.
    Flees from an audience that has followed it for years.
    Looks for the lost last act of a play.`),

  orgSymbol: lines(`
    A {beast}'s skull
    A knot of three colors
    {a sign}, drawn in one line
    A {color} glove, worn on the left
    A tattoo that only shows in heat
    {a sign} turned upside down
    A {smallThing} in a circle
    Three drops, one of them {color}
    A door, slightly open
    A {color} thread in the hem
    A word that is written, never spoken
    Nothing. That is how one recognizes them`),
  orgStory: lines(`
    {name} was founded by {person}, who was thrown out a year later.
    {name} goes back to a shipwreck: {1d6+5} survivors, one oath.
    {name} was set up by the crown, which would now like to forget it.
    {name} split from a larger group over the question of who pays for dinner. It is still not settled.
    {name} was born in a prison, and its first rules were scratched into a wall.
    {name} took its name from an older group, together with its enemies.
    {name} has been destroyed {1d4+1} times, as far as the public knows.
    {name} began with a single good deed, and has been living on it ever since.
    {name} was the idea of a widow who had had enough.
    {name} was won in a wager by the grandmother of {leader}.
    {name} grew up during the plague, when nobody else would do the work.
    {name} exists because of a mistake in a contract, which both sides now find useful.`),
  orgSize: lines(`
    It has {1d6+4} members. They sound like many more.
    It is a family, with in-laws: {3d10+20} people and no secrets.
    It had thousands once. {3d10+12} are left, and they are the stubborn ones.
    Almost anybody can join, and that is why there are two lists.
    {leader} leads {1d4+2} groups that do not know of each other.
    There are more offices than members, so everybody has two titles.
    It grows by about {1d6+2} people a month, which worries others.`),
  orgWays: lines(`
    Decisions are taken by vote. The ballots are black and white, and there are always too many black ones.
    Once a year all meet at {inn}, each by another way.
    Whoever leaves is given a feast, a gift and {1d6+1} hours' head start.
    Real names are not used. {leader} is the only one who has all of them.
    Each member has a partner, and each is responsible for the mistakes of the other.
    A ledger lists all favors. It is worth more than the treasury.
    The dead stay members, and have the right to vote.
    Uniforms are worn only where nobody would expect them.
    There is a test on the first day, and nobody says that it is one.
    Money goes up, orders go down, and questions stay where they are.
    Messages are hidden in {trade}.
    Quarrels are settled by a game, and {leader} is very good at it.
    All members learn the same lullaby, and it is no lullaby.
    Nobody may own more than fits into one chest.
    New members are given the work that {leader} hates.
    Traitors are not punished. They are simply never spoken to again, by anybody, in any town.`),
  orgTrouble: lines(`
    {leader} wants to retire, and nobody can afford to let that happen.
    There are two books of rules by now, and two groups who swear by them.
    One member has become famous, and that is bad for business.
    A spy has been found. It was the best member, and they would like to keep them.
    The headquarters were sold by mistake.
    Every plan of the last year was known to the enemy. Only {1d4+2} people knew them.
    {leader} has fallen in love with an enemy, and orders have been getting strange.
    An heir of the founder has appeared and wants everything back.
    They have reached their goal, and do not know what to do now.
    The protector at court has died, and the old charges are on the table again.
    A younger group uses their name, and is better at it.
    {leader} has made a promise to {Society}, and the day is {season}.
    Winter is coming and the treasury holds {2d6*10} gold and a great many promises.
    The oath that holds them together contains a word that used to mean something else.`),

  guildName: lines(`
    The Worshipful Company of {Town}
    The House of the {Color} {sign}
    The Lamplighters of {Town}
    The Needle and Thread
    The {beast} Carters
    The Hands of {Town}`),
  thievesName: lines(`
    The Uncles
    The {Color} Ledger
    The Quiet {beastsOf}
    The Low Table
    The Other Watch
    The Candle Ends
    The {lastName} Family
    The Long Pockets`),
  faithName: lines(`
    The Order of {God}
    The Barefoot Brothers
    The Watchers of the {sign}
    The Daughters of {God}
    The Order of the Open Gate
    The Silent of {Town}`),
  secretName: lines(`
    The Ninth Table
    The Gardeners
    The Hour after Midnight
    The {beast}'s Shadow
    The Quiet Majority
    The Unwritten
    The Order of the {smallThing}
    The Cartographers`),
  companyName: lines(`
    {lastName}'s {beastsOf}
    The Last Hundred
    The Oath of {Town}
    The {Color} Spears
    The Unpaid
    The Second Wind
    The {beast} Riders`),
  schoolName: lines(`
    The {lastName} Institute
    The House of {virtue}
    The School below the Stairs
    The Collegium of {Town}
    The Academy of Useful Errors
    The {beast} School`),
  houseName: lines(`
    House {lastName}
    The House of {Town}
    House {lastName} of {Town}
    The {lastName} Family
    The {Color} House
    House {Color} {beast}`),
  rebelsName: lines(`
    The Free People of {Town}
    The {Color} Dawn
    The Sons and Daughters of {Land}
    The Pitchforks
    The Army of {virtue}
    The Unbent
    The Ninth of {virtue}`),
  cultName: lines(`
    The Children of the {sign}
    The Welcome
    The Mouth of {God}
    The Patient
    The Choir Below
    The Washed
    The Society of {virtue}
    The Long Supper`),
  troupeName: lines(`
    {firstName}'s Marvelous Circus
    The {Color} Curtain Players
    The Wandering {beastsOf}
    The Theater of {virtue}
    The Fools of {Town}
    The Royal Company, No Longer
    The Moonlight Orchestra`),

  // ---- lands ----
  nationLand: lines(`
    {name} is a strip of coast, {2d10*10+100} miles long and never more than a day wide.
    {name} lies in a ring of mountains with {1d4+1} passes, and has never been conquered by anybody who wanted to stay.
    {name} is flat, wet and rich, and has more dikes than roads.
    {name} spreads around an inland sea, and its two halves meet only by ship.
    {name} is a land of ruins. Its people live between the walls of somebody greater.
    {name} was a province, then a battlefield, then a province again, and is now surprised to be a country.
    {name} has winters of {1d4+5} months, and everything else there follows from that.
    {name} lies on a high plateau, near the sky and far from everybody.
    {name} is made of valleys, and each has its own saint, soup and grudge.
    {name} is mostly desert, apart from one green line on which everybody lives.
    {name} consists of everything that its neighbors did not want.
    {name} was covered with forest. There are {2d6+3} sacred groves left, and each is guarded.`),
  nationPeople: lines(`
    Its people write everything down and believe only what is stamped. {custom}
    Its people love horses, arguments and weddings, and often all three at once. {custom}
    Its people are shaped by the sea: half of them are always away, and the other half runs everything. {custom}
    Honor counts for more than money there, and shame for more than death. {custom}
    Town and countryside hardly understand each other, and dress so that one can see it. {custom}
    Its people are proud of having no heroes. {custom}
    Old people decide, young people emigrate, and both complain. {custom}
    There are {1d4+2} peoples in one land, and every government counts ministers by their ancestors. {custom}
    Its people seem cheerful, and have {2d6+5} words for grief. {custom}`),
  virtue2: lines(`
    brave sailors
    strong coffee
    long funerals
    their cooks
    unreadable contracts
    sharp tongues
    great hospitality
    never being on time
    beautiful carpets
    proud beggars`),
  custom: lines(`
    Doors are never locked at night, and it is a disgrace to close the curtains.
    Children are given their names at the age of seven, and choose them themselves.
    Whoever wins a fight has to pay the healer.
    Guests bring their own cup, and leave it there if they want to come back.
    The left hand must not be offered to anybody but an enemy.
    The dead are not spoken of for a year, and then for a whole night.
    Marriages are for seven years, and can be renewed.
    Each family keeps a fire that has never gone out, and young couples take an ember from it.
    Before every meal somebody must tell one true thing.
    Debts are inherited by the youngest child, houses by the oldest.
    Mirrors are covered when strangers enter.
    People knock on the ground before building, and wait for an answer.
    Apologies are made in public, and there is a square for them.
    Nobody celebrates their own birthday, only that of their mother.
    On the longest night every house takes in one person who has nobody.
    It is rude to praise a child, since something might hear it.
    Hair is cut only after a great loss or a great victory.
    Whoever finds something must keep it for a year before using it.
    Letters are opened by the whole family together.
    Before every voyage something is thrown into the water that one would miss.`),
  nationRiches: lines(`
    It sells {trade} to both sides of every war.
    It is poor in {trade} and rich in people who leave and send money home.
    It lives from tolls: whoever wants to go from north to south has to pass.
    Its banks hold the gold of {1d4+3} other lands, and that is a better defense than any wall.
    It lives from {trade} and from the fear that it will run out.
    It exports scholars, mercenaries and {trade}.
    It has just discovered {trade}, and all its neighbors have just discovered their friendship.
    Nobles own the land, merchants own the nobles, and {trade} pays for everything.`),
  nationTrouble: lines(`
    The capital is to be moved, and nobody agrees where to.
    A holy book has been found that contradicts the other one.
    The war is won, and {2d10*1000} soldiers come home to farms that have been sold.
    The crown is pawned. The pawn ticket has been stolen.
    A prophet walks from village to village, and behind them walk {2d10*100} people.
    The neighbor's heir has been arrested at a fair, a funeral and a fortress, on the same evening.
    The south wants to leave. The north would not mind, were it not for the {trade}.
    The sea rises a hand's width each year, and the council has forbidden measuring it.
    All letters to foreign courts are opened by somebody, and answered as well.
    The old language has been forbidden, and since then everybody speaks it.
    A dead ruler is being kept on the throne until the succession is settled.
    Bandits govern {1d4+1} provinces, and the taxes there have gone down.
    A marriage was supposed to bring peace. The bride has declared war.
    The mages have gone on strike.
    Half of the treasury went for a bridge that leads nowhere, yet.
    A census has found {3d6*100} people too many.`),
  nationArmy: lines(`
    Heavy cavalry, glorious and last used {2d10+20} years ago
    Conscripts who are released for the harvest, so wars end in summer
    An elite of {2d6*100} women who swear never to marry or retreat
    War beasts, and the only people who can calm them
    Engineers first, soldiers second: it wins with bridges, dams and tunnels
    No army at all, but a treaty with everybody who has one
    A militia of guilds, each with its own color and its own plan of battle
    Battle mages, {1d6+3} of them, and every one is watched by two soldiers
    Light infantry that knows every path, and generals who know none
    Ships on the rivers and watchtowers on the hills
    An army of foreigners, so that no citizen can start a revolt
    Old men and boys. The others lie in the last war`),
  kingdomRule: lines(`
    {ruler} was crowned at the age of {1d6+5}, and the former regent still lives in the palace.
    There are two crowns, one for peace and one for war. {ruler} wears the wrong one.
    {ruler} may do anything apart from leaving the palace.
    The people love {ruler}. The nobles are looking into it.`),
  empireRule: lines(`
    {ruler} has {1d4+3} official heirs, and a taster for each meal.
    {ruler} governs by letters. It takes {2d6+10} days until an order arrives, and by then there is another one.
    The Emperor is a god, by law. {ruler} finds the sacrifices embarrassing.
    Since the last conquest more than half of the empire speaks another language than {ruler}.`),
  republicRule: lines(`
    {1d4+2} parties fight over every seat, and {ruler} belongs to none, which is a party as well.
    Offices are drawn by lot among all who can read. {ruler} drew the highest one, and has regretted it since.
    {ruler} may rule for {1d4+1} years, and is then put on trial, by tradition.
    The senate meets in a theater, and it shows. {ruler} has the best entrances.`),
  leagueRule: lines(`
    Each city has one vote and one veto, so {ruler} is the only thing that moves.
    The seat of the League changes every year. {ruler} lives out of suitcases.
    The cities hire {ruler} by contract, and the clause on dismissal is long.`),
  clansRule: lines(`
    {ruler} won the title in a fight, and has to defend it every {spring|autumn}.
    The clans are led by {ruler} in war, and by their grandmothers in peace.
    Each clan sends a child to be brought up at the hearth of {ruler}. It is an honor and a pledge.`),
  theocracyRule: lines(`
    {ruler} was found as a child, by signs, and brought up by people who know all the signs.
    The holy book is the law, and {ruler} decides which page.
    Once a year the god is asked whether {ruler} may stay. The answer has always been yes, and the priests have got nervous.`),
  cityStateRule: lines(`
    {ruler} rules one city, {2d6+3} villages and the only harbor for miles, and that is enough.
    The city elects {ruler} for life, and there are many ways to shorten a term.
    {ruler} is the head of the richest family. There were elections. They were very tasteful.`),
  nomadsRule: lines(`
    {ruler} leads the great herd, and where the herd is, there is the land.
    The {2d4+2} tribes meet at the salt lake each {spring|autumn} and choose {ruler} again, by race, so far.
    {ruler} owns nothing, and everybody eats at that fire.`),
  magocracyRule: lines(`
    {ruler} leads the council of mages, and nobody without magic may vote, marry a voter or ask why.
    Rank goes by power, which is measured every year. {ruler} has found a way around it.
    {ruler} has ruled for {2d10*10+100} years, from a room that nobody may enter.`),
  islandsRule: lines(`
    {ruler} is at sea for most of the year, and rules from there.
    Each island has its own chief, and {ruler} has the only ships that reach them all.
    {ruler} received the islands as a dowry, and has begun to like them.`),
  vassalRule: lines(`
    {ruler} kneels to a larger neighbor once a year, and rules freely for the rest of it.
    {ruler} was sent here as a punishment, and has become one of the locals.
    A foreign envoy sits at the right hand of {ruler}, smiles, and reads all the letters.`),
  cityStateName: lines(`
    The City of {land}
    {land}
    The Sovereign City of {land}`),
  nomadsName: lines(`
    The People of {land}
    The Riders of {land}
    The {Color} Herds of {land}`),
  magocracyName: lines(`
    The Circle of {land}
    The Towers of {land}
    The Magisterium of {land}`),
  islandsName: lines(`
    The {land} Isles
    The {Color} Islands of {land}
    The {Two|Three|Seven|Hundred} Isles of {land}`),
  vassalName: lines(`
    The March of {land}
    The Duchy of {land}
    The Protectorate of {land}`),

  // ---- gods ----
  domain: lines(`
    Bridges and borders
    Sleep and watchfulness
    Trade and honest lies
    Rain and patience
    Beginnings that are hard
    Justice, and the mercy it lacks
    Craft and obsession
    Hearths, kitchens and family quarrels
    The sun, and everything that it burns
    The hunt and the hunted
    Birth and names
    Knowledge that one cannot give back
    Wine, laughter and the morning after
    Mountains and silence
    Revenge, and the end of it
    Animals that live with people
    The sky and its birds
    Time and regret`),
  darkDomain: lines(`
    Forgotten graves
    Cold that comes from within
    Slavery and obedience
    Whispers, and those who believe them
    Blood and inheritance
    Madness that spreads
    War without a reason
    Parasites and false friends
    Drought
    The moment before the fall`),
  spiritDomain: lines(`
    One bridge and those who cross it
    The fog in one certain valley
    Lost keys
    The last day of summer
    An old mill and its wheel
    Songs that are hummed while working
    Crossroads at midnight
    The ice on the lake
    Apple trees
    Secrets told to animals`),
  tricksterDomain: lines(`
    Thieves, actors and heirs
    Wagers and last chances
    Doors that should be closed
    Laughter in the wrong place
    Masks and true faces
    Crossroads and bad directions
    Mistakes that turn out well
    Gossip
    Cheating death, for a while
    Loopholes`),
  saintDomain: lines(`
    Travellers in the snow
    Prisoners, guilty and innocent
    Women in childbirth, and midwives
    Lost causes
    Cooks and the hungry
    Soldiers who did not want to go
    Widows, orphans and stray dogs
    Those who have to forgive
    Sailors, and those who wait for them
    Honest thieves`),
  forgottenDomain: lines(`
    Something to do with doors. The rest has been worn off the stone
    A season that no longer comes
    A people that no longer exists
    The color that was there before blue
    The art of speaking with stones
    A sea that has dried up
    The first fire
    The names of the winds, of which there used to be more
    Sacrifice, as the altar suggests
    Memory, ironically`),
  godSymbol: lines(`
    {a smallThing}
    A {color} hand
    A ladder without rungs
    A {beast} that bites its own tail
    {a sign} made of {bone|straw|glass|rope}
    A burning {tree|ship|book|wheel}
    Three {beastsOf} in a circle
    Two doors, one of them open
    A {color} stone with a hole
    Nothing may be drawn. Followers leave a gap`),
  teaching: lines(`
    Leave every place a little better, or leave it alone.
    A lie that saves a life is a prayer.
    What you fear has already seen you.
    Feed the stranger first and question the stranger later.
    Grief is love with nowhere to go. Give it work.
    Nobody owns the morning.
    Count your friends in winter.
    Ask once. Then get up.
    Let the dead be dead and the living be late.
    A closed fist cannot be filled.
    Mercy is for the guilty. The innocent need justice.
    There is always a second road, and it is uphill.
    Speak last, and listen to what nobody says.
    Finish what you have begun, above all the small things.
    Do not ask the river to wait.
    Whoever plants for the grandchildren need not fear death.`),
  darkTeaching: lines(`
    Nobody is coming. Act accordingly.
    What can be taken was never yours.
    Love is the handle by which others carry you.
    Be the thing that others lock their doors against.
    Every wall was built by somebody who was afraid. Ask of what.
    Give me one. I will give you ten, and then we will talk.
    Mercy is only cruelty with more patience.
    Sleep is practice.
    Hunger is honest.`),
  holyDay: lines(`
    The day of the first snow, whenever it comes
    The night on which all doors stay open
    A week of silence, followed by a day of shouting
    The anniversary of a defeat, which is celebrated louder than any victory
    The last day of every month, when quarrels must be settled before sunset
    The day on which children rule
    The birthday of whoever is the oldest in the village
    A night every {1d6+3} years, for which people prepare their whole lives
    The morning after the longest night, with bread in the shape of {beastsOf}
    Market days, to the joy of the merchants
    The day when the birds leave
    None. Every day is holy, which is hard on the priests`),
  godLook: lines(`
    {name} is shown with empty hands, and followers argue whether they give or ask.
    {name} is always shown from behind, leaving.
    {name} appears as a voice from {well|fire|crowd} or as the third traveller where only two set out.
    {name} looks like the person whom one misses most.
    {name} has as many arms as there are prayers, and some pictures have given up at thirty.
    {name} is a child with old eyes, sitting on {a beast}.
    {name} is shown as {a sign} with a shadow, since everything else was forbidden.
    {name} wears a mask of {gold|bark|bone|paper}, and below it there is another.
    {name} is depicted asleep, and it is considered unlucky to paint the eyes open.
    {name} takes the form of {a beast}, and hunters in this land let every one of them go.`),
  godStory: lines(`
    {name} stole {fire|sleep|death|the first word} from {otherGod}, and has never been forgiven by either side.
    It is said that {name} dug the seas, looking for something, and wept into them.
    {name} gave people {trade}, {virtue2} and doubt, in this order, and called it a day.
    {name} once swapped places with a shepherd for a year. The shepherd did better.
    {name} loved a mortal, who grew old. Since then there have been autumns.
    {name} and {otherGod} play a game, and every war is a move in it.
    {name} was killed in the first age. The worship goes on, and something still answers.
    {name} built the world out of the ruins of an older one, and sometimes a piece of it comes up.
    {name} has a name that must not be said, and it is the one that everybody uses.
    {name} promised to return in {2d10*10} years. That was {2d10*10+200} years ago.
    {name} counts the stars every night, and one is always missing.
    {name} made the {beast} first, and people from what was left.`),
  followers: lines(`
    Soldiers pray to {name} before battle and thieves after it, often at the same altar.
    Followers fast for {1d6+2} days in spring, and are best avoided on the last of them.
    Every family has a small figure of {name} in the kitchen, and it gets the blame for burned food.
    Only {2d6+3} temples are left, and they are in places that are hard to reach on purpose.
    The high priests are chosen among those who have doubted the longest.
    The faith was forbidden for {2d10+40} years. Older followers still pray with a lookout at the door.
    Nobles support the temple, farmers fill it, and neither sits beside the other.
    The followers carry no sign. They greet each other by not greeting.
    Every follower must teach somebody something before dying.
    The priests are married to the god, and the divorces are spectacular.`),
  gift: lines(`
    Followers can always find one person whom they have lost, and have to live with what they find.
    Priests can take away a memory, and must carry it themselves from then on.
    A true prayer puts out any fire, or lights it. One cannot choose.
    The faithful are never alone, which some find less comforting over the years.
    Animals do not harm those who wear the sign honestly.
    Whoever serves for a lifetime may send one message to the dead.
    Lies told in the name of {name} turn true in the end, in the worst way.
    The chosen do not age on holy days.
    The blessed sleep without dreams, and wake at the right moment.
    Once in every generation somebody gets everything they ask for. They are to be pitied.`),
} satisfies Record<string, string[]>;
