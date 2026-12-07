import Quickshell
import Quickshell.Hyprland
import Quickshell.Io
import Quickshell.Wayland

import QtQuick

import "../../common"
import "Physics.js" as Physics
import "Brain.js" as Brain

Scope {
  id: root

  property bool enabled: false

  // Each personality exists once as a male and once as a female, so eight pets per workspace.
  readonly property var base: {
    const kinds = [
      { kind: "bold", hm: "swept", hf: "long", tint: Colors.primary, speed: 38, rest: 0.15, sleepy: 0.1, hop: 0.2, run: 0.3, jumpy: 0.9, climby: 0.4, seek: 0.2 },
      { kind: "lazy", hm: "crop", hf: "bun", tint: Colors.dim, speed: 24, rest: 0.6, sleepy: 0.7, hop: 0.03, run: 0.02, jumpy: 0.2, climby: 0.1, seek: 0.05 },
      { kind: "hyper", hm: "spiky", hf: "pigtails", tint: Colors.accent, speed: 52, rest: 0.08, sleepy: 0.05, hop: 0.25, run: 0.7, jumpy: 0.6, climby: 0.3, seek: 0.15 },
      { kind: "curious", hm: "mohawk", hf: "ponytail", tint: Colors.secondary, speed: 32, rest: 0.25, sleepy: 0.2, hop: 0.08, run: 0.1, jumpy: 0.4, climby: 0.9, seek: 0.45 }
    ]
    const out = []
    kinds.forEach(k => ["male", "female"].forEach(g => out.push(Object.assign({ gender: g, hair: g === "male" ? k.hm : k.hf }, k))))
    return out
  }

  // The base roster with each pet's saved name and personality applied. Stays empty until pets.json has been read, so
  // no world is created with unsaved traits.
  property var roster: []

  function refresh() {
    if (!PetsState.loaded) return
    PetsState.ensure(base)
    roster = base.map(r => PetsState.apply(r))
  }

  Connections {
    target: PetsState

    function onLoadedChanged() {
      root.refresh()
    }
  }

  Component.onCompleted: refresh()

  IpcHandler {
    target: "pets"

    function toggle(): void {
      root.enabled = !root.enabled
    }
  }

  // Window geometry is polled; the physics world smooths it, so motion stays fluid between polls.
  Timer {
    interval: 16
    running: root.enabled
    repeat: true
    onTriggered: Hyprland.refreshToplevels()
  }

  Timer {
    interval: 500
    running: root.enabled
    repeat: true
    onTriggered: Hyprland.refreshMonitors()
  }

  // Workspace changes change which windows count, so refresh the monitor data right away.
  Connections {
    target: Hyprland

    function onRawEvent(event) {
      if (event.name === "workspacev2" || event.name === "focusedmon" || event.name === "activespecial") Hyprland.refreshMonitors()
    }
  }

  Variants {
    model: root.enabled ? Quickshell.screens : []

    PanelWindow {
      id: win

      required property ShellScreen modelData

      // One physics world (and one set of pets) per workspace on this monitor, keyed by workspace name.
      // `world` is the one for whatever this monitor is showing; the others are kept as they were but are not stepped.
      property var worlds: ({})
      property string wsKey: ""
      property var world: null

      // Blocks the pets built in the shown world, as [{ x, y }]. Rebuilt only when the world or its block version changes.
      property var shownWorld: null
      property int shownVer: -1
      property var blockList: []

      // The bar (56 px) plus the sidebar when it is open on this monitor. Eased like the sidebar's own slide, so the
      // box grows smoothly instead of jumping.
      property real barW: 56 + (BarState.expanded && BarState.activeScreen === modelData.name ? 500 : 0)

      Behavior on barW {
        NumberAnimation { duration: 200; easing.type: Easing.OutCubic }
      }

      screen: modelData
      anchors {
        top: true
        left: true
        right: true
        bottom: true
      }
      color: "transparent"
      exclusionMode: ExclusionMode.Ignore
      WlrLayershell.layer: WlrLayer.Top
      WlrLayershell.namespace: "pets"
      // Click-through everywhere except the pets' hit areas (one child region per roster entry, so eight).
      // One [x, y, w, h] per pet, refreshed every frame from the physics world. Plain numbers, so the mask follows the
      // pets (an item reference taken at creation time would still be null then).
      property var hits: [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]

      mask: Region {
        Region { x: win.hits[0][0]; y: win.hits[0][1]; width: win.hits[0][2]; height: win.hits[0][3] }
        Region { x: win.hits[1][0]; y: win.hits[1][1]; width: win.hits[1][2]; height: win.hits[1][3] }
        Region { x: win.hits[2][0]; y: win.hits[2][1]; width: win.hits[2][2]; height: win.hits[2][3] }
        Region { x: win.hits[3][0]; y: win.hits[3][1]; width: win.hits[3][2]; height: win.hits[3][3] }
        Region { x: win.hits[4][0]; y: win.hits[4][1]; width: win.hits[4][2]; height: win.hits[4][3] }
        Region { x: win.hits[5][0]; y: win.hits[5][1]; width: win.hits[5][2]; height: win.hits[5][3] }
        Region { x: win.hits[6][0]; y: win.hits[6][1]; width: win.hits[6][2]; height: win.hits[6][3] }
        Region { x: win.hits[7][0]; y: win.hits[7][1]; width: win.hits[7][2]; height: win.hits[7][3] }
      }

      // The workspace this monitor is showing: an open special workspace wins over the normal one under it.
      // Its windows (and only its windows) go to that workspace's own world, screen-local.
      function collect() {
        const mon = Hyprland.monitors.values.find(m => m.name === modelData.name)
        const mi = mon ? mon.lastIpcObject : null
        if (!mi || !mi.activeWorkspace || root.roster.length === 0) return
        const special = mi.specialWorkspace ? mi.specialWorkspace.name : ""
        const key = special !== "" ? special : String(mi.activeWorkspace.name)

        if (!worlds[key]) {
          const nw = Physics.create(width, height)
          root.roster.forEach(r => Physics.addPet(nw, r))
          const sv = PetsState.worlds[key]
          if (sv) {
            nw.lore = JSON.parse(JSON.stringify(sv.lore || {}))
            nw.used = JSON.parse(JSON.stringify(sv.used || {}))
            nw.met = JSON.parse(JSON.stringify(sv.met || {}))
          }
          nw.rels = PetsState.rels
          nw.mem = PetsState.mem
          worlds[key] = nw
        }
        wsKey = key
        world = worlds[key]

        const out = [{ id: "bar", x1: 0, y1: 0, x2: Math.round(barW), y2: height }]
        Hyprland.toplevels.values.forEach(tl => {
          const o = tl.lastIpcObject
          if (!o || !o.mapped || o.hidden || !o.at || !o.size || !o.workspace) return
          if (o.monitor !== mi.id) return
          const onWs = special !== "" ? o.workspace.name === special : o.workspace.id === mi.activeWorkspace.id
          if (!onWs) return
          out.push({
            id: o.address,
            x1: o.at[0] - mi.x,
            y1: o.at[1] - mi.y,
            x2: o.at[0] - mi.x + o.size[0],
            y2: o.at[1] - mi.y + o.size[1]
          })
        })
        Physics.setTargets(world, out)
      }

      function tick(dt) {
        if (!world) {
          collect()
          return
        }
        if (world.sw !== width || world.sh !== height) Physics.setSize(world, width, height)
        Physics.step(world, dt, Brain.think)
        if ((world.lver || 0) !== (world.lsaved || 0)) {
          world.lsaved = world.lver
          PetsState.remember(wsKey, { lore: world.lore, used: world.used, met: world.met })
        }
        if ((world.rver || 0) !== (world.rsaved || 0)) {
          world.rsaved = world.rver
          PetsState.touch()
        }
        const rects = []
        for (let i = 0; i < world.pets.length; i++) {
          const p = world.pets[i]
          const it = petRepeater.itemAt(i)
          if (it) it.sync(p)
          // Matches the sprite (20x28, feet at p.y) plus the 6 px margin of the pet's MouseArea.
          rects.push([Math.round(p.x - 16), Math.round(p.y - 34), 32, 40])
        }
        hits = rects
        if (world !== shownWorld || world.bver !== shownVer) {
          shownWorld = world
          shownVer = world.bver
          blockList = world.blocks.map(b => ({ x: b.x1, y: b.y1 }))
        }
      }

      Timer {
        interval: 16
        running: true
        repeat: true
        onTriggered: win.collect()
      }

      FrameAnimation {
        running: root.enabled && win.width > 0
        onTriggered: win.tick(Math.min(frameTime, 0.05))
      }

      Repeater {
        model: win.blockList

        Rectangle {
          required property var modelData

          x: modelData.x
          y: modelData.y
          width: 16
          height: 16
          color: Colors.border
          border.width: 1
          border.color: Colors.dim
        }
      }

      Repeater {
        id: petRepeater

        model: root.roster

        Pet {
          required property var modelData
          required property int index

          kind: modelData.kind
          gender: modelData.gender
          hair: modelData.hair
          tint: modelData.tint

          onGrabbed: if (win.world) Physics.grab(win.world.pets[index])
          onDragged: (x, y) => { if (win.world) Physics.dragTo(win.world.pets[index], x, y) }
          onDropped: (vx, vy) => { if (win.world) Physics.drop(win.world.pets[index], vx, vy) }
        }
      }
    }
  }
}
