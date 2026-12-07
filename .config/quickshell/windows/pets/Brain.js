.pragma library
.import "Physics.js" as Physics
.import "Talk.js" as Talk

// Pet behaviour. It only sets intent (velocity, mode); the physics world does the moving and colliding.
// Pets also talk (scripts in Talk.js), gather, play tag, charge each other and get dizzy. Pets never collide in the
// physics world, so a "bump" is detected here from their positions.

var CALL = ["over here!", "huddle!", "gossip time", "come come"]
var MUTTER = ["hm", "...", "snack?", "la la", "weeee", "what", "hehe"]
var OOPS = ["ow", "whoa", "my head", "*dizzy*", "oof"]

var MOVING = { walk: true, run: true, go: true, charge: true, chase: true, flee: true }
// Modes a pet can be pulled out of to join a conversation.
var TALKABLE = { idle: true, sit: true, walk: true, run: true, go: true, chat: true }

function rnd(a, b) {
  return a + Math.random() * (b - a)
}

function line(list) {
  return list[Math.floor(Math.random() * list.length)]
}

function say(p, text, t) {
  p.say = text
  p.sayT = t
}

function setMode(p, m, t) {
  p.mode = m
  p.t = t
  p.mt = 0
}

// Leaves whatever the pet is standing or hanging on, keeping a share of that window's velocity.
function launch(p, vx, vy) {
  const a = p.anchor
  p.kick = { vx: vx + (a ? a.vx : 0), vy: vy + (a ? a.vy * 0.5 : 0) }
  p.anchor = null
  p.floating = false
  p.onGround = false
  p.vaultDir = 0
  setMode(p, "air", 0)
}

function release(p) {
  p.floating = false
  p.anchor = null
  p.kick = { vx: -p.dir * 40, vy: 0 }
  setMode(p, "air", 0)
}

// Other pets standing on something within [minDx, maxDx] pixels sideways and about the same height.
function others(w, p, maxDx, minDx) {
  const out = []
  for (let i = 0; i < w.pets.length; i++) {
    const o = w.pets[i]
    if (o === p || o.held || !o.onGround) continue
    if (Math.abs(o.y - p.y) > 60) continue
    const dx = Math.abs(o.x - p.x)
    if (dx > maxDx || dx < minDx) continue
    out.push(o)
  }
  return out
}

// Knocked silly: hops back, stumbles backwards for a while, then staggers forward.
function stumble(p, back) {
  p.back = back
  p.buddy = null
  p.walk = 0
  p.kick = { vx: back * 170, vy: -230 }
  setMode(p, "dizzy", 2.4)
}

function dizzy(p) {
  if (p.t <= 0) {
    p.walk = 0
    setMode(p, p.onGround ? "idle" : "air", 0.4)
    return
  }
  if (!p.onGround) return
  p.anchor = p.groundBody
  const wobble = Math.sin(p.phase * 9)
  p.walk = p.mt < 1.2 ? p.back * (38 + 20 * wobble) : -p.back * (28 + 14 * wobble)
}

// Two runners heading at each other collide.
function bump(w, p) {
  if (p.bumpCool > 0 || (p.mode !== "run" && p.mode !== "charge")) return false
  for (let i = 0; i < w.pets.length; i++) {
    const o = w.pets[i]
    if (o === p || o.held || o.bumpCool > 0 || (o.mode !== "run" && o.mode !== "charge")) continue
    if (Math.abs(o.x - p.x) > 17 || Math.abs(o.y - p.y) > 14) continue
    if (p.dir * (o.x - p.x) <= 0 || o.dir * (p.x - o.x) <= 0) continue
    p.bumpCool = 3
    o.bumpCool = 3
    ensure(w)
    if (!w.ev) w.ev = {}
    w.ev.bonk = true
    feel(w, p, o, -8, "bonks")
    remember(w, p, "bonk", o)
    remember(w, o, "bonk", p)
    say(p, "bonk!", 1.3)
    say(o, line(OOPS), 1.6)
    stumble(p, -p.dir)
    stumble(o, -o.dir)
    return true
  }
  return false
}

function approach(p, o, gap) {
  p.buddy = o
  p.gap = gap
  p.dir = o.x > p.x ? 1 : -1
  setMode(p, "go", 8)
}

