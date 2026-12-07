.pragma library
.import "planck.js" as Lib

// One physics world per monitor, on planck.js (a Box2D port). Coordinates are screen-local pixels, y grows downward;
// the engine works in metres at PPM pixels per metre.
//
// Windows are kinematic boxes steered toward Hyprland's rectangles, so their velocity is real and contacts move pets.
// Pets are rotation-locked dynamic boxes. Brain.js only sets intent: p.walk (ground speed), p.kick (one-off velocity),
// p.cvx/p.cvy (clinging velocity). Position, velocity and contact flags are read back here after every step.

var G = 1800
var PW = 7
var PH = 26
var PPM = 50
var STEP = 1 / 120

// Blocks the pets build with: side length (px), how many a world keeps, and how long (s) before they start crumbling.
var BLOCK = 16
var MAXB = 80
var LIFE = 90

// Window speed (px/s) above which a window throws pets and makes them bounce.
var FLING = 900
var BOUNCE = 0.2
var THROWN = 0.8
// Cap on a pet's speed (px/s), so a hard throw can't launch it across the screen.
var MAXV = 1200
// Contact friction on windows and pets. A moving window drags a standing pet along, and the pet keeps its
// momentum when the window stops, which is what flings it sideways.
var FRICTION = 0.9

// Acceleration (px/s^2) a pet's feet can apply against the ground, so a hard shove makes it slide.
var GRIP = 2500
// How hard a window body is steered toward its target (1/s).
var GAIN = 60

function rnd(a, b) {
  return a + Math.random() * (b - a)
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v))
}

function vec(x, y) {
  return new Lib.planck.Vec2(x / PPM, y / PPM)
}

function create(sw, sh) {
  const P = Lib.planck
  const w = {
    sw: sw,
    sh: sh,
    world: new P.World({ gravity: new P.Vec2(0, G / PPM) }),
    bodies: {},
    list: [],
    pets: [],
    targets: [],
    statics: [],
    blocks: [],
    nb: 0,
    bver: 0,
    crumble: 0,
    time: 0,
    acc: 0,
    floor: { id: "floor", x1: -1000, x2: sw + 1000, y1: sh, y2: sh + 200, vx: 0, vy: 0, fast: false }
  }
  buildBounds(w)
  return w
}

function setSize(w, sw, sh) {
  w.sw = sw
  w.sh = sh
  w.floor.x2 = sw + 1000
  w.floor.y1 = sh
  w.floor.y2 = sh + 200
  buildBounds(w)
}

// Floor and the two screen sides. All three report w.floor, so the brain treats them as "not a window".
function buildBounds(w) {
  w.statics.forEach(b => w.world.destroyBody(b))
  w.statics = []
  const mk = (cx, cy, hx, hy) => {
    const b = w.world.createBody({ position: vec(cx, cy) })
    b.createFixture(new Lib.planck.Box(hx / PPM, hy / PPM), { friction: 0 })
    b.setUserData(w.floor)
    w.statics.push(b)
  }
  mk(w.sw / 2, w.sh + 100, w.sw / 2 + 1000, 100)
  mk(-50, w.sh / 2, 50, 5000)
  mk(w.sw + 50, w.sh / 2, 50, 5000)
}

function addPet(w, traits) {
  const x = rnd(40, Math.max(41, w.sw - 40))
  const body = w.world.createBody({
    type: "dynamic",
    position: vec(x, -40 - PH / 2),
    fixedRotation: true,
    allowSleep: false,
    linearDamping: 0.05
  })
  // Pets share a negative filter group, so they never collide with each other.
  const fixture = body.createFixture(new Lib.planck.Box(PW / PPM, PH / 2 / PPM), {
    density: 1,
    friction: FRICTION,
    restitution: 0,
    filterGroupIndex: -1
  })
  const p = {
    traits: traits,
    body: body,
    fixture: fixture,
    x: x,
    y: -40,
    vx: 0,
    vy: 0,
    dir: Math.random() < 0.5 ? -1 : 1,
    mode: "air",
    t: 0,
    mt: 0,
    phase: 0,
    lost: 0,
    edgeCool: 0,
    walk: 0,
    cvx: 0,
    cvy: 0,
    kick: null,
    thrown: 0,
    restit: 0,
    floating: false,
    anchor: null,
    onGround: false,
    wallDir: 0,
    wallBody: null,
    groundBody: null,
    say: "",
    sayT: 0,
    sayLater: 0,
    reply: "",
    buddy: null,
    after: "",
    playN: 0,
    bumpCool: 0,
    plan: null
  }
  w.pets.push(p)
  return p
}

