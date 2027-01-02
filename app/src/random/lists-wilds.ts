// Creatures, peoples, events of history and scenes: kinds that were added later.
import { lines } from "./write";

export const WILDS = {
  // ---- creatures ----
  beastCreatureName: lines(`
    {Color} {beast}
    {Town} {beast}
    Lantern {beast}
    {Hollow|Thorn|Glass|Mud|Thunder|Ember|Mourning|Giant} {beast}
    {lastName}'s {beast}`),
  monsterName: lines(`
    The {Color} Hunger
    The {Crawler|Howler|Weeper|Watcher|Swallower} of {Town}
    {Bone|Ash|Salt|Marsh|Night|Rust}{maw|jaw|walker|eater|back|claw}
    The {lastName} Beast
    The Thing below {Town}`),
  undeadName: lines(`
    The {Pale|Late|Drowned|Hanged|Patient|Burned} {Bride|Captain|Judge|Child|Monk|Duke}
    The {Color} Widow
    {firstName} the Unburied
    The Last Guard of {Town}
    The Choir of {Town}`),
  spiritName: lines(`
    {firstName} of the {Reeds|Hearth|Mist|Orchard|Ice|Stairs}
    The {Color} Guest
    The Lady of {Town}
    The {Whisperer|Dancer|Lamp Bearer|Borrower|Counter} of {Town}
    The Old One of the {Well|Hill|Ford|Mill}`),
  plantName: lines(`
    {Widow|Beggar|Saint|Ghost|Hangman|Liar}'s {bloom|vine|root|moss|thistle|cap}
    {Color} {creeper|lily|oak|nettle|orchid|mushroom}
    The Walking {Willow|Oak|Hedge|Briar} of {Town}
    {Sleep|Blood|Star|Grave|Fever}{wort|bell|thorn|weed}`),
  constructName: lines(`
    The {Color} {Sentinel|Porter|Knight|Gardener}
    {lastName}'s {Automaton|Servant|Answer|Masterpiece}
    {Brass|Clay|Stone|Wicker|Porcelain} {Guard|Hound|Nurse|Soldier}
    The Clock {beast}
    Number {2d10}`),
  beastCreatureLook: lines(`
    It looks like {a beast}, apart from the size, which is that of a {cart|house|horse|child}.
    Its fur, scales or feathers are {color}, and they change with the weather.
    It has the body of {a beast} and the patience of something much older.
    It has {1d4+2} eyes, and only closes one at a time.
    Its antlers, horns or spines carry {moss|lights|old arrows|nests}.
    One sees its breath first, even in summer, and then the rest.
    It is beautiful, and it takes a moment before one notices the claws.`),
  monsterLook: lines(`
    It has too many joints, and uses all of them.
    It is mostly mouth, and the mouth speaks.
    It wears the skins of what it has eaten, and wears them well.
    It is the size of a barn, and nobody has ever heard it come.
    It has no face, only a smooth place that turns towards one.
    Chains hang from it, broken from the inside.
    It looks different to everybody, and always like something from childhood.
    Its skin is like wet stone, and words have been carved into it.`),
  undeadLook: lines(`
    The clothes are those of a feast, and the jewels have grown into the skin.
    Water runs from the sleeves without end, and it is salt water.
    It looks alive by candlelight, and only by candlelight.
    There is still a rope around the neck, and it pulls in one direction.
    Bones, neatly held together by {wire|roots|ribbons|prayers}.
    One sees through it, and behind it one sees the room as it used to be.
    It carries the own head, politely, under the arm.`),
  spiritLook: lines(`
    It appears as somebody whom one nearly recognizes.
    It is a light, a voice and a smell of {rain|bread|smoke|apples}.
    It is as tall as a child, as old as the hill and dressed in {leaves|mist|borrowed clothes}.
    It has the feet of {a beast}, and hides them, and is offended if one looks.
    Only its reflection can be seen, in water, windows and eyes.
    It is made of {reeds|sparks|snow|shadows} and has very good manners.`),
  plantLook: lines(`
    Its leaves turn to follow people, not the sun.
    It flowers in the color of the nearest person's eyes.
    It looks like any other plant, and that is how it lives.
    Its roots lie above the ground and have been somewhere else yesterday.
    The blossoms are as large as plates, and they close slowly, like hands.
    It grows only on one kind of ground: where somebody has {lied|died|wept}.`),
  constructLook: lines(`
    It was built like a person by somebody who had only heard of people.
    Its plates are {color}, dented, and polished every day, by itself.
    Behind a small window in its chest something is burning, and it is getting low.
    Ivy grows over it, and birds nest in one hand, which it does not move for that reason.
    It is a masterpiece. The face is that of the maker's dead child.
    Half of it is missing, and has been replaced with {furniture|a plow|ship parts|church silver}.`),
  creatureWay: lines(`
    It collects {trade}, and defends its collection to the death.
    It never attacks first. It only comes closer.
    It hunts by sound. Those who know that have survived by singing badly somewhere else.
    It cannot cross {running water|a line of salt|a threshold without being invited|its own tracks}.
    It imitates the voices of those whom it has heard.
    It mates for life, and mourns loudly and with consequences.
    It sleeps for {2d6+2} years and then eats for a month.
    It follows wars, and arrives a day before them.
    It lets one in every {1d6+3} victims go, and nobody knows by which rule.
    It builds: towers of bones, nests of swords, walls without a house.
    It is curious about fire, music and doors.
    It keeps {beasts} the way people keep hens.
    It brings back what has been lost, and wants something else for it.
    It only moves when it is not watched, or when it is pitied.
    It is active at {dawn|noon|dusk|new moon}, and as good as dead for the rest of the time.
    It guards a place that has been empty for generations.
    It feeds on {fear|memories|metal|sleep|warmth}, and is not even cruel about it.
    It obeys a word. Somebody in {Town} is said to know it.`),
  creatureWeak: lines(`
    It is afraid of {mirrors|bells|children|geese|its own name}.
    It can be bribed with {honey|songs|silver|stories|salt}, for one night.
    Wounded with {bone|silver|wood from a gallows|a borrowed blade}, it does not heal.
    Its heart is somewhere else, in {a smallThing}.
    It must count everything that is spilled in front of it.
    It cannot hurt anybody who has eaten with it.
    It is blind to anybody who stands completely still.
    It gives up at sunrise, in the middle of a movement.
    It is bound to keep every promise, and can be tricked into giving one.
    It is lonely. That is the whole weakness, and the whole danger.
    It is old, and one leg gives way on the left.
    Its young are somewhere near, and it can be led away by their cries.`),
  creatureTale: lines(`
    People say it was a person once, and that it still stops in front of one certain house.
    Shepherds leave out {milk|bread|the weakest lamb}, and call it “the neighbor”.
    {Known} has offered {2d6*100} gold for a living one, and nobody has asked what for.
    The first one was seen after {a beast} drank from the well below {a ruinPlace}.
    There are {1d6+1} left, and {Society} breeds more.
    Children sing a counting rhyme about it. The rhyme is a set of instructions.
    A hunter called {person} killed one, and has not been able to enter a forest since.
    Scholars deny it. The scholars of {Town} deny it very loudly, and have put up a fence.
    It saved a child once, and since then half of the village protects it from the other half.
    It is on the coat of arms of {Town}, drawn much friendlier than it is.
    {God} is said to have made it on a bad day, or on a very good one.
    A song calls it by a name. Nobody sings that verse outdoors.`),
  creatureGives: lines(`
    Its tears, if one can get them, take away scars.
    Its hide cannot be cut, which makes it hard to sell.
    Whoever eats of it speaks the truth for a week.
    Its bones hum before an earthquake.
    Nothing. But nobody believes that, so they keep hunting it.
    A tame one is worth more than a castle, and there has never been a tame one.
    Its blood makes an ink that only the dead can read.
    The place where it slept is fertile for {2d10+5} years.
    In its stomach one finds {1d4+2} things that people would pay for, and one that they would pay to hide.
    Gratitude, in one single known case. {person} still lives on it.`),

  creatureNow: lines(`
    It has come nearer to {Town} since {season}, and nobody knows what drives it.
    {person} follows its tracks, alone, and has stopped sending word.
    It has chosen {a ruinPlace} as its lair, and lies there on top of something.
    Two of them have been seen together for the first time in living memory.
    It is wounded, and that has made it cleverer.
    Somebody feeds it at night. There are footprints, small ones.
    It has stopped killing. It collects instead.
    {Society} has caught one, and the cage is at {Town}, and it is not locked.
    A road has been closed because of it, and {Known} is glad about that.
    It stands at the edge of the village every evening, and waits for somebody by name.
    Hunters have come, {2d6+3} of them, and it has begun to hunt as well.
    It is dying, the last one perhaps, and it is looking for a place.`),

  // ---- peoples ----
  cultureName: lines(`
    The {land}
    The {land} People
    The People of {land}
    The {Color} {beastsOf} of {land}
    The Children of {land}`),
  mountainLife: lines(`
    {name} live in high valleys, where every house is a small fortress and every neighbor can be heard but not seen.
    {name} live inside the mountain in winter and on top of it in summer.
    {name} build bridges before they build houses, and trust stone more than wood, words or weather.`),
  coastalLife: lines(`
    {name} live on the water. Going ashore is for weddings, trade and burials.
    {name} live in houses on stilts, and teach their children to swim before they can walk.
    {name} follow the fish along the coast, and each village has three places on which it stands by turns.`),
  steppeLife: lines(`
    {name} ride before they walk, and count wealth in animals, never in coins.
    {name} move with the grass, in tents that can be taken down during one song.
    {name} live in the saddle, and bury their dead facing the horizon.`),
  woodlandLife: lines(`
    {name} live in the forest without leaving a path, and regard roads as a kind of wound.
    {name} plant a tree for each birth, and live in the trees of their great-grandparents.
    {name} take from the forest what it drops, and ask before taking more.`),
  urbanLife: lines(`
    {name} live scattered through the cities of other peoples, always in the same street, always with the same blue doors.
    {name} invented the city, as they say, and have regretted it ever since.
    {name} live in tall houses, one family above the other, with the oldest at the top and closest to the gods.`),
  desertLife: lines(`
    {name} know where the water is, and sell everything but that.
    {name} sleep through the day and live by the stars, after which everything is named.
    {name} live around wells that belong to nobody, and have fought over nothing else.`),
  cultureTrait: lines(`
    They have no word for “mine”, and {2d6+4} words for “borrowed”.
    They show respect by interrupting. Silence means that one has lost interest.
    They measure distances in songs.
    They wear their history: each generation adds a band of color to the coat.
    They never point at people, and never ask for a name directly.
    They laugh at funerals and weep at weddings, and have good reasons for both.
    They trade without speaking, by laying things beside each other.
    They keep their elders hidden from strangers, and tell them everything.
    They consider a promise made indoors worthless.
    They paint their hands for every important talk, and the color says how it will go.
    They argue through proverbs, and whoever has to invent one has lost.
    They believe that the soul travels at walking pace, and rest after each long journey so that it can catch up.
    They cut a little off every loaf for somebody who is not there.
    They see it as rude to be early, dangerous to be late, and never say which time was meant.
    They keep {beastsOf} in the house, and ask them first.
    They carry salt from home, and put it on the tongue before they lie.`),
  cultureRite: lines(`
    At sixteen each of them spends a month alone, and comes back with a name or not at all.
    A couple must build a boat together, and then cross a lake in it.
    Before winter all quarrels are written on {bark|slates|eggs} and smashed.
    Every seventh year nothing is sown, bought or decided.
    When somebody dies the door of the house is taken out and made into the coffin.
    The first tooth, the first grey hair and the last word are kept.
    Judges are blindfolded, and both sides speak with the same voice: that of a hired singer.
    Newborns are shown to the {sea|moon|oldest tree|herd}, and introduced.
    Once in a life everybody has to tell the whole truth to one person. Most wait a long time.
    On the night of masks everybody visits an enemy, and neither may say who they are.
    Before a war both sides dance against each other. {1d4+2} wars have been settled that way.
    Guests receive a cord on arrival, and with each favor a knot is added. It is untied at farewell.`),
  cultureFood: lines(`
    Everything is cooked in one pot that is never washed and never empty.
    They eat with the hands, in silence, and then talk until midnight.
    Their bread is black, sour and {2d10+10} days old, and they get homesick at the smell.
    Their best dish is made of {fermented fish|sheep's stomach|thistles|ants}, and strangers must praise it.
    The cook eats first, in front of everybody.
    Sweet things are for the dead and for children.
    They drink butter in their tea, and honey in everything else.
    Meat is eaten only on days when somebody has returned.`),
  cultureView: lines(`
    Their neighbors call them thieves. They call their neighbors forgetful.
    They are wanted everywhere as {healers|guides|smiths|musicians}, and welcome nowhere.
    They have been promised land {1d4+2} times, and have kept each of the treaties.
    Scholars love them, tax collectors fear them, and both are told stories.
    They were a great empire once. They mention it seldom, and always at the right moment.
    Nobles imitate their fashion and forbid their language.
    Their warriors serve in every army, and never fight against each other.
    Nobody knows how many there are. They smile at the question.
    They are said to bring luck, and have to be careful because of it.
    They blame {Known} for everything, in some cases rightly.`),
  cultureTrouble: lines(`
    The young want to settle down, and the old pretend not to hear it.
    Their sacred place now lies on the other side of a border.
    Half of them have taken up a new faith, and families sit at two tables.
    Somebody is buying their children's toys, old songs and bones, at a good price.
    There are {2d6+3} speakers left of the oldest language, and two of them are not on speaking terms.
    A prophecy names this year, and nobody will say what it says.
    Their leader has signed something in a script that nobody can read.
    Strangers have found {trade} on their land.
    Two clans were divided by a war, and now meet on opposite sides again.
    A disease takes only those who have left.`),

  // ---- history ----
  warName: lines(`
    The War of the {Two|Three|Empty|Stolen} {Crowns|Brothers|Rivers|Thrones}
    The {Color} War
    The Siege of {Town}
    The Battle of {town}
    The {1d8+2} Days' War
    The {lastName} Rebellion`),
  disasterName: lines(`
    The Great {Flood|Fire|Silence|Hunger|Frost} of {Town}
    The {Color} Plague
    The Year without {Summer|Birds|Bread|Children}
    The Fall of {town}
    The Night of Ashes`),
  discoveryName: lines(`
    {lastName}'s Discovery
    The Opening of the {Color} Door
    The Voyage of the {beast}
    The Finding of {town}
    The First Light of {Town}`),
  betrayalName: lines(`
    The Betrayal of {town}
    The {Color} Wedding
    The Night of the {Long Table|Open Gate|Nine Cups}
    {lastName}'s Oath
    The Poisoned Peace`),
  riseName: lines(`
    The Crowning of {firstName} {lastName}
    The Age of {virtue}
    The {Color} Spring
    The Union of {land}
    The Founding of {town}`),
  festivalName: lines(`
    The Feast of {virtue}
    The Night of a Thousand {Lanterns|Candles|Boats|Kites}
    The {beast} Days
    The {Color} Fair
    The Festival of {God}
    Lovers' Market
    The Day of Borrowed Names`),
  warWhat: lines(`
    It began with a stolen {beast} and ended with {1d4+1} fewer countries.
    Two heirs, one throne and {2d6*10} thousand people who had asked for neither.
    One side had the better army, the other had the winter.
    It was fought over {trade}, in the name of {God}.
    {hero} held {town} for {2d10+10} days against everybody, and surrendered an hour before help arrived.
    The decisive battle was won by a mistake: an order was read upside down.
    It lasted for {1d10+4} years, and both sides call it a victory.
    Nobody declared it, nobody ended it, and everybody lost somebody in it.`),
  disasterWhat: lines(`
    It came at night, without a warning, and by morning {town} was no more.
    One in {1d4+2} died, and the others were not on speaking terms with the gods for a generation.
    It began in a {bakery|mine|ship's hold|library}, and nobody put it out in time.
    There had been warnings. {hero} had shouted them from every square, and was in prison when it came.
    The water stood for {2d6+10} weeks. When it went, things lay there that had not been there before.
    The sun did not show for {2d10+20} days, and people did things that they do not talk about.
    It spared a single street, and nobody has forgiven those who lived there.`),
  discoveryWhat: lines(`
    {hero} was looking for {trade}, and found a way to {land}.
    Workers broke through a wall and stood in a city.
    A child brought home {a wonder}, and asked whether it could keep it.
    It was found by two people at the same moment, and they became enemies within the hour.
    {hero} proved that the world is {larger|older|emptier|stranger} than the temple taught, and was given a medal and a guard.
    It had always been there. Somebody merely asked the right question for the first time.
    The expedition set out with {3d10+30} people. {1d4+1} came back, and they were rich.`),
  betrayalWhat: lines(`
    {hero} opened the gate, for love, for money or for peace. There are three versions, and all have witnesses.
    {2d4+4} guests sat down at the table, and one stood up.
    A treaty was signed with an ink that faded after a year.
    The bodyguard had waited for {1d10+5} years, and was the only one who wept.
    {hero} swore loyalty to both sides, and kept both oaths, which was the worst of it.
    The allies arrived on time, and then stood on the hill and watched.
    Everything had been arranged by {Society}, and that came out only {2d10+30} years later.`),
  riseWhat: lines(`
    {hero} came from nowhere, with {2d6+8} followers, and was crowned within the year.
    {1d4+2} small lands became one, by three marriages, one battle and a great deal of paper.
    The old crown was melted down, and everybody got a coin made of it.
    For {2d10+15} years there was peace, bread and hardly any news.
    {hero} turned a camp of refugees into the richest town of the age.
    The serfs stopped working on one and the same morning, and the world was a different one by evening.
    It was the best of times, as long as one did not ask who paid for it.`),
  festivalWhat: lines(`
    For {1d4+1} days nobody may be refused food, a dance or an answer.
    It recalls a rescue, and begins with an hour of complete darkness.
    Every house carries its oldest thing into the street, and tells its story.
    People exchange names, clothes and sometimes houses.
    A straw {beast} is led through the town, judged, and forgiven at the last moment.
    Boats with candles are sent down the river. Whose goes out first must marry, move or apologize.
    There is a race in which the slowest wins, and it takes the whole night.
    All the masks are burned at the end, apart from one. Nobody knows who wears it.`),
  eventAfter: lines(`
    Maps had to be redrawn, and some families still use the old ones.
    A law from those days is still in force, and nobody remembers what it was against.
    The winners wrote the history. The losers wrote the songs, and the songs have lasted longer.
    Since then no child in {Town} has been named {firstName}.
    {Society} was founded in the weeks after it, by those who had seen too much.
    The price of {trade} has never been the same again.
    Two peoples have not married each other since.
    It made {Known}'s family rich, which is mentioned only in whispers.
    A wall was built, and it still stands, in the middle of a field.
    The temple changed its teaching by one word.
    Old people still keep a packed bag beside the door.
    Every year on that day the bells are silent.`),
  eventTrace: lines(`
    A stone stands at the spot, and its inscription has been chiseled off twice.
    {wonderSmall} from those days is in the hands of {person}, who has no idea.
    There is one eyewitness left, in {a place}, and it is not a person.
    In {a ruinPlace} everything still lies as it did on that day.
    A children's game imitates it, and gets one detail right that no book mentions.
    The {lastName} family keeps a letter about it, and has never let a scholar see it.
    In {Town} there is a grave for the unknown, and it is never without flowers.
    One ship, company or caravan has not come home yet, strictly speaking.
    The fields there yield buttons, buckles and teeth each spring.
    Its flag hangs in {inn}, upside down.`),
  eventDoubt: lines(`
    The date cannot be right. {hero} had been dead for two years by then.
    The official number of victims is exactly the number of houses, and nobody has ever asked why.
    It was no accident, and {Society} has the proof.
    The hero of the story was not there. Somebody else did it, and was paid to be silent.
    There are two reports by the same author, and they contradict each other on every page.
    Somebody has cut the same page out of every book in every library.
    It happened a second time, {2d10+30} years later, in the same way, and that was hushed up.
    It was foretold, word for word, in a play that had been performed the winter before.
    It is not over. It has only got slower.
    {God} had nothing to do with it, say the priests, without having been asked.`),

  // ---- scenes ----
  roadName: lines(`
    The Cart across the Road
    Dusk at the {Crossroads|Bridge|Tollgate|Milestone}
    {lastName}'s Toll
    The {Color} Coach
    Halfway to {Town}
    The {beast} at the Milestone`),
  townName: lines(`
    Silence on the Market
    The Twelfth Juror
    The {Color} Procession
    Smoke over {Town}
    An Hour before the Bell
    {firstName}'s Last Word`),
  wildName: lines(`
    The Laid Table
    Against the Wind
    {person} on the Rope Bridge
    The {beast} in the Clearing
    Below the Ice
    Where No Bird Sings`),
  seaName: lines(`
    A Bell over the Water
    The {virtue}, All Sails Set
    Three Days of Calm
    The Rock of {lastName}
    The Knocking Cargo
    Fog, and a {Color} Light`),
  belowName: lines(`
    The Breathing Pillar
    Light below the Door
    Up to the Waist
    The Other Passage
    The {Color} Torch
    Laughter in the Dark`),
  feastName: lines(`
    The Third Course
    A Toast to {firstName}
    The Exchanged Cards
    One Musician Plays On
    The Empty Seat of {lastName}
    The {Color} Cup`),
  roadScene: lines(`
    The road narrows between two rocks, and a cart lies across it.
    A bridge in the mist, with a light in the middle that does not move.
    An inn yard at dusk. All the shutters close as the party arrives.
    A crossroads with a gallows, a shrine and somebody who sells pears.
    A milestone, freshly painted. The number on it is smaller than it was an hour ago.
    Rain, mud, and a column of wagons that has stopped for no visible reason.
    A tollgate without a fence on either side, and somebody in uniform who takes it very seriously.
    The road dips into a wood, and all tracks leave it at the same spot.`),
  townScene: lines(`
    The market is full, and in a moment it will be completely silent.
    A court sits in the open air, and it is short of one juror.
    Smoke rises from a house while its neighbors stand in front of it with folded arms.
    A procession comes up the street, and everybody kneels apart from one.
    Two criers stand at opposite corners and announce the opposite.
    A house is being carried down the street, in pieces, by people who avoid all looks.
    The gates are being closed. It is noon.
    Children have drawn a circle on the square, and no adult steps into it.`),
  wildScene: lines(`
    A clearing in which no bird sings, and in its middle a laid table.
    A frozen lake. Something is walking along below the ice, in step with the party.
    A ravine, a rope bridge, and {person} on it, unable to go forward or back.
    Tall grass, wind, and a place where the grass moves against the wind.
    An abandoned camp with {1d4+3} beds, and one of them is still warm.
    A hill of skulls, old and clean, with fresh flowers on it.
    A hot spring in the snow, and {person} in it, singing.
    Traps, dozens of them, all sprung, all empty.`),
  seaScene: lines(`
    No wind for three days, and now a bell comes over the water.
    A ship on an opposite course, all sails set, with nobody at the helm.
    A rock with a survivor on it, who waves them away.
    Storm. The mast has come down, and the cargo below has begun to knock.
    Fog. Another ship goes past so close that one could shake hands, and nobody on it looks up.
    The water glows, and the glow has an edge, and the edge is moving.
    A boat with a single rower, {2d6+10} days from any coast.
    An island that smells of bread.`),
  belowScene: lines(`
    A hall with {2d4+2} pillars, and one of them is breathing.
    The torches burn lower, and the passage behind them is not the one they came through.
    Water up to the waist, and something brushes past.
    A door with light below it, and behind it somebody is laughing, tired and very human.
    A stair that has been swept, in a place where nobody has been for {2d10*10} years.
    Bones lie in the passage, all of them pointing the same way.
    A cave as large as a cathedral, and far below a single lit window.
    Chains run along the walls into the dark, and now they are being pulled tight.`),
  feastScene: lines(`
    A table for {2d6+10}, and the place cards have been exchanged.
    The musicians stop playing. Only one of them goes on.
    A toast is proposed to somebody who is thought to be dead and comes in through the door.
    The third course is served, and the host has not touched any of the first two.
    The bride has gone for some air, {1d4+1} hours ago, and everybody smiles harder.
    The guest of honor is a chair with a cloak over it, and people bow to it.
    The dance requires pairs, and there is one person too many, as there was last year.
    A dish is carried in under a silver cover, and the dogs leave the hall.`),
  sceneWho: lines(`
    {person}, with {1d4+1} armed companions who are not good at waiting
    {beasts}, hungry, and something that drives them on
    {person}, alone, unarmed and much too calm
    {2d4} soldiers with an order that they do not like
    a child who speaks for somebody who does not want to show their face
    {person} and {person}, who each claim to have been robbed by the other
    a wounded messenger with {a smallThing}
    {Society}, or people who pass themselves off as such
    {1d6+3} villagers with torches, led by {person}
    an old enemy, and they need help
    {person}, who mistakes the party for the ones who have been ordered
    a creature that is more afraid than dangerous, and that is the problem
    a priest, a thief and a goat, tied to one another
    {2d6+4} refugees, and one among them who is not one`),
  sceneWant: lines(`
    They want to get through, and will not say what they are running from.
    They want {a smallThing}, and believe that the party has it.
    They want somebody to decide, and will accept any decision.
    They want to buy time until {dark|dawn|the others arrive}.
    They want revenge on the wrong person.
    They want to surrender, but not to the ones behind them.
    They want to test how far the party would go.
    They want nothing. They are bait, and do not know it.
    They want to be seen here, so that nobody asks where they really were.
    They want to trade a prisoner for food.
    They want the party to sign as witnesses, quickly and without reading.
    They want to go home, and have forgotten where it is.`),
  sceneTurn: lines(`
    The ground gives way, and everybody has to work together for a moment.
    Somebody recognizes a voice.
    The one in charge collapses, and nobody has touched them.
    Fire breaks out, and it is between the party and the way out.
    A third group arrives, and both sides get very quiet.
    It turns out that the weapons are wooden.
    Somebody begins to sing, and the others lower their arms.
    A horn sounds, closer than expected.
    The prisoner is the one who gives the orders.
    The thing that everybody fights over breaks, and it was empty.
    It begins to snow, in the wrong season, and everybody looks at one person.
    The smallest one draws a very large knife.
    Night falls, or the lamp goes out, and when there is light again somebody is missing.
    Two of them turn out to be in love, one from each side.`),
  sceneEnd: lines(`
    Whoever is spared tells of it in {Town}, and adds a little.
    They find a list with {1d6+2} names, and the party's is the only one without a cross.
    One of them leaves {a smallThing} behind, on purpose.
    {person} owes them something now, and hates it.
    The way is free. It was too easy, and everybody feels it.
    What they wanted to prevent happens {2d6+4} miles further on.
    They get {wonderSmall} out of it, and a description of themselves on every town gate.
    The dead do not stay where they were laid.
    Somebody has watched all of it, and applauds.
    The survivors ask whether they may come along.`),
} satisfies Record<string, string[]>;