// ---- Relationships and memory ----
// w.rels is shared by every world (it is PetsState.rels): one record per pair of pets, keyed by their saved keys,
// { score -100..100, chats, plays, bonks, last }. w.mem is shared the same way: per pet key, its last few events
// [{ type, who, t }]. Both change in place, and w.rver tells Pets.qml to save them.

function petKey(w, p) {
  return p.traits.key || String(w.pets.indexOf(p))
}

// Looking a pair up does not create a record; only feel() (a real interaction) passes create.
function relOf(w, a, b, create) {
  if (!w.rels) w.rels = {}
  const ka = petKey(w, a)
  const kb = petKey(w, b)
  const k = ka < kb ? ka + "|" + kb : kb + "|" + ka
  let r = w.rels[k]
  if (!r) {
    r = { score: isFriend(a, b) ? 20 : 0, chats: 0, plays: 0, bonks: 0, last: 0 }
    if (create) w.rels[k] = r
  }
  return r
}

function feel(w, a, b, delta, stat) {
  const r = relOf(w, a, b, true)
  r.score = Math.max(-100, Math.min(100, r.score + delta))
  if (stat) r[stat] = (r[stat] || 0) + 1
  r.last = Date.now()
  w.rver = (w.rver || 0) + 1
}

function status(score) {
  if (score >= 60) return "best friend"
  if (score >= 30) return "friend"
  if (score <= -40) return "rival"
  if (score <= -15) return "cold"
  return "acquaintance"
}

function remember(w, p, type, o) {
  if (!w.mem) w.mem = {}
  const k = petKey(w, p)
  const l = w.mem[k] || (w.mem[k] = [])
  l.push({ type: type, who: o ? (o.traits.name || petKey(w, o)) : "", t: Date.now() })
  if (l.length > 12) l.shift()
  w.rver = (w.rver || 0) + 1
}

// A line about the pet's most recent memory, or "" when it has none.
function recall(w, p) {
  const l = w.mem && w.mem[petKey(w, p)]
  if (!l || l.length === 0) return ""
  const m = l[l.length - 1]
  if (m.type === "bonk") return "still dizzy from " + m.who
  if (m.type === "chat") return "i like talking to " + m.who
  if (m.type === "tag") return "tag with " + m.who + " was fun"
  return ""
}

// ---- Conversations ----
// A talk is { lead, members, state: gather | talk | over, script, lines, i, wait, expect, roles }. members[0] is the
// lead and runs it from its own think(). In "gather" the lead has called pets over and waits for them; in "talk" the
// script plays line by line. Pets beyond the script's roles are the chorus and only react.

function ensure(w) {
  if (!w.lore) {
    w.lore = {}
    w.used = {}
    w.met = {}
  }
}

function pairKey(w, a, b) {
  const i = w.pets.indexOf(a)
  const j = w.pets.indexOf(b)
  return Math.min(i, j) + "-" + Math.max(i, j)
}

// Picks a script for n talkers. Follow-ups whose parent was played and that have not played yet are favoured; every
// other script plays at most twice before the pool resets.
function choose(w, n, members) {
  const pool = n >= 3 ? Talk.GROUP : Talk.PAIR
  const ms = members || []
  const list = []
  for (let round = 0; round < 2 && list.length === 0; round++) {
    if (round === 1) w.used = {}
    pool.forEach(s => {
      if (s.req && !w.lore[s.req]) return
      if (s.req && w.lore[s.id]) return
      if (s.need && !(w.ev && w.ev[s.need])) return
      if (s.shared && !(ms.length === 2 && relOf(w, ms[0], ms[1])[s.shared] > 0)) return
      if (s.mood === "cold" && !(ms.length === 2 && relOf(w, ms[0], ms[1]).score <= -15)) return
      if (s.mood === "close" && !(ms.length === 2 && relOf(w, ms[0], ms[1]).score >= 40)) return
      if (s.temper && !ms.some(m => m.traits.temper === s.temper)) return
      if (s.friends && !ms.every(m => ms.every(o => o === m || isFriend(m, o)))) return
      if (!s.req && (w.used[s.id] || 0) >= 2) return
      const weight = s.req || s.need ? 4 : (s.friends || s.temper ? 2 : 1)
      for (let k = 0; k < weight; k++) list.push(s)
    })
  }
  return list.length ? list[Math.floor(Math.random() * list.length)] : null
}

function openTalk(w, host, expect) {
  ensure(w)
  const t = { lead: host, members: [host], state: "gather", script: null, lines: [], i: 0, wait: 7, expect: expect, roles: 2 }
  host.talk = t
  host.buddy = null
  host.walk = 0
  setMode(host, "chat", 99)
  return t
}