// Latest window rectangles from Hyprland: [{ id, x1, y1, x2, y2 }]. Velocity is measured between changed polls.
function setTargets(w, targets) {
  w.targets = targets
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i]
    const r = w.bodies[t.id]
    if (!r || (t.x1 === r.tx && t.y1 === r.ty)) continue
    const e = w.time - r.tt
    if (e > 0.004 && e < 0.25) {
      r.pvx = (t.x1 - r.tx) / e
      r.pvy = (t.y1 - r.ty) / e
    } else {
      r.pvx = 0
      r.pvy = 0
    }
    r.tx = t.x1
    r.ty = t.y1
    r.tt = w.time
  }
}

// Gives a window body the size of its rectangle, rebuilding the fixture only when the size changed.
function fit(r, tw, th) {
  if (r.bw === tw && r.bh === th) return
  // A resize keeps the left and top edge where they are, instead of growing around the centre.
  if (r.bw > 0) {
    const p = r.body.getPosition()
    r.body.setPosition(vec(p.x * PPM - r.bw / 2 + tw / 2, p.y * PPM - r.bh / 2 + th / 2))
  }
  r.fixtures.forEach(f => r.body.destroyFixture(f))
  r.fixtures = []
  // Collision lines instead of a solid box: the top edge, and the two sides. The sides stop PH short of the bottom and
  // there is no bottom line, so a pet can go inside the window and never gets squished under a floating one.
  const hw = tw / 2
  const hh = th / 2
  const sideEnd = Math.max(-hh, hh - PH)
  const line = (x1, y1, x2, y2) => {
    r.fixtures.push(r.body.createFixture(new Lib.planck.Edge(vec(x1, y1), vec(x2, y2)), {
      friction: FRICTION,
      restitution: r.fast ? BOUNCE : 0
    }))
  }
  line(-hw, -hh, hw, -hh)
  line(-hw, -hh, -hw, sideEnd)
  line(hw, -hh, hw, sideEnd)
  r.bw = tw
  r.bh = th
}

function addWindow(w, t) {
  const tw = t.x2 - t.x1
  const th = t.y2 - t.y1
  const body = w.world.createBody({
    type: "kinematic",
    position: vec(t.x1 + tw / 2, t.y1 + th / 2),
    allowSleep: false
  })
  const r = {
    id: t.id,
    x1: t.x1,
    y1: t.y1,
    x2: t.x2,
    y2: t.y2,
    vx: 0,
    vy: 0,
    tx: t.x1,
    ty: t.y1,
    tt: w.time,
    pvx: 0,
    pvy: 0,
    gx: t.x1,
    gy: t.y1,
    bw: 0,
    bh: 0,
    body: body,
    fixtures: [],
    fast: false
  }
  body.setUserData(r)
  fit(r, tw, th)
  w.bodies[t.id] = r
}

function relist(w) {
  const list = []
  for (const id in w.bodies) list.push(w.bodies[id])
  w.list = list
}

// Creates, resizes and removes window bodies, and works out where each should be: its last polled position plus a
// short look-ahead along its measured velocity.
function advanceWindows(w) {
  const seen = {}
  for (let i = 0; i < w.targets.length; i++) {
    const t = w.targets[i]
    seen[t.id] = true
    const r = w.bodies[t.id]
    if (!r) {
      addWindow(w, t)
      continue
    }
    const tw = t.x2 - t.x1
    const th = t.y2 - t.y1
    fit(r, tw, th)
    const age = w.time - r.tt
    if (age > 0.08) {
      r.pvx = 0
      r.pvy = 0
    }
    const lead = Math.min(age, 0.05)
    r.gx = r.tx + r.pvx * lead
    r.gy = r.ty + r.pvy * lead
    // A jump of hundreds of pixels is a teleport (other workspace, snap), not a throw.
    if (Math.abs(r.gx - r.x1) > 400 || Math.abs(r.gy - r.y1) > 400) {
      r.body.setPosition(vec(r.gx + tw / 2, r.gy + th / 2))
      r.body.setLinearVelocity(vec(0, 0))
    }
  }
  for (const id in w.bodies) {
    if (seen[id]) continue
    w.world.destroyBody(w.bodies[id].body)
    delete w.bodies[id]
  }
  relist(w)
}

function driveWindows(w) {
  for (let i = 0; i < w.list.length; i++) {
    const r = w.list[i]
    const p = r.body.getPosition()
    const cx = p.x * PPM - r.bw / 2
    const cy = p.y * PPM - r.bh / 2
    r.body.setLinearVelocity(vec((r.gx - cx) * GAIN, (r.gy - cy) * GAIN))
  }
}

