import QtQuick

import "../../common"
import "../../common/widgets"

// Drawing only. Position, facing and mode are pushed in from the physics world every frame through sync().
Item {
  id: root

  property string kind: "bold"
  property string gender: "male"
  property string say: ""
  // male: crop, spiky, mohawk, swept. female: long, ponytail, bun, pigtails.
  property string hair: "crop"
  readonly property color hairColor: Qt.darker(tint, 1.8)
  property color tint: Colors.primary

  property real px: 0
  property real py: 0
  property int dir: 1
  property string mode: "air"
  property real phase: 0
  property bool placed: false

  width: 20
  height: 28
  x: px - 10
  y: py - 28
  visible: placed
  z: root.say !== "" ? 10 : 0

  signal grabbed()
  signal dragged(real x, real y)
  signal dropped(real vx, real vy)

  // Hit area, a little bigger than the sprite so a small pet is easy to grab. Pets.qml uses it for the click mask.
  property alias hit: area

  function sync(p) {
    px = p.x
    py = p.y
    dir = p.dir
    mode = p.mode
    phase = p.phase
    say = p.say
    placed = true
  }

  Item {
    id: sprite

    readonly property bool fast: root.mode === "run" || root.mode === "charge" || root.mode === "chase" || root.mode === "flee"
    readonly property bool moving: fast || root.mode === "walk" || root.mode === "go" || root.mode === "dizzy" || root.mode === "build"
    readonly property bool sitting: root.mode === "sit" || root.mode === "sleep"
    readonly property bool airborne: root.mode === "air" || root.mode === "held"
    readonly property bool clinging: root.mode === "hang" || root.mode === "climb"
    readonly property real swing: moving ? Math.sin(root.phase * (fast ? 22 : 12)) * 3 : (airborne ? 3 : (root.mode === "hang" ? Math.sin(root.phase * 3) * 1.5 : (root.mode === "climb" ? Math.sin(root.phase * 8) * 2 : 0)))

    anchors.fill: parent
    transformOrigin: Item.Bottom
    rotation: root.mode === "dizzy" ? Math.sin(root.phase * 10) * 14 : 0
    transform: Scale {
      origin.x: 10
      xScale: root.mode === "climb" ? 1 : root.dir
    }

    // Arms reaching up while hanging from or pulling over a ledge.
    Rectangle { visible: sprite.clinging; x: 4; y: -4; width: 3; height: 9; color: Colors.border }
    Rectangle { visible: sprite.clinging; x: 13; y: -4; width: 3; height: 9; color: Colors.border }

    // Kind-specific bits on the head.
    Rectangle { visible: root.kind === "curious"; x: 9; y: sprite.sitting ? 1 : -1; width: 2; height: 5; color: root.tint }
    Rectangle { visible: root.kind === "hyper"; x: 3; y: sprite.sitting ? 1 : -1; width: 3; height: 4; color: root.tint }
    Rectangle { visible: root.kind === "hyper"; x: 14; y: sprite.sitting ? 1 : -1; width: 3; height: 4; color: root.tint }

    Rectangle {
      x: 4
      y: sprite.sitting ? 17 : 15
      width: 12
      height: 8
      color: root.tint
      border.width: 1
      border.color: Colors.bg
    }

    Rectangle {
      x: 2
      y: sprite.sitting ? 5 : 3
      width: 16
      height: 13
      color: root.tint
      border.width: 1
      border.color: Colors.bg
    }

    // Hair, in a darker shade of the pet's own colour so it matches every variation. The head's top edge is y 3 (5 sitting).
    // Every style except the mohawk has a cap across the top of the head.
    Rectangle { visible: root.hair !== "mohawk"; x: 2; y: sprite.sitting ? 5 : 3; width: 16; height: root.hair === "crop" || root.hair === "spiky" ? 2 : 3; color: root.hairColor }

    // Male styles.
    Rectangle { visible: root.hair === "spiky"; x: 3; y: sprite.sitting ? 2 : 0; width: 2; height: 3; color: root.hairColor }
    Rectangle { visible: root.hair === "spiky"; x: 8; y: sprite.sitting ? 2 : 0; width: 2; height: 3; color: root.hairColor }
    Rectangle { visible: root.hair === "spiky"; x: 13; y: sprite.sitting ? 2 : 0; width: 2; height: 3; color: root.hairColor }
    Rectangle { visible: root.hair === "mohawk"; x: 7; y: sprite.sitting ? 1 : -1; width: 5; height: 7; color: root.hairColor }
    Rectangle { visible: root.hair === "swept"; x: 11; y: sprite.sitting ? 5 : 3; width: 7; height: 4; color: root.hairColor }

    // Female styles.
    Rectangle { visible: root.hair === "long"; x: 0; y: sprite.sitting ? 5 : 3; width: 4; height: 12; color: root.hairColor }
    Rectangle { visible: root.hair === "ponytail"; x: 0; y: sprite.sitting ? 6 : 4; width: 3; height: 4; color: root.hairColor }
    Rectangle { visible: root.hair === "ponytail"; x: -2; y: sprite.sitting ? 9 : 7; width: 3; height: 8; color: root.hairColor }
    Rectangle { visible: root.hair === "bun"; x: 6; y: sprite.sitting ? 1 : -1; width: 8; height: 5; color: root.hairColor }
    Rectangle { visible: root.hair === "pigtails"; x: 0; y: sprite.sitting ? 8 : 6; width: 3; height: 9; color: root.hairColor }
    Rectangle { visible: root.hair === "pigtails"; x: 17; y: sprite.sitting ? 8 : 6; width: 3; height: 9; color: root.hairColor }

    // Female: a skirt over the top of the legs.
    Rectangle { visible: root.gender === "female"; x: 2; y: sprite.sitting ? 23 : 21; width: 16; height: 4; color: root.tint; border.width: 1; border.color: Colors.bg }

    // Male: a dark necktie down the front of the body.
    Rectangle { visible: root.gender === "male"; x: 9; y: sprite.sitting ? 17 : 15; width: 2; height: 7; color: Colors.bg }

    Rectangle {
      visible: root.mode !== "sleep"
      x: root.mode === "climb" ? 9 : 12
      y: sprite.sitting ? 10 : 8
      width: 2
      height: 3
      color: Colors.bg
    }

    Rectangle {
      visible: root.mode === "sleep"
      x: 11
      y: 11
      width: 4
      height: 1
      color: Colors.bg
    }

    Rectangle {
      x: 5 + sprite.swing
      y: sprite.sitting ? 25 : 23
      width: 4
      height: sprite.sitting ? 3 : 5
      color: Colors.border
    }

    Rectangle {
      x: 11 - sprite.swing
      y: sprite.sitting ? 25 : 23
      width: 4
      height: sprite.sitting ? 3 : 5
      color: Colors.border
    }
  }

  // Dizzy stars circling the head.
  Rectangle {
    visible: root.mode === "dizzy"
    width: 3
    height: 3
    color: Colors.accent
    x: 9 + Math.cos(root.phase * 8) * 8
    y: -8 + Math.sin(root.phase * 8) * 2.5
  }

  Rectangle {
    visible: root.mode === "dizzy"
    width: 3
    height: 3
    color: Colors.accent
    x: 9 + Math.cos(root.phase * 8 + 2.09) * 8
    y: -8 + Math.sin(root.phase * 8 + 2.09) * 2.5
  }

  Rectangle {
    visible: root.mode === "dizzy"
    width: 3
    height: 3
    color: Colors.accent
    x: 9 + Math.cos(root.phase * 8 + 4.18) * 8
    y: -8 + Math.sin(root.phase * 8 + 4.18) * 2.5
  }

  // Speech bubble above the head.
  Rectangle {
    visible: root.say !== ""
    x: 10 - width / 2
    y: -28
    width: bubbleText.implicitWidth + 10
    height: 14
    color: Colors.bg
    border.width: 1
    border.color: Colors.border

    CText {
      id: bubbleText

      anchors.centerIn: parent
      font.pixelSize: 9
      text: root.say
    }
  }

  MouseArea {
    id: area

    property real lx: 0
    property real ly: 0
    property real lt: 0
    property real vx: 0
    property real vy: 0

    function finish() {
      // A pause before letting go means no throw.
      const stale = Date.now() - lt > 80
      root.dropped(stale ? 0 : vx, stale ? 0 : vy)
    }

    anchors.fill: parent
    anchors.margins: -6
    acceptedButtons: Qt.LeftButton
    hoverEnabled: true
    cursorShape: pressed ? Qt.ClosedHandCursor : Qt.OpenHandCursor

    onPressed: m => {
      const q = mapToItem(root.parent, m.x, m.y)
      lx = q.x
      ly = q.y
      lt = Date.now()
      vx = 0
      vy = 0
      root.grabbed()
      root.dragged(q.x, q.y)
    }
    onPositionChanged: m => {
      if (!pressed) return
      const q = mapToItem(root.parent, m.x, m.y)
      const now = Date.now()
      const dt = (now - lt) / 1000
      if (dt > 0.004) {
        vx = vx * 0.5 + (q.x - lx) / dt * 0.5
        vy = vy * 0.5 + (q.y - ly) / dt * 0.5
        lx = q.x
        ly = q.y
        lt = now
      }
      root.dragged(q.x, q.y)
    }
    onReleased: finish()
    onCanceled: finish()
  }

  CText {
    visible: root.mode === "sleep"
    x: 14
    y: -10
    font.pixelSize: 10
    color: Colors.dim
    text: "z"
  }
}