function joinTalk(w, t, p) {
  if (t.members.indexOf(p) >= 0) return
  t.members.push(p)
  p.talk = t
  p.buddy = t.lead
  p.walk = 0
  p.dir = t.lead.x > p.x ? 1 : -1
  setMode(p, "chat", 99)
  if (t.state === "gather") {
    t.lead.dir = p.x > t.lead.x ? 1 : -1
    if (t.members.length >= t.expect) beginTalk(w, t)
  } else {
    say(p, line(Talk.REACT), 1.2)
  }
}

function beginTalk(w, t) {
  const n = t.members.length
  const s = n >= 2 ? choose(w, n, t.members) : null
  if (!s) {
    endTalk(w, t)
    return
  }
  t.script = s
  t.roles = n >= 3 ? 3 : 2
  w.used[s.id] = (w.used[s.id] || 0) + 1
  t.lines = s.lines
  if (n === 2) {
    const rl = relOf(w, t.members[0], t.members[1])
    if (rl.score <= -15) t.lines = [[0, line(Talk.COLD)], [1, line(Talk.COLD_REPLY)]].concat(s.lines)
    else if (rl.score >= 40) t.lines = [[0, line(Talk.CLOSE)], [1, line(Talk.CLOSE_REPLY)]].concat(s.lines)
    else if (w.met[pairKey(w, t.members[0], t.members[1])]) t.lines = [[0, line(Talk.AGAIN)], [1, line(Talk.AGAIN_REPLY)]].concat(s.lines)
  }
  t.state = "talk"
  t.wait = 0.3
}

function endTalk(w, t) {
  const ms = t.members
  const done = t.state === "talk" && t.script && t.i >= t.lines.length
  ms.forEach(m => {
    m.talk = null
    m.buddy = null
    setMode(m, "idle", 0.3)
  })
  t.state = "over"
  if (!done) return
  w.lore[t.script.id] = true
  if (t.script.need && w.ev) w.ev[t.script.need] = false
  w.lver = (w.lver || 0) + 1
  if (ms.length === 2) {
    const k = pairKey(w, ms[0], ms[1])
    w.met[k] = (w.met[k] || 0) + 1
  }
  for (let i = 0; i < ms.length; i++) {
    for (let j = i + 1; j < ms.length; j++) feel(w, ms[i], ms[j], ms.length === 2 ? 6 : 3, "chats")
    remember(w, ms[i], "chat", ms[(i + 1) % ms.length])
  }
  after(w, ms, t.script.end)
}

// What the pets do once a conversation is over.
function after(w, ms, act) {
  const a = ms[0]
  const b = ms[1]
  if (act === "tag") {
    a.buddy = b
    b.buddy = a
    a.playN = 0
    b.playN = 0
    setMode(a, "flee", 7)
    setMode(b, "chase", 7)
  } else if (act === "race") {
    const d = Math.random() < 0.5 ? -1 : 1
    ms.forEach(m => {
      m.dir = d
      setMode(m, "run", 3)
    })
  } else if (act === "sit") {
    ms.forEach(m => setMode(m, "sit", rnd(3, 6)))
  } else if (act === "nap") {
    ms.forEach(m => setMode(m, "sleep", rnd(5, 9)))
  } else if (act === "part") {
    ms.forEach((m, i) => {
      m.dir = i % 2 ? 1 : -1
      setMode(m, "walk", rnd(2, 4))
    })
  } else if (act === "dare") {
    if (!seek(w, b)) setMode(b, "walk", 3)
  } else if (act === "scatter") {
    ms.forEach(m => {
      m.dir = Math.random() < 0.5 ? -1 : 1
      setMode(m, "run", 3)
    })
  } else if (act === "spin") {
    say(b, "wheee", 1.2)
    stumble(b, -b.dir)
  }
}

function lostTalker(m) {
  return m.held || m.mode !== "chat" || !m.onGround
}

