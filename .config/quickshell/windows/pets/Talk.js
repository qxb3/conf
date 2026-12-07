.pragma library

// Conversation scripts. Each is a list of [speaker, text]; speaker 0, 1, 2 maps to the talking pets in order.
// `end` is what the pets do afterwards. A script with `req` only comes up after the script with that id was played to
// the end in the same workspace, and it plays once, so conversations build on each other.

var AGAIN = ["oh, it's you again", "hey, you!", "back for more?"]
var AGAIN_REPLY = ["always", "couldn't stay away", "miss me?"]
var REACT = ["ooh", "haha", "wait what", "no way", "true", "same", "hm", "!"]

var PAIR = [
  {
    id: "crumb",
    end: "race",
    lines: [
      [0, "psst. i found something"],
      [1, "what is it?"],
      [0, "a crumb. a whole one"],
      [1, "no way. is it big?"],
      [0, "bigger than my head"],
      [1, "we should split it"],
      [0, "deal. race you there?"],
      [1, "you're on!"]
    ]
  },
  {
    id: "crumbgone",
    req: "crumb",
    end: "part",
    lines: [
      [0, "so about that crumb"],
      [1, "did you eat it?"],
      [0, "...a little"],
      [1, "how little?"],
      [0, "all of it"],
      [1, "i trusted you"],
      [0, "i'm sorry. i'll find another"],
      [1, "find two"]
    ]
  },
  {
    id: "window",
    end: "sit",
    lines: [
      [0, "have you seen the big window?"],
      [1, "the one that keeps moving?"],
      [0, "it threw me yesterday"],
      [1, "it threw me too. rude"],
      [0, "i think it's alive"],
      [1, "or someone is dragging it"],
      [0, "a giant hand?"],
      [1, "now i'm scared"],
      [0, "let's sit somewhere safe"]
    ]
  },
  {
    id: "hand",
    req: "window",
    end: "sit",
    lines: [
      [0, "i figured out the windows"],
      [1, "are they alive?"],
      [0, "no. a giant hand moves them"],
      [1, "so i was right"],
      [0, "you said it first. fine"],
      [1, "we were both right"],
      [0, "i hate that"]
    ]
  },
  {
    id: "tired",
    end: "nap",
    lines: [
      [0, "i'm so tired"],
      [1, "you slept an hour ago"],
      [0, "that was a nap. different"],
      [1, "fair"],
      [0, "wanna nap together?"],
      [1, "ok. wake me for snacks"]
    ]
  },
  {
    id: "dare",
    end: "dare",
    lines: [
      [0, "bet you can't climb a window"],
      [1, "bet i can"],
      [0, "bet you fall"],
      [1, "bet i don't"],
      [0, "ok go"],
      [1, "watch this"]
    ]
  },
  {
    id: "dareafter",
    req: "dare",
    end: "part",
    lines: [
      [0, "did you make it up the window?"],
      [1, "no. i hung there like a sock"],
      [0, "classic"],
      [1, "you try then"],
      [0, "no thanks"],
      [1, "coward"],
      [0, "sensible"]
    ]
  },
  {
    id: "bored",
    end: "tag",
    lines: [
      [0, "i'm bored"],
      [1, "same"],
      [0, "wanna play tag?"],
      [1, "only if i'm not it"],
      [0, "too late. you're it!"],
      [1, "hey! no fair"]
    ]
  },
  {
    id: "gossip",
    end: "part",
    lines: [
      [0, "did you hear about the tall one?"],
      [1, "the curious one?"],
      [0, "climbed a window all the way up"],
      [1, "on purpose?"],
      [0, "i think so"],
      [1, "showoff"],
      [0, "i'm jealous"],
      [1, "me too. let's make them teach us"]
    ]
  },
  {
    id: "bonk",
    end: "spin",
    lines: [
      [0, "remember when we bonked?"],
      [1, "my head still spins"],
      [0, "you walked backwards for ages"],
      [1, "i was being graceful"],
      [0, "you fell over"],
      [1, "gracefully. watch, i'll show you"]
    ]
  },
  {
    id: "snack",
    end: "sit",
    lines: [
      [0, "what's your favorite snack?"],
      [1, "crumbs"],
      [0, "what kind?"],
      [1, "any kind"],
      [0, "deep"],
      [1, "what about you?"],
      [0, "also crumbs"],
      [1, "we're so alike"]
    ]
  },
  {
    id: "planafter",
    req: "plan",
    end: "sit",
    lines: [
      [0, "did the heist work?"],
      [1, "we picked up a crumb"],
      [0, "that is the heist"],
      [1, "it was a good heist"],
      [0, "best one yet"]
    ]
  }
]

