// More for those who chose a tone. What stands here comes without one as well.
import { lines } from "./write";

export const TONES_MORE = {
  mind: lines(`
    L| Is an expert for everything that happened elsewhere, a long time ago, to somebody else.
    L| Dresses for adventure every morning, and is home by four.
    L| Has strong opinions about soup, and friends who avoid the topic.
    L| Is honest to people and cheats only at cards, where everybody expects it.
    L| Overestimates every danger and every pumpkin.
    D| Smiles at those who will soon be gone, and is never wrong.
    D| Keeps pain in perfect order, like a collection.
    D| Has forgiven nobody, and has all the time in the world.
    D| Would do anything to sleep through one night, and has done most of it.
    D| Speaks of people in the past tense a little too early.
    M| Seems to wait for a sign, and gets up and leaves when a certain word is said.
    M| Never speaks of the years before the journey, and the dates do not add up.
    M| Is remembered by everybody, and each time as somebody of another age.
    M| Asks strangers whether they have met before, and is relieved by a no.
    M| Writes down every conversation, before it has taken place.
    H| Cannot pass by. That is the whole story of this life.
    H| Was given up by everybody, and never learned how to do that to others.
    H| Keeps a promise to somebody dead, each day, without a witness.
    H| Is afraid of everything, and goes first all the same.
    H| Believes that nobody is lost, and has the scars to show for it.
    H| Gives away the better half without mentioning that there was one.`),
  secret: lines(`
    L| {They} has been pretending to be deaf for {1d6+1} years, to avoid one single neighbor.
    L| {They} did not slay the beast. It choked on {their} hat.
    L| {They} is allergic to the thing {they} sells.
    L| {Their} noble accent comes from a book, and the book was a comedy.
    D| {They} digs at night, and not because something is buried there. Something is to be.
    D| {They} has made a list, and has already begun with it.
    D| {They} was the executioner in {Town}, and some of those heads still speak.
    D| {They} sells sleeping drops to the orphanage, and knows what they are for.
    M| {They} has a key that gets warmer the nearer {they} comes to {a ruinPlace}.
    M| {They} remembers the party, from a life in which it ended badly.
    M| {They} has received a letter every year, always the same one, in which one word changes.
    M| {They} knows a door that leads to last Thursday.
    H| {They} is dying, and has told nobody, so that nobody turns back for {their} sake.
    H| {They} is the heir, and has renounced it to prevent a war.
    H| {They} buys slaves free, one every year, with everything {they} has.
    H| {They} was the soldier who refused to shoot. People still look for that soldier.`),
  hook: lines(`
    L| {short} has sold the same horse to the party and to {Known}.
    L| {short} is stuck in a window, and would rather not say whose.
    L| {short} needs a dragon for the village play, and it should look convincing.
    L| {short} has promised {person} a serenade, and cannot sing.
    D| {short} recognizes the blood on their boots.
    D| {short} begs them not to go to sleep in this house. {They} is its owner.
    D| {short} offers a great deal for one of their names. Only the name.
    D| {short} has found out who will be taken next, and it is the child at the next table.
    M| {short} hands them a drawing of this very moment, yellowed with age.
    M| {short} is the only other person who remembers yesterday.
    M| {short} has been waiting under this tree, as arranged. They know nothing of it.
    M| {short} asks them to knock three times at a wall, and to run if somebody answers.
    H| {short} has nobody left to send, and is setting out alone.
    H| {short} holds up a broken banner, and asks who will carry it with {them}.
    H| {short} offers {their} own freedom for that of a stranger, and needs witnesses.
    H| {short} knows the way through the fire, and can only show it once.`),
  trouble: lines(`
    L| The town crier has lost his voice, and his replacement makes up better news.
    L| Somebody has put up signs, and now nobody finds the way home.
    L| The statue of the founder has been wearing another hat every morning, and the council has met about it {1d6+4} times.
    L| A love potion was poured into the well. So far three marriages, two duels and one very happy donkey.
    D| The gallows are used at night, and nobody has been sentenced.
    D| People who complain about the new lord stop complaining. They stop everything.
    D| The children play a new game called “burying”, and they are good at it.
    D| Milk, mirrors and mothers have turned bad since the coffin was brought through the gate.
    M| A second town can be seen in the river, upside down, and its bells ring earlier.
    M| The names on the war memorial change. This morning one of them was still alive.
    M| A stranger pays for everything with coins that will be minted next year.
    M| A staircase has appeared in the field. People who go up it come back quiet.
    H| Fire has cut off the lower town, and a chain of buckets is {2d6+5} people too short.
    H| The last free judge has been arrested, and tomorrow everybody must say on which side they stand.
    H| An old knight keeps the peace here alone, and the robbers have begun to count the knight's years.
    H| {2d6+10} refugees sit before the gate, the lord forbids letting them in, and the gatekeeper has thrown away the key. Open.`),
  rumor: lines(`
    L| {Known} lost a duel to a turnip. I was there. I was the second of the turnip.
    L| They have crowned the wrong twin again.
    L| The dragon is a vegetarian. It eats the farmers only when it is insulted.
    D| If you wake up and your door is open, do not go and close it.
    D| They count the prisoners each evening. It is always right. But it is not always the same faces.
    D| The midwife has stopped smiling at the babies.
    M| I once met a man who remembered this war. The one that begins next year.
    M| There is a house here with a light in it. You can walk towards it all night.
    M| The cartographer leaves one place blank on all maps, and weeps when asked.
    H| A girl carried the bell rope up the burning tower. That is why you are alive, and I as well.
    H| They offered {person} the crown, and {person} asked for bread for the town instead.
    H| One ship turned back for the others. Just one. Drink to her.`),
  twist: lines(`
    L| The dangerous prisoner is the cook's mother-in-law, and she wants to stay.
    L| The ransom has been paid {1d4+1} times, because nobody wanted to tell the others.
    L| It is a surprise party that has got badly out of hand.
    D| Saving one means losing the other, and {giver} has known it from the start.
    D| The one they are to bring back has begun to like it there, and to recruit.
    D| {giver} sends people so that it is not hungry when it comes for the town.
    M| They have done this before. There are their own marks on the wall.
    M| The place will not exist until somebody has gone looking for it.
    M| Every trace leads to one of the party, in a few years' time.
    H| The enemy's captain would change sides, if anybody trusted him once.
    H| Somebody has to hold the door, and {giver} came along for that reason only.
    H| The true hero is the servant who has kept everything going, and has asked for nothing.`),
  obstacle: lines(`
    L| The only witness is a parrot, and it is not on their side.
    L| There is a form for it. There is a queue for the form.
    L| {person} wants to help, and is the worst thing that could happen.
    D| Each step in there costs a memory, and the good ones go first.
    D| The guards are fed once a week, and today is the day before.
    D| The way is marked with what is left of those who went before.
    M| The place is different for each of them, and they have to agree on a door.
    M| A day in there is a month out here, or the other way around.
    M| The same woman stands at every corner, and asks each time a little more urgently.
    H| {1d6+3} villagers insist on coming along, and they cannot fight.
    H| The enemy offers them safe conduct, if they leave the wounded behind.
    H| It can only be reached by somebody who leaves the weapon at the gate.`),
} satisfies Record<string, string[]>;