function talkStep(w, t, dt) {
  if (t.state === "over") return
  const gone = t.members.filter(lostTalker)
  if (gone.length > 0) {
    gone.forEach(m => {
      m.talk = null
      m.buddy = null
    })
    t.members = t.members.filter(m => !lostTalker(m))
    if (t.members.length === 0) {
      t.state = "over"
      return
    }
    t.lead = t.members[0]
    if (t.members.length < 2) {
      endTalk(w, t)
      return
    }
  }

  if (t.state === "gather") {
    t.wait -= dt
    if (t.members.length >= t.expect || t.wait <= 0) beginTalk(w, t)
    return
  }

  t.wait -= dt
  if (t.wait > 0) return
  if (t.i >= t.lines.length) {
    endTalk(w, t)
    return
  }
  const ln = t.lines[t.i]
  t.i += 1
  const idx = ln[0] % Math.min(t.roles, t.members.length)
  const sp = t.members[idx]
  const nm = i => (t.members[i] && t.members[i].traits.name) || "you"
  const text = ln[1].replace(/\{a\}/g, nm(0)).replace(/\{b\}/g, nm(1)).replace(/\{c\}/g, nm(2))
  const dur = Math.min(3.4, 1 + text.length * 0.055)
  say(sp, text, dur + 0.3)
  t.wait = dur + 0.35
  t.members.forEach((m, i) => {
    if (m !== sp) m.dir = sp.x > m.x ? 1 : -1
    if (i >= t.roles && m.say === "" && Math.random() < 0.5) {
      m.sayLater = rnd(0.5, 1.2)
      m.reply = line(Talk.REACT)
    }
  })
  const to = t.members[(t.members.indexOf(sp) + 1) % t.members.length]
  sp.dir = to.x > sp.x ? 1 : -1
}

// p reached o: they start talking, or p joins the talk o is already in.
function meet(w, p, o) {
  if (!TALKABLE[o.mode] || o.held || !o.onGround) {
    p.buddy = null
    setMode(p, "idle", 0.4)
    return
  }
  if (!o.talk) openTalk(w, o, 2)
  joinTalk(w, o.talk, p)
}

// p calls up to three nearby pets over; the talk starts once they are there (or after a few seconds).
function gather(w, p, list) {
  const callers = list.slice(0, 3)
  openTalk(w, p, 1 + callers.length)
  say(p, line(CALL), 1.8)
  callers.forEach(o => approach(o, p, rnd(18, 46)))
}

// A chaser catches its target: they swap roles, and after a few tags the game ends.
function tagged(w, p, o) {
  feel(w, p, o, 4, "plays")
  remember(w, p, "tag", o)
  remember(w, o, "tag", p)
  const n = p.playN + 1
  p.buddy = null
  o.buddy = null
  if (n >= 4) {
    p.playN = 0
    o.playN = 0
    setMode(p, "idle", 1.5)
    setMode(o, "idle", 1.5)
    say(p, "gg!", 1.6)
    o.sayLater = 0.5
    o.reply = "hehe"
    return
  }
  p.playN = n
  o.playN = n
  p.buddy = o
  o.buddy = p
  setMode(o, "chase", 7)
  setMode(p, "flee", 7)
  say(p, "you're it!", 1.3)
  say(o, "hey!", 1.3)
}

function isFriend(p, o) {
  const f = p.traits.friends
  return !!f && f.indexOf(o.traits.key) >= 0
}

function social(w, p) {
  const near = others(w, p, 420, 0).filter(o => o.mode === "idle" || o.mode === "sit" || o.mode === "walk" || o.mode === "run")
  if (near.length === 0) return false
  const intro = p.traits.temper === "introvert"
  const friends = near.filter(o => isFriend(p, o) || relOf(w, p, o).score >= 30)
  // Introverts mostly keep to their friends and often stay out of it when none are close.
  if (intro && friends.length === 0 && Math.random() < 0.85) return false
  const pool = friends.length > 0 && Math.random() < (intro ? 0.9 : 0.55) ? friends : near
  // Pets they got on badly with are avoided; an introvert would rather stay out of it than go to one.
  const fond = pool.filter(x => relOf(w, p, x).score > -25)
  const from = fond.length > 0 ? fond : (intro ? [] : pool)
  if (from.length === 0) return false
  const o = from[Math.floor(Math.random() * from.length)]
  const crowd = intro ? friends : near
  const k = Math.random()
  if (k < 0.45) {
    approach(p, o, 24)
    return true
  }
  if (k < 0.65 && crowd.length >= 2) {
    gather(w, p, crowd)
    return true
  }
  if (k < 0.8) {
    p.buddy = o
    o.buddy = p
    p.playN = 0
    o.playN = 0
    say(p, "tag!", 1.4)
    say(o, "eek!", 1.4)
    setMode(p, "chase", 7)
    setMode(o, "flee", 7)
    return true
  }
  if (Math.abs(o.x - p.x) >= 120) {
    p.dir = o.x > p.x ? 1 : -1
    o.dir = -p.dir
    p.buddy = o
    o.buddy = p
    say(p, "bring it!", 1.4)
    say(o, "race ya!", 1.4)
    setMode(p, "charge", 4)
    setMode(o, "charge", 4)
    return true
  }
  approach(p, o, 24)
  return true
}

