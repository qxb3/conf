import Quickshell

import QtQuick

import "../../common"
import "../../common/widgets"

Item {
  id: root

  property string screenName: ""
  readonly property bool shown: BarState.isOn(screenName, 3)

  readonly property int size: 8
  readonly property int cell: Math.max(10, Math.floor(Math.min((width - 2) / size, (height - 90) / 11)))
  readonly property int boardPx: cell * size + 2
  readonly property int trayCell: Math.floor(cell * 0.6)
  readonly property int trayH: 5 * trayCell + 12
  readonly property int boardX: Math.floor((width - boardPx) / 2)
  readonly property int boardY: 60
  readonly property int trayY: boardY + boardPx + 16
  readonly property int slotW: Math.floor(boardPx / 3)
  readonly property int lift: 0
  readonly property var pieceColors: [Colors.primary, Colors.secondary, Colors.accent, Colors.dim]

  property var shapes: []
  property var board: []
  property var pieces: [null, null, null]
  property int score: 0
  property real shownScore: score
  readonly property int best: Math.max(BlocksState.best, score)
  property int startBest: 0
  property bool over: false
  readonly property bool newBest: over && score > startBest

  property int dragIdx: -1
  property real dragX: 0
  property real dragY: 0
  property int hoverGx: 0
  property int hoverGy: 0
  property bool hoverOk: false
  property int hoverKey: -1
  property var previewSet: []
  property var clearSet: []
  property var fx: []
  readonly property var dragPiece: dragIdx >= 0 ? pieces[dragIdx] : null

  Behavior on shownScore {
    NumberAnimation { duration: 250; easing.type: Easing.OutCubic }
  }

  function rect(w, h) {
    const c = []
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) c.push([x, y])
    return c
  }

  function buildShapes() {
    shapes = [
      [[0, 0]],
      rect(2, 1), rect(1, 2), rect(3, 1), rect(1, 3), rect(4, 1), rect(1, 4), rect(5, 1), rect(1, 5),
      rect(2, 2), rect(3, 3), rect(3, 2), rect(2, 3),
      [[0, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [0, 1]], [[1, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [1, 1]],
      [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]], [[2, 0], [2, 1], [2, 2], [1, 2], [0, 2]],
      [[0, 0], [1, 0], [2, 0], [0, 1], [0, 2]], [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]],
      [[0, 0], [1, 0], [2, 0], [1, 1]], [[1, 0], [0, 1], [1, 1], [2, 1]],
      [[1, 0], [2, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [1, 1], [2, 1]]
    ]
  }

  function fillRatio(b) {
    let n = 0
    for (let i = 0; i < b.length; i++) if (b[i] !== 0) n++
    return n / (size * size)
  }

  function shapeWeight(n, fill) {
    if (fill >= 0.7) return n <= 3 ? 4 : (n >= 6 ? 0.1 : 1)
    if (fill >= 0.5) return n <= 3 ? 2.5 : (n >= 6 ? 0.3 : 1)
    return n >= 6 ? 0.5 : 1
  }

  function randomPiece(fill) {
    const weights = shapes.map(s => shapeWeight(s.length, fill))
    let roll = Math.random() * weights.reduce((a, b) => a + b, 0)
    let idx = 0
    for (; idx < weights.length - 1; idx++) {
      roll -= weights[idx]
      if (roll <= 0) break
    }
    const cells = shapes[idx]
    let w = 0
    let h = 0
    cells.forEach(c => {
      w = Math.max(w, c[0] + 1)
      h = Math.max(h, c[1] + 1)
    })
    return { cells: cells, w: w, h: h, color: Math.floor(Math.random() * pieceColors.length) + 1 }
  }

  function fitsOn(b, p, gx, gy) {
    for (let i = 0; i < p.cells.length; i++) {
      const x = gx + p.cells[i][0]
      const y = gy + p.cells[i][1]
      if (x < 0 || x >= size || y < 0 || y >= size) return false
      if (b[y * size + x] !== 0) return false
    }
    return true
  }

  function fitsAt(p, gx, gy) {
    return fitsOn(board, p, gx, gy)
  }

  function canPlaceAnywhere(p) {
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++)
        if (fitsAt(p, x, y)) return true
    return false
  }

  // Board after placing p at (gx, gy) and clearing any full rows and columns.
  function applyPiece(b, p, gx, gy) {
    const nb = b.slice()
    p.cells.forEach(c => nb[(gy + c[1]) * size + gx + c[0]] = 1)
    const f = findFull(nb)
    f.rows.forEach(y => { for (let x = 0; x < size; x++) nb[y * size + x] = 0 })
    f.cols.forEach(x => { for (let y = 0; y < size; y++) nb[y * size + x] = 0 })
    return nb
  }

  // True when some order and placement lets every piece in ps go down.
  function solvable(b, ps) {
    if (ps.length === 0) return true
    for (let i = 0; i < ps.length; i++) {
      const rest = ps.filter((_, j) => j !== i)
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++)
          if (fitsOn(b, ps[i], x, y) && solvable(applyPiece(b, ps[i], x, y), rest)) return true
    }
    return false
  }

  // Weighted by how full the board is, and only dealt when all three pieces can be placed in some order.
  function newPieces() {
    const fill = fillRatio(board)
    let set = []
    for (let tries = 0; tries < 40; tries++) {
      set = [randomPiece(fill), randomPiece(fill), randomPiece(fill)]
      if (solvable(board, set)) break
    }
    if (!set.some(p => canPlaceAnywhere(p))) {
      for (let tries = 0; tries < 30; tries++) {
        set = [randomPiece(fill), randomPiece(fill), randomPiece(fill)]
        if (set.some(p => canPlaceAnywhere(p))) break
      }
    }
    pieces = set
  }

  // Rows and columns that would be full once piece p is placed at (gx, gy) on board b.
  function findFull(b) {
    const rows = []
    const cols = []
    for (let y = 0; y < size; y++) {
      let full = true
      for (let x = 0; x < size; x++) if (b[y * size + x] === 0) full = false
      if (full) rows.push(y)
    }
    for (let x = 0; x < size; x++) {
      let full = true
      for (let y = 0; y < size; y++) if (b[y * size + x] === 0) full = false
      if (full) cols.push(x)
    }
    return { rows: rows, cols: cols }
  }

  function sfx(name) {
    if (BlocksState.muted) return
    Quickshell.execDetached(["pw-play", Quickshell.shellPath("assets/sfx/" + name + ".wav")])
  }

  function clearDrag() {
    dragIdx = -1
    hoverOk = false
    hoverKey = -1
    previewSet = []
    clearSet = []
  }

  function newGame() {
    board = new Array(size * size).fill(0)
    score = 0
    startBest = BlocksState.best
    over = false
    fx = []
    clearDrag()
    newPieces()
    saveSnap()
  }

  function saveSnap() {
    BlocksState.snap = { board: board, pieces: pieces, score: score, over: over, startBest: startBest }
  }

  function restore(s) {
    board = s.board
    pieces = s.pieces
    score = s.score
    over = s.over
    startBest = s.startBest
  }

  // Keeps the dragged piece fully inside this page, so it never slides under the clip edge.
  function setDrag(mx, my) {
    const p = dragPiece
    if (!p) return
    const hw = p.w * cell / 2
    const hh = p.h * cell / 2
    dragX = Math.max(hw, Math.min(width - hw, mx))
    dragY = Math.max(hh + lift, Math.min(height - hh + lift, my))
  }

  function updateHover() {
    const p = dragPiece
    if (!p) return
    const tlx = dragX - boardX - 1 - p.w * cell / 2
    const tly = dragY - boardY - 1 - p.h * cell / 2 - lift
    const gx = Math.round(tlx / cell)
    const gy = Math.round(tly / cell)
    // Same piece over the same grid cell: nothing to recompute.
    const key = dragIdx * 100000 + (gx + 100) * 200 + (gy + 100)
    if (key === hoverKey) return
    hoverKey = key
    hoverGx = gx
    hoverGy = gy
    hoverOk = fitsAt(p, hoverGx, hoverGy)
    const set = []
    const clr = []
    if (hoverOk) {
      const b = board.slice()
      p.cells.forEach(c => {
        const i = (hoverGy + c[1]) * size + hoverGx + c[0]
        set[i] = true
        b[i] = p.color
      })
      const f = findFull(b)
      f.rows.forEach(y => { for (let x = 0; x < size; x++) clr[y * size + x] = true })
      f.cols.forEach(x => { for (let y = 0; y < size; y++) clr[y * size + x] = true })
    }
    previewSet = set
    clearSet = clr
  }

  function place(pi, gx, gy) {
    const p = pieces[pi]
    const b = board.slice()
    p.cells.forEach(c => b[(gy + c[1]) * size + gx + c[0]] = p.color)

    const f = findFull(b)
    const ghosts = []
    const wipe = i => {
      if (b[i] === 0) return
      ghosts.push({ x: i % size, y: Math.floor(i / size), color: b[i] })
      b[i] = 0
    }
    f.rows.forEach(y => { for (let x = 0; x < size; x++) wipe(y * size + x) })
    f.cols.forEach(x => { for (let y = 0; y < size; y++) wipe(y * size + x) })

    const n = f.rows.length + f.cols.length
    score += p.cells.length + n * n * 10
    board = b
    sfx(n > 0 ? "clear" : "place")

    if (ghosts.length > 0) {
      fx = ghosts
      fxTimer.restart()
    }

    const next = pieces.slice()
    next[pi] = null
    pieces = next
    if (pieces.every(q => q === null)) newPieces()

    if (!pieces.some(q => q !== null && canPlaceAnywhere(q))) {
      over = true
      sfx("over")
      BlocksState.submit(score)
    }
    saveSnap()
  }

  Component.onCompleted: {
    buildShapes()
    if (BlocksState.snap) restore(BlocksState.snap)
    else newGame()
  }

  // Leaving the tab drops any drag in progress and saves the best score.
  onShownChanged: if (!shown) {
    clearDrag()
    BlocksState.submit(score)
  }

  Timer {
    id: fxTimer

    interval: 250
    onTriggered: root.fx = []
  }

  MouseArea {
    anchors.fill: parent

    onPressed: mouse => {
      if (root.over) return
      for (let i = 0; i < 3; i++) {
        const sx = root.boardX + i * root.slotW
        if (root.pieces[i] && mouse.x >= sx && mouse.x < sx + root.slotW && mouse.y >= root.trayY && mouse.y < root.trayY + root.trayH) {
          root.dragIdx = i
          root.sfx("pick")
          root.setDrag(mouse.x, mouse.y)
          root.updateHover()
          return
        }
      }
    }

    onPositionChanged: mouse => {
      if (root.dragIdx < 0) return
      root.setDrag(mouse.x, mouse.y)
      root.updateHover()
    }

    onReleased: {
      if (root.dragIdx >= 0 && root.hoverOk) root.place(root.dragIdx, root.hoverGx, root.hoverGy)
      root.clearDrag()
    }

    onCanceled: root.clearDrag()
  }

  // Header: score, best, restart.
  Item {
    x: root.boardX
    y: 0
    width: root.boardPx
    height: 52

    Column {
      anchors.left: parent.left
      anchors.verticalCenter: parent.verticalCenter
      spacing: 2

      CText { font.pixelSize: 12; font.letterSpacing: 3; color: Colors.dim; text: "SCORE" }
      CText { font.pixelSize: 20; color: Colors.primary; text: Math.round(root.shownScore) }
    }

    Column {
      anchors.horizontalCenter: parent.horizontalCenter
      anchors.verticalCenter: parent.verticalCenter
      spacing: 2

      CText { anchors.horizontalCenter: parent.horizontalCenter; font.pixelSize: 12; font.letterSpacing: 3; color: Colors.dim; text: "BEST" }
      CText { anchors.horizontalCenter: parent.horizontalCenter; font.pixelSize: 20; text: root.best }
    }

    IconButton {
      anchors.right: restartBtn.left
      anchors.rightMargin: 8
      anchors.verticalCenter: parent.verticalCenter
      buttonSize: 32
      iconSize: 18
      animated: true
      icon: BlocksState.muted ? "audio-muted" : "audio"
      iconColor: BlocksState.muted ? Colors.dim : Colors.fg
      onClicked: BlocksState.toggleMute()
    }

    Rectangle {
      id: restartBtn

      anchors.right: parent.right
      anchors.verticalCenter: parent.verticalCenter
      width: 84
      height: 32
      color: "transparent"
      border.width: 1
      border.color: restartMouse.containsMouse ? Colors.muted : Colors.border

      Behavior on border.color {
        ColorAnimation { duration: 220; easing.type: Easing.OutCubic }
      }

      CText {
        anchors.centerIn: parent
        color: restartMouse.containsMouse ? Colors.primary : Colors.fg
        text: "Restart"

        Behavior on color {
          ColorAnimation { duration: 220; easing.type: Easing.OutCubic }
        }
      }

      MouseArea {
        id: restartMouse

        anchors.fill: parent
        hoverEnabled: true
        cursorShape: Qt.PointingHandCursor
        onClicked: {
          BlocksState.submit(root.score)
          root.newGame()
        }
      }
    }
  }

  // Board.
  Rectangle {
    x: root.boardX
    y: root.boardY
    width: root.boardPx
    height: root.boardPx
    color: Colors.bg
    border.width: 1
    border.color: Colors.border

    Repeater {
      model: root.size * root.size

      Item {
        id: boardCell

        required property int index

        readonly property int v: root.board[index] ?? 0
        readonly property bool preview: root.previewSet[index] === true
        readonly property bool willClear: root.clearSet[index] === true

        x: 1 + (index % root.size) * root.cell
        y: 1 + Math.floor(index / root.size) * root.cell
        width: root.cell
        height: root.cell

        onVChanged: if (v > 0) pop.restart()

        Rectangle {
          id: fill

          anchors.fill: parent
          anchors.margins: 1
          color: boardCell.v > 0 ? root.pieceColors[boardCell.v - 1] : (boardCell.preview && root.dragPiece ? Qt.alpha(root.pieceColors[root.dragPiece.color - 1], 0.45) : Colors.surface)
          border.width: boardCell.willClear ? 1 : 0
          border.color: Colors.fg
        }

        NumberAnimation {
          id: pop

          target: fill
          property: "scale"
          from: 0.85
          to: 1
          duration: 120
          easing.type: Easing.OutCubic
        }
      }
    }

    // Cleared cells fade out where they were.
    Repeater {
      model: root.fx

      Rectangle {
        id: ghost

        required property var modelData

        x: 1 + modelData.x * root.cell + 1
        y: 1 + modelData.y * root.cell + 1
        width: root.cell - 2
        height: root.cell - 2
        color: root.pieceColors[modelData.color - 1]

        NumberAnimation on opacity {
          from: 1
          to: 0
          duration: 220
          easing.type: Easing.OutCubic
        }
      }
    }

    Rectangle {
      anchors.fill: parent
      color: Qt.rgba(0, 0, 0, 0.85)
      opacity: root.over ? 1 : 0
      visible: opacity > 0

      Behavior on opacity {
        NumberAnimation { duration: 200; easing.type: Easing.OutCubic }
      }

      Column {
        anchors.centerIn: parent
        spacing: 6

        CText {
          anchors.horizontalCenter: parent.horizontalCenter
          font.pixelSize: 14
          font.bold: true
          font.letterSpacing: 3
          text: "NO MOVES LEFT"
        }

        CText {
          anchors.horizontalCenter: parent.horizontalCenter
          font.pixelSize: 12
          color: root.newBest ? Colors.primary : Colors.dim
          text: root.newBest ? "new best " + root.score : "score " + root.score
        }
      }
    }
  }

  // Tray: three pieces to drag onto the board.
  Repeater {
    model: 3

    Item {
      id: slot

      required property int index

      readonly property var piece: root.pieces[index]
      readonly property real tc: piece ? Math.max(4, Math.min(root.trayCell, Math.floor((width - 12) / piece.w), Math.floor((height - 12) / piece.h))) : root.trayCell

      x: root.boardX + index * root.slotW
      y: root.trayY
      width: root.slotW
      height: root.trayH

      onPieceChanged: if (piece) appear.restart()

      Item {
        id: holder

        visible: slot.piece !== null
        opacity: root.dragIdx === slot.index ? 0.25 : 1
        x: slot.piece ? Math.floor((slot.width - slot.piece.w * slot.tc) / 2) : 0
        y: slot.piece ? Math.floor((slot.height - slot.piece.h * slot.tc) / 2) : 0
        width: slot.piece ? slot.piece.w * slot.tc : 0
        height: slot.piece ? slot.piece.h * slot.tc : 0

        Behavior on opacity {
          NumberAnimation { duration: 120 }
        }

        Repeater {
          model: slot.piece ? slot.piece.cells : []

          Rectangle {
            required property var modelData

            x: modelData[0] * slot.tc + 1
            y: modelData[1] * slot.tc + 1
            width: slot.tc - 2
            height: slot.tc - 2
            color: root.pieceColors[slot.piece.color - 1]
          }
        }
      }

      NumberAnimation {
        id: appear

        target: holder
        property: "opacity"
        from: 0
        to: 1
        duration: 160
        easing.type: Easing.OutCubic
      }
    }
  }

  // Piece following the pointer, centered on it. Drawn at board cell size so it matches where it lands.
  Item {
    visible: root.dragPiece !== null
    z: 10
    opacity: root.hoverOk ? 1 : 0.6
    width: root.dragPiece ? root.dragPiece.w * root.cell : 0
    height: root.dragPiece ? root.dragPiece.h * root.cell : 0
    x: root.dragPiece ? root.dragX - width / 2 : 0
    y: root.dragPiece ? root.dragY - height / 2 - root.lift : 0

    Behavior on opacity {
      NumberAnimation { duration: 100 }
    }

    Repeater {
      model: root.dragPiece ? root.dragPiece.cells : []

      Rectangle {
        required property var modelData

        x: modelData[0] * root.cell + 1
        y: modelData[1] * root.cell + 1
        width: root.cell - 2
        height: root.cell - 2
        color: root.pieceColors[root.dragPiece.color - 1]
      }
    }
  }
}