// Contacts keep the restitution they were created with, so a window that just became fast has to refresh them.
function resetContacts(body) {
  for (let e = body.getContactList(); e; e = e.next) e.contact.resetRestitution()
}

function syncWindows(w) {
  for (let i = 0; i < w.list.length; i++) {
    const r = w.list[i]
    const p = r.body.getPosition()
    const v = r.body.getLinearVelocity()
    r.x1 = p.x * PPM - r.bw / 2
    r.y1 = p.y * PPM - r.bh / 2
    r.x2 = r.x1 + r.bw
    r.y2 = r.y1 + r.bh
    r.vx = v.x * PPM
    r.vy = v.y * PPM
    const fast = Math.sqrt(r.vx * r.vx + r.vy * r.vy) > FLING
    if (fast !== r.fast) {
      r.fast = fast
      r.fixtures.forEach(f => f.setRestitution(fast ? BOUNCE : 0))
      resetContacts(r.body)
    }
  }
}

function applyKick(p) {
  const k = p.kick
  if (!k) return
  p.kick = null
  if (k.y !== undefined) {
    p.y = k.y
    p.body.setPosition(vec(p.x, p.y - PH / 2))
  }
  p.body.setLinearVelocity(vec(k.vx, k.vy))
  p.onGround = false
}

// Clinging pets ride their window's velocity. Standing pets steer toward the walk speed plus the ground's velocity,
// but only as fast as their grip allows.
function control(w, p, h) {
  const b = p.body
  const a = p.anchor
  if (a && a !== w.floor && !a.block && w.bodies[a.id] !== a) p.anchor = null

  // Held by the cursor: no gravity, steered toward the cursor, still blocked by windows.
  if (p.held) {
    b.setGravityScale(0)
    const pos = b.getPosition()
    let hvx = (p.hx - pos.x * PPM) * 30
    let hvy = (p.hy - pos.y * PPM) * 30
    const hs = Math.sqrt(hvx * hvx + hvy * hvy)
    if (hs > MAXV) {
      hvx *= MAXV / hs
      hvy *= MAXV / hs
    }
    b.setLinearVelocity(vec(hvx, hvy))
    return
  }

  // Contact friction against the wall slows a climb below its commanded speed, so a clinging pet has none.
  const fric = p.floating || p.mode === "air" ? 0 : FRICTION
  if (p.fric !== fric) {
    p.fric = fric
    p.fixture.setFriction(fric)
    for (let e = b.getContactList(); e; e = e.next) e.contact.resetFriction()
  }

  if (p.floating) {
    b.setGravityScale(0)
    const ar = p.anchor
    b.setLinearVelocity(vec(p.cvx + (ar ? ar.vx : 0), p.cvy + (ar ? ar.vy : 0)))
    return
  }
  b.setGravityScale(1)
  if (!p.onGround) return
  // While thrown, friction alone moves the pet, so it keeps its momentum instead of being steered back to a walk.
  if (p.thrown > 0) return
  const v = b.getLinearVelocity()
  const vx = v.x * PPM
  const want = p.walk + (p.groundBody ? p.groundBody.vx : 0)
  const dv = clamp(want - vx, -GRIP * h, GRIP * h)
  b.setLinearVelocity(vec(vx + dv, v.y * PPM))
}

function readback(p) {
  const pos = p.body.getPosition()
  const v = p.body.getLinearVelocity()
  p.x = pos.x * PPM
  p.y = pos.y * PPM + PH / 2
  p.vx = v.x * PPM
  p.vy = v.y * PPM
  const sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy)
  if (sp > MAXV) {
    const k = MAXV / sp
    p.vx *= k
    p.vy *= k
    p.body.setLinearVelocity(vec(p.vx, p.vy))
  }
}

// Reads this step's contacts: what the pet stands on and which side a wall is on.
function sense(p) {
  p.onGround = false
  p.wallDir = 0
  p.wallBody = null
  p.groundBody = null
  for (let e = p.body.getContactList(); e; e = e.next) {
    const c = e.contact
    if (!e.other || !c.isTouching()) continue
    const rec = e.other.getUserData()
    if (!rec) continue
    const m = c.getWorldManifold(null)
    if (!m) continue
    // The normal points from fixture A to fixture B; flip it so it points from the pet outward.
    const s = c.getFixtureA().getBody() === p.body ? 1 : -1
    const nx = m.normal.x * s
    const ny = m.normal.y * s
    if (ny > 0.6) {
      p.onGround = true
      p.groundBody = rec
    } else if (Math.abs(nx) > 0.6) {
      p.wallDir = nx > 0 ? 1 : -1
      p.wallBody = rec
    }
  }
}