function seek(w, p) {
  const up = w.list.filter(b => b.y1 < p.y - 20)
  if (up.length === 0) return false
  const b = up[Math.floor(Math.random() * up.length)]
  const edge = Math.abs(b.x1 - p.x) < Math.abs(b.x2 - p.x) ? b.x1 : b.x2
  p.dir = edge > p.x ? 1 : -1
  setMode(p, Math.random() < p.traits.run ? "run" : "walk", 12)
  return true
}

function pick(w, p) {
  const P = p.traits
  if (Math.random() < 0.15) say(p, (Math.random() < 0.4 && recall(w, p)) || line(MUTTER), 1.8)
  const sociable = P.temper === "introvert" ? 0.6 : 1.5
  if (Math.random() < (0.12 + P.run * 0.3 + P.seek * 0.3) * sociable && social(w, p)) return
  if (Math.random() < 0.04 + P.climby * 0.1 && want(w, p)) return
  if (Math.random() < 0.03 + P.climby * 0.06 && dream(w, p)) return
  const r = Math.random()
  if (r < P.seek && seek(w, p)) return
  if (r < P.seek + P.rest) {
    const k = Math.random()
    setMode(p, k < P.sleepy ? "sleep" : (k < P.sleepy + (1 - P.sleepy) / 2 ? "sit" : "idle"), rnd(2, 7))
    return
  }
  if (r < P.seek + P.rest + P.hop) {
    launch(p, p.dir * P.speed, -rnd(300, 520))
    return
  }
  p.dir = Math.random() < 0.5 ? -1 : 1
  setMode(p, Math.random() < P.run ? "run" : "walk", rnd(1.5, 5))
}

// Walking into a window's side: hop onto it if it is low, climb it if it is tall, otherwise turn around.
function obstacle(w, p) {
  const P = p.traits
  const wb = p.wallBody
  if (!wb || wb === w.floor) {
    p.dir = -p.dir
    return
  }
  const h = p.y - wb.y1
  if (h <= 105 && Math.random() < P.jumpy + 0.3) {
    launch(p, p.dir * 90, -Math.sqrt(2 * Physics.G * (Math.max(h, 0) + 16)))
    return
  }
  if (h <= 450 && Math.random() < P.climby) {
    p.floating = true
    p.anchor = wb
    p.lost = 0
    setMode(p, "climb", 7)
    return
  }
  p.dir = -p.dir
}

// Reached the end of the window it is walking on: turn back, jump to a nearby surface, or just walk off.
function edge(w, p) {
  p.edgeCool = 0.6
  if (Math.random() < 0.45) {
    p.dir = -p.dir
    return
  }
  const gb = p.groundBody
  const x = p.x + p.dir * 90
  for (let i = 0; i < w.list.length; i++) {
    const b = w.list[i]
    if (b === gb || x < b.x1 || x > b.x2 || Math.abs(b.y1 - p.y) > 70) continue
    launch(p, p.dir * 220, -Math.sqrt(2 * Physics.G * (Math.max(0, p.y - b.y1) + 30)))
    return
  }
}

function air(w, p, dt) {
  // Vaulting over a ledge: rise straight up first, and only push sideways once the feet are above the top edge.
  if (p.vaultDir) {
    if (p.y < p.vaultY - 3) {
      p.kick = { vx: p.vaultDir * 110, vy: p.vy }
      p.vaultDir = 0
    } else if (p.mt > 0.6) {
      p.vaultDir = 0
    }
  }
  if (p.mt > 0.08 && p.onGround && p.vy >= 0) {
    p.anchor = p.groundBody
    p.walk = 0
    setMode(p, "idle", rnd(0.2, 0.8))
    return
  }
  // Hands level with a window's top corner while facing it: grab on.
  const wb = p.wallBody
  if (p.mt > 0.1 && wb && wb !== w.floor && p.wallDir === p.dir && p.vy > -60) {
    if (Math.abs((p.y - Physics.PH) - wb.y1) <= 12) {
      p.floating = true
      p.anchor = wb
      p.cvx = 0
      p.cvy = 0
      p.kick = { vx: 0, vy: 0, y: wb.y1 + Physics.PH }
      p.y = wb.y1 + Physics.PH
      p.lost = 0
      setMode(p, "hang", rnd(0.6, 1.5))
    }
  }
}

