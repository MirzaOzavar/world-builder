// What somebody is like: much of it, because nothing tires players more than meeting the
// same person twice. Each `mind` is a whole character in one or two sentences.
import { lines } from "./write";

export const MINDS = {
  personality: lines(`
    {mind} {habit}.
    {mind} {habit}.
    {traits}. {mind}
    {mind} Afraid of {fear}.
    {mind} Loves {love}.
    {mind} Cannot stand {hate}.
    Seems {bad} at first, and is {good} once trust is won. {habit}.
    {good} towards {whom}, {bad} towards everybody else. {mind}
    {good}, but {bad} when {trigger}. {habit}. Loves {love}, and cannot stand {hate}.`),

  mind: lines(`
    Keeps every promise, and therefore makes very few.
    Thinks that kindness is a debt, and pays it back at once to be free of it.
    Forgives everything except being pitied.
    Has an answer to every question, and is wrong in about half of them, with great calm.
    Would rather lose a friend than an argument, and has done so.
    Gives good advice and follows none of it.
    Believes that everybody is better than they seem, and is disappointed twice a week.
    Plans for the worst, and is almost cheerful when it comes.
    Cannot watch somebody work badly without taking over.
    Says yes to everybody, then hides.
    Treats beggars and dukes the same way, which offends the dukes.
    Asks the question that everybody else avoids, and honestly does not know why it gets quiet.
    Lives by rules that nobody else knows, and is hurt when they are broken.
    Needs to be needed. An idle day is a bad day.
    Trusts animals, tools and numbers, in that order. People come later.
    Makes every small thing a contest, and is a surprisingly good loser.
    Was brave once by accident, and has tried to live up to it since.
    Never complains, but sighs so that it can be heard in the next room.
    Collects other people's troubles in order not to think about the one at home.
    Is certain that something wonderful will happen soon. It has been eleven years.
    Speaks about money all the time and gives it away in secret.
    Remembers each insult with its date, and never takes revenge. Remembering is enough.
    Agrees with whoever spoke last, and is ashamed of it at night.
    Does the right thing, late, and angrily.
    Would walk through fire for the family, and has not written to them in years.
    Is at ease only with danger. In peace nothing fits.
    Finds something to admire in everybody, enemies above all.
    Lies about small things and never about large ones.
    Lies about large things and never about small ones.
    Takes jokes seriously and serious things as a joke.
    Wants to be feared and keeps being liked.
    Waits for orders, and carries them out so exactly that nobody gives them lightly.
    Has given up on people, but not on gardens.
    Starts ten things and finishes the eleventh.
    Cannot throw anything away, be it a nail, a letter or an old quarrel.
    Is generous with time, and counts every coin.
    Is generous with coins, and counts every minute.
    Thinks aloud, then wonders how everybody knows.
    Prefers a hard truth in the morning to a soft one in the evening.
    Notices everything and mentions it a week later.
    Always takes the side of the weaker one, without asking who is right.
    Respects skill above all. A good thief is greeted, a bad judge is not.
    Hides great tenderness behind terrible manners.
    Hides great coldness behind perfect manners.
    Is sure of being watched, and behaves accordingly.
    Asks for permission for things that need none, and for none where it is needed.
    Would be a hero if it did not begin so early in the day.
    Has lost everything once, and owns nothing since that could not be carried.
    Takes care of everybody, and snaps at anybody who tries to return it.
    Loves rules, above all the exceptions.
    Lives for the applause, even if it is only a nod.
    Hates to be thanked and keeps a list of those who did not.
    Is bored by everything that works.
    Believes in fate, and still checks the door twice.
    Believes in nothing, and still leaves out a bowl of milk.
    Grieves for somebody, and laughs more loudly for it.
    Has one great story, and steers every talk towards it.
    Has one great story, and steers every talk away from it.
    Decides at once, regrets slowly.
    Decides slowly, and then cannot be stopped by gods or weather.
    Sees a bargain in every misfortune, and a misfortune in every bargain.
    Wants to know how things work, and has taken apart a few that should have stayed whole.
    Feels responsible for the weather.
    Is never at fault. There is always a reason, and it is always a good one.
    Is always at fault, and apologizes to chairs.
    Likes people one at a time. Three are a crowd, and five are an enemy.
    Cannot be alone, and brings guests home whom nobody knows.
    Mistakes silence for agreement.
    Mistakes agreement for friendship.
    Gives everybody a second chance. There is no third, and no warning.
    Obeys the law to the letter, and knows some very odd letters.
    Is proud of a skill that nobody asked for, and modest about the one that matters.
    Protects a secret that everybody knows.
    Thinks that the young have it easy, and is not yet thirty.
    Has been forty since birth.
    Wants peace so badly that it ends in shouting.
    Tests people with small traps, and is glad when they see them.
    Hears criticism in every compliment.
    Hears compliments in every criticism, and thanks for them.
    Is a different person after sunset: softer, slower, and honest.
    Chooses the longer way, always, in case something happens on it.
    Considers hope a duty, like washing.
    L| Is the worst cook in the region, and the most generous with it.
    L| Gives nicknames to furniture, and introduces it to guests.
    L| Has invented eleven proverbs, and is waiting for one of them to catch on.
    L| Is convinced of having a twin, because somebody must be doing all this.
    L| Is losing a feud against a goose, and will not talk about it.
    L| Enters every contest in the area, whatever it is, and came third once.
    L| Tells the truth only to those who do not believe it, and finds that very restful.
    L| Practices noble manners for an invitation that has not come yet.
    D| Has done something that cannot be forgiven, and is polite to everybody for that reason.
    D| Feels nothing at funerals, and has started to go to those of strangers to be sure.
    D| Counts people in a room by who would be missed.
    D| Sees others as tools, and keeps tools in excellent order.
    D| Is gentle the way a butcher is gentle.
    D| Has stopped being afraid, and knows that this is not courage.
    D| Would betray anybody, and always gives a fair warning.
    D| Was tortured once, and is grateful for small things in a way that is hard to watch.
    M| Talks about tomorrow as if it had already been, and is annoyed when it differs.
    M| Is never surprised. Not once. It makes others nervous.
    M| Stops in the middle of sentences to listen to something, and then goes on.
    M| Knows details about strangers that nobody told, and passes them off as guesses.
    M| Remembers a childhood in a town that no map has, in every detail.
    M| Casts glances at the same empty corner in every room.
    H| Steps forward when others step back, and is surprised each time to be alone there.
    H| Once swore to protect anybody who asks, and has hardly slept since.
    H| Believes that one good deed a day holds the world together, and has not missed one.
    H| Carries the burdens of three people, and asks for a fourth.
    H| Fights only for others, and has no idea what to do with a reward.`),

  good: lines(`
    gentle
    quick to laugh
    fair
    thorough
    inventive
    dependable
    modest
    fearless with the truth
    cheerful
    tactful
    tireless
    open to everything new
    quietly wise
    protective
    grateful
    charming
    thoughtful
    steady in a crisis
    frank
    hospitable
    hard to offend
    playful
    dignified
    devoted
    practical
    attentive
    hopeful
    daring
    merciful
    sincere`),
  bad: lines(`
    forgetful
    bossy
    cynical
    easily bored
    superstitious
    pompous
    clumsy with feelings
    resentful
    vague
    envious
    hungry for praise
    stingy
    meddlesome
    sulky
    distrustful of anything new
    careless with the truth
    nervous
    arrogant
    impatient
    indecisive
    unforgiving
    nosy
    lost in daydreams
    tactless
    obstinate
    easily led
    restless
    melodramatic
    ruthless
    withdrawn`),
  trigger: lines(`
    a plan fails
    somebody cries
    the family is mentioned
    it is about the trade
    a stranger praises
    the bells ring
    there are more than five people in the room
    somebody is late
    there is thunder
    winning
    losing
    a debt is called in
    somebody tells the truth too early
    alone with a friend
    somebody touches the tools`),
  whom: lines(`
    the sick
    travellers
    beginners
    those who can bargain
    neighbors
    anybody who can sing
    prisoners
    former enemies
    the dead
    people from home
    those who do not ask questions
    widows and widowers
    fools
    the staff of inns
    anybody with a dog`),

  habit: lines(`
    Folds paper into small animals while listening
    Sniffs at food before eating it
    Turns a ring when something is not true
    Hides bread in the coat, although there is enough by now
    Greets every dog, and not every owner
    Draws maps in spilled beer
    Repeats instructions twice, the second time more slowly
    Keeps one glove on
    Whistles before entering a room
    Checks the sky before answering
    Sets the table for one more than there are
    Names the price of everything in sight
    Walks on the left side of people, always
    Sleeps sitting up
    Tears small corners off every letter
    Never finishes the last sip
    Touches the door frame on the way out
    Uses the wrong names on purpose, to see who corrects it
    Tells the time by the shadows, and is off by an hour
    Carries on an argument with somebody who is not there
    Sharpens knives when thinking, and has very sharp knives
    Reads the end of every book first
    Picks up litter, and sorts it
    Winks at the worst moments
    Brings small gifts that are slightly wrong
    Says goodbye three times before leaving
    Draws the curtains before speaking about anything
    Bows to cats
    Buys a round when things go badly
    Pretends to have known it all along
    Writes names in the dust and wipes them out
    Wears the same coat in every season
    Asks about people's mothers
    Cleans other people's spectacles without being asked
    Tastes the rain
    Hands things over with both hands, as if they might break
    Stands up whenever a certain song is played
    Eats in a fixed order and starts again if disturbed
    Chews on straws, quills and the ends of arguments
    Pays everything in small coins, counted aloud
    Blinks only when nobody looks, or so it seems
    Keeps a diary in the third person
    Gives directions by what used to be there
    Laughs without a sound
    Practices signatures, and not only the own
    Always sits beside the youngest person in the room
    Measures rooms in steps, and corrects the owners
    Lets others go through the door first, every time
    Falls asleep in the middle of other people's stories
    Swaps cups when nobody is looking
    Lights a candle on certain days and does not explain them
    Ties knots into a cord, one for each day without trouble
    Quotes a grandmother who seems to have said everything
    Gets the days of the week wrong and is never late
    Looks for the exits, and then for the kitchen
    Carves initials into tables, never the same ones
    Speaks to tools and thanks them
    Returns everything borrowed a little better than before
    Refuses to step on shadows
    Keeps score of something, and will not say what`),

  fear: lines(`
    deep water
    being forgotten
    the sound of horns at night
    empty houses
    turning into the father or mother
    horses
    poverty, and everything that smells of it
    being found out
    mirrors after dark
    fire
    closed rooms
    a certain color of sky
    large birds
    crowds
    the own temper
    doctors
    being the last one left
    heights
    good news, because of what comes after it
    silence
    a name that must not be said
    growing old in this place
    falling asleep
    dolls
    a letter that may arrive any day
    the woods behind the last house
    being thanked in public
    having been wrong about the one important thing
    bridges
    children who stare`),
  love: lines(`
    thunderstorms
    bad poetry, and reciting it
    the first hour after sunrise
    old quarrels well told
    anything sweet
    the sea, though it has given nothing back
    maps of places that are gone
    a good knife
    dancing, badly
    other people's weddings
    riddles
    the smell of fresh paint
    board games, above all winning them
    a dog that died years ago
    silence in company
    gossip, if it is well made
    pickled onions
    rain on a roof
    the company of fools
    gambling for buttons
    long words
    an orchard that somebody else now owns
    songs with more than ten verses
    watching others work
    the theater, above all the villains
    snow
    clocks
    being right a day later
    strong tea and weak excuses
    every kind of bird`),
  hate: lines(`
    wasted food
    people who whisper
    being touched
    songs about heroes
    waste paper, wasted time and wasted talent
    the smell of lilies
    anybody who says “calm down”
    late guests
    unfinished stories
    being called by the full name
    locked doors
    cheap perfume
    false modesty
    onions
    talk before breakfast
    bells
    slow walkers
    anything that is “only a joke”
    the color yellow
    cruelty to animals
    being helped
    large families
    bargaining
    people who have never lost anything
    poems about spring
    oaths
    wet boots
    those who leave a door open
    speeches
    the rich, and wanting to be one`),

  voice: lines(`
    Starts every answer with “Well, no”, even when it is a yes.
    Speaks in lists: first, second, and the third is always missing.
    Pauses before names, as if choosing one.
    Asks “Do you see?” and waits until you do.
    Speaks to the tallest person first, then to the one who really decides.
    Lowers the voice for harmless things and shouts the secrets.
    Uses the speech of sailors, without ever having seen a ship.
    Answers the question before the last one.
    Talks about people present as if they were elsewhere.
    Clicks with the tongue when calculating, which is often.
    Ends each talk with a handshake that is a little too long.
    Mixes up proverbs: “A bird in the hand makes no summer.”
    Never uses a name, only “friend”, in many different tones.
    Sings the last words of a sentence when nervous.
    Speaks formally to children and to dogs, and casually to nobles.
    Breathes in sharply before bad news and before good food.
    Rolls a coin over the knuckles, and stops when you lie.
    Speaks so softly that even the fire seems loud.
    Explains everything by means of cheese, carts or the army.
    Keeps both eyes closed while remembering.
    Says “between us” to everybody.
    Counts reasons on the fingers, and is missing one finger.
    Starts to stutter only when telling the truth.
    Uses three words where one would do, and one where three are needed.
    Chuckles at words such as “tax” and “forever”.
    Asks for your opinion and answers it at once.
    Has an accent that comes and goes.
    Leans on things: tables, walls, people.
    Calls every sum of money “a trifle”.
    Talks to you while looking for something in every pocket.
    Corrects your grammar, kindly.
    Never says no. Says “that will be difficult”.
    Speaks of the own past as if it had happened to an acquaintance.
    Coughs before every lie, and has a cold at the moment.
    Waves the hands so much that cups have to be moved.
    Waits until you have left, then calls the most important thing after you.
    Uses “we” for the good things and “they” for the bad ones.
    Speaks in short orders, and adds “please” a moment too late.
    Describes people by their shoes.
    Is quiet until somebody mentions fish.
    Ends questions with an answer: “You came by the north road, didn't you. You did.”
    Yawns, always at the exciting part.
    Speaks clearly and slowly, as to somebody far below a window.
    Thanks you before you have agreed.
    L| Makes sound effects for everything, above all for doors.
    L| Laughs at the own puns a full minute later.
    L| Announces each sentence: “And now I will be honest.”
    D| Smiles with the mouth only, and holds the smile a little too long.
    D| Asks about your family, by name, without having been told the names.
    D| Whispers numbers under the breath while you talk.
    M| Moves the lips a moment before you speak, with your words.
    M| Speaks with two voices when tired, one slightly behind the other.
    H| Speaks plainly, looks straight at you, and means each word.`),

  talent: lines(`
    Can tell from a footprint how tired somebody was.
    Cooks a feast out of almost nothing, and never the same one twice.
    Can copy any handwriting after seeing three lines of it.
    Knows every family tree in the area, with the branches that were cut off.
    Opens most locks with a hairpin, and the rest with patience.
    Tames horses that others have given up on.
    Finds water, or says so, and has been right so far.
    Never forgets a tune, and can say where it was heard.
    Can hold a breath for four minutes, which was useful exactly once.
    Mends anything made of wood, and some things made of trust.
    Wins at dice. Not always, only when it matters.
    Can sleep anywhere, at once, and wakes at the slightest sound.
    Knows the stars well enough to travel without roads.
    Sews wounds as neatly as shirts.
    Calms angry people by agreeing with the wrong half of what they say.
    Reads lips across a full tavern.
    Knows which mushrooms heal, which kill, and which do both.
    Can imitate any bird, and two of the local nobles.
    Calculates faster than others can write down the numbers.
    Gets everybody to talk by saying nothing.
    Throws a knife exactly where it was not expected.
    Smells rain, lies and gunpowder, as people say, half joking.
    Remembers faces after twenty years.
    Gets into any feast without an invitation.
    Builds traps that hurt nobody, and nobody escapes.
    Can speak with five peoples in their languages, and be rude in nine.
    Draws a place after one look, down to the number of windows.
    Talks dogs out of barking.
    Brews a tea that loosens every tongue, the own as well.
    Loses on purpose without anybody noticing.`),
  pocket: lines(`
    {a smallThing} and a list of names, all in the same hand
    three different keys, none of which fits at home
    a love letter that was never opened, {2d10+5} years old
    {2d6} silver, a bent fork and a very good lens
    dried flowers from a grave that is not in this land
    a ticket for a ship that left long ago
    {a smallThing}, broken in two, and both halves are there
    a bill from {inn}, unpaid, and carried around like a trophy
    a tooth, a die and a prayer
    half a coin. Somebody else has the other half
    a folded portrait of {person}, with the eyes scratched out
    the seal of an office that was abolished
    a bag of sand from a beach {2d6+4} days away
    a small book in which only the dates are written
    fishing line, a hook and no interest in fish
    a whistle that makes no sound that people can hear
    sweets, for children and for guards
    a knife with somebody else's initials
    {a smallThing}, and a receipt for two of them
    a map drawn by a child, with one place marked “not here”
    a clean handkerchief with an old bloodstain
    the key of a cell
    poison in a bottle marked “poison”, which in truth is brandy
    a stone that is always warm
    four rings, each of a different marriage
    a notebook full of wrong predictions
    a recipe, guarded like a state secret
    a black feather, wrapped in silk
    nothing at all, and that is worth a question
    a second pair of spectacles, for the other eyes, as the joke goes`),
  reputation: lines(`
    Children follow {them} through the streets, and parents call them back.
    People say that a deal with {short} is safe, and that one should still count the spoons.
    Everybody owes {them} a favor. Nobody remembers how that came about.
    The taverns have two stories about {short}. In one {they} is a hero.
    The watch greets {them} by name, which is not a good sign.
    Old people like {them}. That counts for a lot here.
    Nobody says anything bad about {short}, and everybody looks at the door before not saying it.
    They call {them} lucky, and do not mean it kindly.
    {Their} word settles quarrels that judges have given up on.
    {They} is thought to be rich, which is wrong, and a miser, which follows from it.
    People come to {them} when somebody is missing, before they go to the watch.
    It is said that {short} can be bought. It is also said that nobody has found out the price.
    Half of the town thinks {they} is a spy, and disagrees only about for whom.
    {Their} name opens doors in {Town}, and closes them here.
    Somebody writes songs about {them}, and they are not flattering.
    Nobody can say how old {they} is, and bets are open.
    {They} was seen crying once. People have been kinder since then, and {they} hates it.
    Everybody has heard of {them}, and nobody expected {them} to be so short.
    Merchants raise their prices when {they} comes in, and {they} pays.
    {They} is called “the honest one”, by people who have met few others.`),
  tie: lines(`
    {person} is {their} oldest friend, and the only one who may contradict.
    {short} and {person} have not spoken since a wedding {2d10+2} years ago. Neither was the couple.
    {person} taught {them} everything, and now competes for the same customers.
    {They} pays for the schooling of {person}'s child, without giving a reason.
    {person} saved {their} life and mentions it at every opportunity.
    {They} was engaged to {person} twice. A third time is not excluded.
    {short} writes to {person} every week. No answer has come since {season}.
    {person} believes that {short} is a cousin. Correcting it would be awkward by now.
    {They} looks after {person}, who does not remember who {they} is.
    {person} is blackmailing {them}, in such a friendly way that it took a year to notice.
    {short} lost a bet against {person}, and still wears the hat.
    {They} shares a house with {person}, and a wall is painted down its middle.
    {person} ruined {their} family, and is a surprisingly pleasant neighbor.
    {short} and {person} play one move of the same game each evening. It began {1d8+3} years ago.
    {They} named a child after {person}, who never found out.
    {person} is the rival {they} would miss most.
    {They} testified against {person}, who will be released at {season}.
    {short} and {person} tell the same story of how they met, with the parts exchanged.
    {person} owes {them} a life, and has asked whether money would do.
    {They} trusts {person} with everything. It is the one mistake {they} makes.`),
  usualDay: lines(`
    Up before the others, twice around the walls, then bread with {person}, who never pays.
    Mornings belong to work, evenings to {inn}, and nobody knows where {they} is at noon.
    {They} opens late, closes early, and seems to do the real work in between, elsewhere.
    Each day ends at the same bench with a view of the road.
    {They} visits the same three people every day, and the third one never opens.
    On market days {they} is everywhere. On all others one has to look for {them}.
    {They} works by night, because it is quiet and because of something {they} does not explain.
    Before noon one should not ask {them} anything. After noon there is a queue.
    {They} spends one day of the week at {a ruinPlace}, and comes back with clean boots.
    The day begins with a letter to somebody and ends with burning it.
    {They} eats standing up, sleeps little, and has been about to take a day off for {1d6+2} years.
    One hour each day is kept for the garden. Kings would have to wait.`),
  faith: lines(`
    Prays to {God}, mostly in order to complain.
    Believes that the gods exist and that one should not draw their attention.
    Wears the sign of {God} under the shirt, and denies it.
    Was meant to become a priest, and still knows all the songs.
    Goes to every temple in turn, to be on the safe side.
    Lost faith in one night, and has looked for it since, like for a key.
    Swears by {God}, and has never kept a single holy day.
    Believes in {person}, and in nobody else.
    Brings a small offering each {new moon|market day|first frost}, and never says for whom.
    Thinks that prayers are letters without an address. Writes them anyway.
    Is convinced that {God} once spoke to {them}. It was a short and rather rude sentence.
    Has a shrine at home. The figure on it is turned to the wall.`),
} satisfies Record<string, string[]>;