// A pet on or clinging to a fast window is "thrown": for a while it bounces off everything it hits.
function updateThrown(p, dt) {
  if (p.held) return
  const ground = p.groundBody && p.groundBody.fast
  const cling = p.floating && p.anchor && p.anchor.fast
  if (ground || cling) p.thrown = THROWN
  else p.thrown -= dt
  if (cling) {
    p.floating = false
    p.anchor = null
    p.mode = "air"
    p.t = 0
    p.mt = 0
  }
  const r = p.thrown > 0 ? BOUNCE : 0
  if (r !== p.restit) {
    p.restit = r
    p.fixture.setRestitution(r)
    resetContacts(p.body)
  }
}

// A static block with its top edge at topY, centred on x. It has the same record shape as a window, so pets stand on
// it and sense it through the same contact code. Blocks are not in w.list, so they are never chosen as a goal.
function addBlock(w, x, topY) {
  if (w.blocks.length >= MAXB) removeBlock(w, 0)
  const body = w.world.createBody({ position: vec(x, topY + BLOCK / 2) })
  body.createFixture(new Lib.planck.Box(BLOCK / 2 / PPM, BLOCK / 2 / PPM), { friction: FRICTION })
  const r = {
    id: "block" + w.nb,
    x1: x - BLOCK / 2,
    y1: topY,
    x2: x + BLOCK / 2,
    y2: topY + BLOCK,
    vx: 0,
    vy: 0,
    fast: false,
    block: true,
    age: 0,
    body: body
  }
  w.nb++
  body.setUserData(r)
  w.blocks.push(r)
  w.bver++
  return r
}

function removeBlock(w, i) {
  w.world.destroyBody(w.blocks[i].body)
  w.blocks.splice(i, 1)
  w.bver++
}

// Once the oldest block is past LIFE the structure crumbles from the top down, one block every 0.25 s.
function stepBlocks(w, dt) {
  const bl = w.blocks
  for (let i = 0; i < bl.length; i++) bl[i].age += dt
  w.crumble -= dt
  if (bl.length === 0 || bl[0].age < LIFE || w.crumble > 0) return
  let top = 0
  for (let i = 1; i < bl.length; i++) {
    if (bl[i].y1 < bl[top].y1) top = i
  }
  removeBlock(w, top)
  w.crumble = 0.25
}

// Dragging with the cursor. grab() takes the pet out of Brain's hands, dragTo() sets where its middle should be
// (screen-local px), and drop() hands it back as a thrown pet with the cursor's release velocity.
function grab(p) {
  p.held = true
  p.fixture.setSensor(true)
  p.say = "eep!"
  p.sayT = 1.5
  p.buddy = null
  p.plan = null
  p.mode = "held"
  p.floating = false
  p.anchor = null
  p.kick = null
  p.walk = 0
  p.hx = p.x
  p.hy = p.y - PH / 2
}

function dragTo(p, x, y) {
  if (!p.held) return
  p.hx = x
  p.hy = y
}

function drop(p, vx, vy) {
  if (!p.held) return
  const sp = Math.sqrt(vx * vx + vy * vy)
  const k = sp > MAXV ? MAXV / sp : 1
  p.held = false
  p.fixture.setSensor(false)
  if (sp > 300) {
    p.say = "wheee!"
    p.sayT = 1.4
  }
  p.kick = { vx: vx * k, vy: vy * k }
  p.onGround = false
  p.thrown = THROWN
  p.mode = "air"
  p.t = 0
  p.mt = 0
}

// One frame: windows are steered toward Hyprland, each pet decides (think), then the world runs in fixed 120 Hz steps.
function step(w, dt, think) {
  if (dt <= 0) return
  w.time += dt
  advanceWindows(w)
  stepBlocks(w, dt)
  for (let i = 0; i < w.pets.length; i++) {
    think(w, w.pets[i], dt)
    applyKick(w.pets[i])
  }
  w.acc = Math.min(w.acc + dt, 0.1)
  while (w.acc >= STEP) {
    driveWindows(w)
    for (let i = 0; i < w.pets.length; i++) control(w, w.pets[i], STEP)
    w.world.step(STEP, 8, 3)
    w.acc -= STEP
  }
  syncWindows(w)
  for (let i = 0; i < w.pets.length; i++) {
    const p = w.pets[i]
    readback(p)
    sense(p)
    updateThrown(p, dt)
  }
}