// Shared by hang and climb: stays pressed against the wall, lets go if the wall is gone.
function cling(p, dt, vy) {
  if (!p.anchor) {
    release(p)
    return false
  }
  p.cvx = p.dir * 30
  p.cvy = vy
  if (p.y > p.anchor.y1 + 1) {
    if (p.wallDir !== p.dir) p.lost += dt
    else p.lost = 0
    if (p.lost > 0.2) {
      release(p)
      return false
    }
  }
  return true
}

function hang(p, dt) {
  if (!cling(p, dt, 0)) return
  if (p.t <= 0) setMode(p, "climb", 6)
}

function climb(p, dt) {
  if (!cling(p, dt, -70)) return
  // Feet at the top edge: pull over onto the window.
  if (p.y <= p.anchor.y1 + 1) {
    const top = p.anchor.y1
    launch(p, 0, -300)
    p.vaultDir = p.dir
    p.vaultY = top
    return
  }
  if (p.t <= 0) release(p)
}

// ---- Building ----
// A pet that wants a window it cannot simply hop onto stacks blocks beside it, Minecraft pillar style: hop, place a
// block under its feet at the top of the hop, land on it, repeat until the window is within hop height, then hop across.
// The count it announces is ceil((height - 60) / BLOCK), where 60 px is what it can still jump from the top of the stack.

function want(w, p) {
  if (!p.onGround) return false
  const bar = w.bodies["bar"]
  const cands = []
  for (let i = 0; i < w.list.length; i++) {
    const b = w.list[i]
    if (b.id === "bar" || b.x2 - b.x1 < 60 || b.y1 < 40) continue
    const h = p.y - b.y1
    const n = Math.ceil((h - 60) / Physics.BLOCK)
    if (h <= 110 || n > 40) continue
    let x = b.x1 - 14
    let dir = 1
    if (x < 20 || (bar && x < bar.x2 + 12)) {
      x = b.x2 + 14
      dir = -1
    }
    if (x > w.sw - 20) continue
    cands.push({ win: b, x: x, dir: dir, n: n })
  }
  if (cands.length === 0) return false
  const c = cands[Math.floor(Math.random() * cands.length)]
  p.plan = { win: c.win, x: c.x, dir: c.dir, n: c.n, count: 0, stage: "walk", hop: false, placed: false, level: 0, cool: 0 }
  say(p, "i want that window. " + c.n + " blocks", 2.8)
  setMode(p, "build", 80)
  return true
}

function build(w, p, dt) {
  const b = p.plan
  if (!b || p.t <= 0 || w.bodies[b.win.id] !== b.win) {
    p.plan = null
    p.walk = 0
    if (b) say(p, "forget it", 1.4)
    setMode(p, "idle", 0.5)
    return
  }
  b.cool -= dt
  if (b.stage === "walk") {
    if (!p.onGround) return
    p.anchor = p.groundBody
    const dx = b.x - p.x
    if (Math.abs(dx) < 3) {
      b.stage = "stack"
      p.walk = 0
      b.cool = 0.3
      return
    }
    p.dir = dx > 0 ? 1 : -1
    p.walk = p.dir * p.traits.speed * 1.6
    return
  }
  p.walk = 0
  p.dir = b.dir
  if (b.hop) {
    if (!b.placed && b.cool <= 0 && p.vy >= -10 && !p.onGround) {
      Physics.addBlock(w, p.x, b.level - Physics.BLOCK)
      b.placed = true
      b.count += 1
      const left = b.n - b.count
      if (left > 0 && left % 10 === 0) say(p, left + " to go", 1.4)
    }
    if (b.cool <= 0 && p.onGround && p.vy >= 0) {
      b.hop = false
      b.placed = false
      b.cool = 0.12
    }
    return
  }
  if (!p.onGround || b.cool > 0) return
  p.anchor = p.groundBody
  const h = p.y - b.win.y1
  if (h <= 60) {
    p.plan = null
    if (!w.ev) w.ev = {}
    w.ev.climbed = true
    say(p, "made it!", 1.6)
    launch(p, b.dir * 140, -Math.sqrt(2 * Physics.G * (Math.max(0, h) + 26)))
    return
  }
  b.hop = true
  b.placed = false
  b.level = p.y
  b.cool = 0.15
  p.kick = { vx: 0, vy: -370 }
}