var GROUP = [
  {
    id: "plan",
    end: "scatter",
    lines: [
      [0, "meeting! i have a plan"],
      [1, "is it a good plan?"],
      [2, "it's never a good plan"],
      [0, "we steal the crumb"],
      [1, "from who?"],
      [0, "from the floor"],
      [2, "that's just picking it up"],
      [0, "a bold heist"],
      [1, "i'm in"],
      [2, "fine. me too"],
      [0, "go go go"]
    ]
  },
  {
    id: "vote",
    end: "tag",
    lines: [
      [0, "vote time. tag or hide and seek?"],
      [1, "tag"],
      [2, "tag"],
      [0, "hide and seek"],
      [1, "you can't vote twice"],
      [0, "i'm the caller"],
      [2, "tag wins"],
      [0, "fine. tag. i'm not it"],
      [1, "you're it!"]
    ]
  },
  {
    id: "story",
    end: "sit",
    lines: [
      [0, "once upon a time"],
      [1, "there was a crumb"],
      [2, "a very brave crumb"],
      [0, "who wanted to see the world"],
      [1, "so it rolled off a window"],
      [2, "and got eaten"],
      [0, "the end"],
      [1, "that was awful"],
      [2, "i loved it"]
    ]
  },
  {
    id: "spin",
    end: "spin",
    lines: [
      [0, "who wants to spin?"],
      [1, "i'll spin"],
      [2, "i'll watch"],
      [1, "wheee"],
      [0, "keep going!"],
      [1, "whoa. whoa. whoa"],
      [2, "he's wobbling"]
    ]
  },
  {
    id: "thanks",
    req: "hand",
    end: "sit",
    lines: [
      [0, "we should thank the giant hand"],
      [1, "for what?"],
      [2, "for the windows"],
      [0, "and the free flights"],
      [1, "it throws us. that's rude"],
      [2, "it's also fun"],
      [0, "thank you, giant hand"],
      [1, "thank you, giant hand"],
      [2, "thank you, giant hand"]
    ]
  }
]

// ---- Scripts tied to newer systems ----
// {a}, {b}, {c} become the names of the first, second and third talker. Extra keys on a script:
//   need: "bonk" | "built" | "climbed"  only plays after that really happened in this workspace, then the event is spent
//   temper: "introvert" | "extrovert"   at least one talker has that temper
//   friends: true                        every talker is in the same friend group

var HAPPENED = {
  bonk: ["{a}: my head still hurts"],
  built: [],
  climbed: []
}

PAIR.push(
  {
    id: "bonkreal",
    need: "bonk",
    end: "sit",
    lines: [
      [0, "{b}, we just bonked"],
      [1, "i saw stars. three of them"],
      [0, "you were running straight at me"],
      [1, "so were you"],
      [0, "neither of us turned"],
      [1, "next time one of us turns"],
      [0, "deal. you turn"],
      [1, "no, you"]
    ]
  },
  {
    id: "builtreal",
    need: "built",
    end: "sit",
    lines: [
      [0, "{b}, did you see what i built?"],
      [1, "the blocks? yes"],
      [0, "what do you think?"],
      [1, "the walls are a bit crooked"],
      [0, "it's called style"],
      [1, "it's still nice"],
      [0, "thanks. it took ages"]
    ]
  },
  {
    id: "climbreal",
    need: "climbed",
    end: "part",
    lines: [
      [0, "{b}, i got up the big window"],
      [1, "how?"],
      [0, "i stacked blocks and hopped"],
      [1, "that's cheating"],
      [0, "it's engineering"],
      [1, "can you build me a ladder?"],
      [0, "build your own"]
    ]
  },
  {
    id: "quietfriends",
    friends: true,
    temper: "introvert",
    end: "sit",
    lines: [
      [0, "..."],
      [1, "..."],
      [0, "nice day"],
      [1, "yeah"],
      [0, "i like sitting with you, {b}"],
      [1, "me too. no need to talk"],
      [0, "good"]
    ]
  },
  {
    id: "loudfriends",
    friends: true,
    temper: "extrovert",
    end: "race",
    lines: [
      [0, "{b}!! best friend!!"],
      [1, "{a}!! i was just thinking of you"],
      [0, "i have ten ideas"],
      [1, "only ten?"],
      [0, "number one: race"],
      [1, "i'm in. numbers two to ten later"]
    ]
  },
  {
    id: "shyloud",
    temper: "introvert",
    end: "part",
    lines: [
      [0, "oh. hi"],
      [1, "HI! i'm {b}! who are you?"],
      [0, "{a}"],
      [1, "great name! come play!"],
      [0, "maybe later"],
      [1, "i'll ask again!"],
      [0, "i know"]
    ]
  }
);