// ---- Blueprints ----
// Structures are built from the floor, with the pet inside or beside them. Cells are [col, row]: col counts 16 px blocks
// from the build's centre column, row 0 sits on the floor. Each step has a stand column. The pet walks there and, for
// every cell, hops and places the block at the top of the hop. A pet is 14 px wide, so it never overlaps the cell it
// places one or two columns away. The house is built around the pet, with the door on the left. A step with `pillar`
// is the jump-then-place stack: the pet places a block under its own feet n times and ends up on top.

var DREAMS = {
  house: {
    say: "i'm building a house",
    done: "home sweet home",
    span: 3,
    steps: [
      { stand: 0, cells: [[2, 0], [2, 1], [2, 2], [2, 3], [-2, 2], [-2, 3], [-2, 4], [-1, 4], [1, 4], [2, 4]] },
      { stand: -1, cells: [[0, 4]] },
      { stand: -3, cells: [] }
    ]
  },
  pen: {
    say: "i'm building a pen",
    done: "my pen",
    span: 1,
    steps: [{ stand: 0, cells: [[-1, 0], [1, 0], [-1, 1], [1, 1]] }]
  },
  tower: {
    say: "i'm building a tower",
    done: "nice view",
    span: 0,
    steps: [{ stand: 0, pillar: 7 }]
  }
}

function dreamKind(w, p, key) {
  const d = DREAMS[key]
  if (!d || p.plan || !p.onGround || p.groundBody !== w.floor) return false
  const bar = w.bodies["bar"]
  const reach = d.span * Physics.BLOCK + 14
  const x0 = Math.round(p.x)
  if (x0 - reach < (bar ? bar.x2 : 0) + 10 || x0 + reach > w.sw - 10) return false
  if (w.blocks.some(k => Math.abs(k.x1 + Physics.BLOCK / 2 - x0) < reach + 24)) return false
  p.plan = { steps: d.steps, done: d.done, si: 0, ci: 0, pi: 0, x0: x0, G: w.floor.y1, hop: false, placed: false, level: 0, cool: 0.3 }
  say(p, d.say, 2.6)
  p.walk = 0
  setMode(p, "build", 120)
  return true
}

function dream(w, p) {
  const keys = ["house", "house", "pen", "tower"]
  return dreamKind(w, p, keys[Math.floor(Math.random() * keys.length)])
}

function construct(w, p, dt) {
  const b = p.plan
  if (!b || p.t <= 0) {
    p.plan = null
    p.walk = 0
    if (b) say(p, "forget it", 1.4)
    setMode(p, "idle", 0.5)
    return
  }
  b.cool -= dt
  const st = b.steps[b.si]
  if (!st) {
    p.plan = null
    p.walk = 0
    if (!w.ev) w.ev = {}
    w.ev.built = true
    say(p, b.done, 2.2)
    setMode(p, "sit", rnd(3, 6))
    return
  }
  if (b.hop) {
    p.walk = 0
    if (!b.placed && b.cool <= 0 && p.vy >= -10 && !p.onGround) {
      b.placed = true
      if (st.pillar) {
        Physics.addBlock(w, p.x, b.level - Physics.BLOCK)
        b.pi += 1
      } else {
        const c = st.cells[b.ci]
        Physics.addBlock(w, b.x0 + c[0] * Physics.BLOCK, b.G - (c[1] + 1) * Physics.BLOCK)
        b.ci += 1
      }
    }
    if (b.cool <= 0 && p.onGround && p.vy >= 0) {
      b.hop = false
      b.placed = false
      b.cool = 0.12
    }
    return
  }
  if (!p.onGround || b.cool > 0) return
  p.anchor = p.groundBody
  const dx = b.x0 + st.stand * Physics.BLOCK - p.x
  if (!(st.pillar && b.pi > 0) && Math.abs(dx) > 3) {
    p.dir = dx > 0 ? 1 : -1
    p.walk = p.dir * p.traits.speed * 1.6
    return
  }
  p.walk = 0
  const n = st.pillar ? st.pillar : st.cells.length
  const k = st.pillar ? b.pi : b.ci
  if (k >= n) {
    b.si += 1
    b.ci = 0
    b.pi = 0
    return
  }
  if (!st.pillar) p.dir = st.cells[b.ci][0] > st.stand ? 1 : -1
  b.hop = true
  b.placed = false
  b.level = p.y
  b.cool = 0.15
  p.kick = { vx: 0, vy: st.pillar ? -370 : -330 }
}