GROUP.push(
  {
    id: "circle",
    friends: true,
    end: "sit",
    lines: [
      [0, "it's just us, {b} and {c}"],
      [1, "the best group"],
      [2, "the only group"],
      [0, "we should have a name"],
      [1, "the crumb crew"],
      [2, "yes. crumb crew"],
      [0, "it's official"]
    ]
  },
  {
    id: "newcomer",
    temper: "introvert",
    end: "scatter",
    lines: [
      [0, "{b} and {c}, you're being loud"],
      [1, "we're being friendly!"],
      [2, "{a}, join in!"],
      [0, "i'm good over here"],
      [1, "we'll save you a spot"],
      [2, "always"]
    ]
  }
);

// ---- Relationship scripts ----
// Extra keys: shared: "bonks" | "plays" | "chats"  only for a pair that really did that together before
//             mood: "cold" | "close"                  only for a pair whose relationship score is low / high
// The openers below replace "oh, it's you again" when the pair is cold or close.

var COLD = ["oh. you.", "...hi", "{b}."];
var COLD_REPLY = ["yeah. hi", "what do you want", "don't start"];
var CLOSE = ["{b}!! there you are", "i was looking for you", "my favorite pet!"];
var CLOSE_REPLY = ["{a}!! finally", "i missed you too", "you always know"];

PAIR.push(
  {
    id: "bonkmemory",
    shared: "bonks",
    end: "part",
    lines: [
      [0, "{b}, do you still remember the bonk?"],
      [1, "my head remembers"],
      [0, "i said sorry"],
      [1, "you said whoa"],
      [0, "that was the sorry"],
      [1, "keep your distance when you run"],
      [0, "fine. two whole steps"]
    ]
  },
  {
    id: "playmemory",
    shared: "plays",
    end: "tag",
    lines: [
      [0, "{b}, you owe me a rematch"],
      [1, "for tag? you cheated"],
      [0, "i was faster"],
      [1, "you took a shortcut"],
      [0, "then catch me this time"],
      [1, "you're on"]
    ]
  },
  {
    id: "chatmemory",
    shared: "chats",
    end: "sit",
    lines: [
      [0, "we talk a lot, {b}"],
      [1, "is that bad?"],
      [0, "no. i was counting"],
      [1, "and?"],
      [0, "i lost count"],
      [1, "that means it's a lot"]
    ]
  },
  {
    id: "makeup",
    mood: "cold",
    end: "sit",
    lines: [
      [0, "{b}, can we stop being weird?"],
      [1, "i wasn't being weird"],
      [0, "you glared at me yesterday"],
      [1, "fine. i glared"],
      [0, "i'm sorry about the bonk"],
      [1, "me too. sit with me"]
    ]
  },
  {
    id: "bestie",
    mood: "close",
    end: "race",
    lines: [
      [0, "{b}, you're my best friend"],
      [1, "obviously"],
      [0, "you could say it back"],
      [1, "you're my best friend, {a}"],
      [0, "now we have to race"],
      [1, "that doesn't follow"],
      [0, "3, 2, 1"]
    ]
  }
);