// Sets p.dir and p.walk for every ground-moving mode. Returns false when the mode ended or the pet changed state.
function steer(w, p, dt) {
  const P = p.traits
  const m = p.mode
  if (m === "walk" || m === "run") {
    p.walk = p.dir * P.speed * (m === "run" ? 2.4 : 1)
    if (m === "run" && Math.random() < dt * 0.02) {
      say(p, "whoa!", 1.2)
      stumble(p, -p.dir)
      return false
    }
    return true
  }
  const o = p.buddy
  const gone = !o || o.held || Math.abs(o.y - p.y) > 80
  if (m === "go") {
    if (gone || p.t <= 0) {
      p.buddy = null
      setMode(p, "idle", 0.3)
      return false
    }
    const dx = o.x - p.x
    if (Math.abs(dx) < p.gap) {
      meet(w, p, o)
      return false
    }
    p.dir = dx > 0 ? 1 : -1
    p.walk = p.dir * P.speed * 1.4
    return true
  }
  if (m === "charge") {
    if (gone || p.t <= 0) {
      p.buddy = null
      setMode(p, "idle", 0.5)
      return false
    }
    p.walk = p.dir * P.speed * 2.4
    return true
  }
  if (m === "chase") {
    if (gone || p.t <= 0) {
      p.buddy = null
      setMode(p, "idle", 0.6)
      say(p, "phew", 1.4)
      return false
    }
    const dx = o.x - p.x
    p.dir = dx > 0 ? 1 : -1
    p.walk = p.dir * P.speed * 2.2
    if (Math.abs(dx) < 14 && Math.abs(o.y - p.y) < 20) {
      tagged(w, p, o)
      return false
    }
    return true
  }
  // flee
  if (gone || p.t <= 0 || o.mode !== "chase" || o.buddy !== p) {
    p.buddy = null
    setMode(p, "idle", 0.6)
    return false
  }
  p.dir = o.x > p.x ? -1 : 1
  p.walk = p.dir * P.speed * 2.2
  return true
}

function think(w, p, dt) {
  p.t -= dt
  p.mt += dt
  p.phase += dt
  p.edgeCool -= dt
  p.bumpCool -= dt

  p.sayT -= dt
  if (p.sayT <= 0) p.say = ""
  if (p.sayLater > 0) {
    p.sayLater -= dt
    if (p.sayLater <= 0 && p.reply !== "") {
      say(p, p.reply, 1.6)
      p.reply = ""
    }
  }

  // The lead of a conversation runs it for everyone in it, even while the lead itself is being dragged.
  if (p.talk && p.talk.lead === p) talkStep(w, p.talk, dt)

  // Being dragged: the cursor decides, not the brain.
  if (p.held) return

  if (p.mode === "air") {
    air(w, p, dt)
    return
  }
  if (p.mode === "hang") {
    hang(p, dt)
    return
  }
  if (p.mode === "climb") {
    climb(p, dt)
    return
  }
  if (p.mode === "dizzy") {
    dizzy(p)
    return
  }
  if (p.mode === "build") {
    if (p.plan && p.plan.steps) construct(w, p, dt)
    else build(w, p, dt)
    return
  }

  // Walked off an edge, or the window under it went away.
  if (!p.onGround) {
    p.anchor = null
    setMode(p, "air", 0)
    return
  }
  p.anchor = p.groundBody

  if (bump(w, p)) return

  if (MOVING[p.mode]) {
    if (!steer(w, p, dt)) return
    if (p.wallDir === p.dir) {
      obstacle(w, p)
      return
    }
    const gb = p.groundBody
    if (p.edgeCool <= 0 && gb && gb !== w.floor) {
      const ahead = p.x + p.dir * (Physics.PW + 3)
      if (ahead < gb.x1 || ahead > gb.x2) {
        edge(w, p)
        return
      }
    }
    if (p.t <= 0) pick(w, p)
  } else if (p.mode === "chat") {
    p.walk = 0
    if (!p.talk) setMode(p, "idle", 0.2)
  } else {
    p.walk = 0
    if (p.t <= 0) pick(w, p)
  }
}
