import Quickshell
import Quickshell.Io

import QtQuick

import "../../common"
import "../../common/widgets"

Item {
  id: root

  property var wallpapers: []

  // .wvid path -> first-frame thumbnail path, filled in by wvid-thumb.py below.
  property var thumbs: ({})

  // Built-in welp transitions, picked at random on every click.
  readonly property var transitions: ["fade", "wipe", "slide", "circle", "dissolve", "ripple", "zoom", "blinds"]

  function isWvid(path) {
    return /\.wvid$/i.test(path)
  }

  // Lists the wallpaper folder once when the tab is created, keeping only image
  // files plus .wvid loops (setting those needs no special casing: welp plays them).
  Process {
    running: true
    command: ["sh", "-c", "find -L ~/.config/wallpapers/ -maxdepth 1 -type f | sort"]

    stdout: StdioCollector {
      onStreamFinished: {
        root.wallpapers = text.split("\n").filter(s => /\.(png|jpe?g|webp|gif|wvid)$/i.test(s))

        // QML Image cannot decode .wvid, so extract frame 0 of each loop to a
        // cached PNG first (wvid-thumb.py skips thumbnails newer than their source).
        const wvids = root.wallpapers.filter(p => root.isWvid(p))
        if (wvids.length === 0) return
        thumbProc.command = ["python3", Quickshell.shellPath("windows/bar/wvid-thumb.py"), Quickshell.env("HOME") + "/.cache/welp/thumbs", ...wvids]
        thumbProc.running = true
      }
    }
  }

  Process {
    id: thumbProc

    stdout: StdioCollector {
      onStreamFinished: {
        const map = {}
        for (const line of text.split("\n")) {
          const parts = line.split("\t")
          if (parts.length === 2) map[parts[0]] = parts[1]
        }
        if (Object.keys(map).length > 0) root.thumbs = map
      }
    }
  }

  CText {
    anchors.centerIn: parent
    visible: root.wallpapers.length === 0
    font.pixelSize: 14
    color: Colors.dim
    text: "No wallpapers in ~/.config/wallpapers"
  }

  GridView {
    id: grid

    anchors.fill: parent
    clip: true
    cellWidth: width
    cellHeight: Math.floor(cellWidth * 0.3)
    model: root.wallpapers
    boundsBehavior: Flickable.StopAtBounds

    delegate: Item {
      required property var modelData

      width: grid.cellWidth
      height: grid.cellHeight

      Rectangle {
        anchors.fill: parent
        anchors.margins: 4
        color: Colors.surface
        clip: true
        border.width: 1
        border.color: mouse.containsMouse ? Colors.primary : Colors.border

        // Decoded at thumbnail size and cropped to fill, so large wallpapers stay cheap to draw.
        // .wvid cells show their cached first-frame PNG instead of the loop itself.
        Image {
          anchors.fill: parent
          anchors.margins: 1
          source: root.isWvid(modelData) ? (root.thumbs[modelData] ? "file://" + root.thumbs[modelData] : "") : "file://" + modelData
          fillMode: Image.PreserveAspectCrop
          asynchronous: true
          sourceSize: Qt.size(320, 200)
        }

        MouseArea {
          id: mouse

          anchors.fill: parent
          hoverEnabled: true
          cursorShape: Qt.PointingHandCursor
          onClicked: {
            BarState.expanded = false
            const transition = root.transitions[Math.floor(Math.random() * root.transitions.length)]

            // The login script restores this, since the welp daemon keeps no state.
            Quickshell.execDetached(["sh", "-c", "mkdir -p \"$HOME/.cache/welp\" && printf %s \"$1\" > \"$HOME/.cache/welp/last-wallpaper\"", "sh", modelData])

            // One call covers every output; a random origin only matters for the
            // radial transitions (circle, ripple) and a random direction only
            // for the directional ones (wipe, slide, blinds), the rest ignore both.
            Quickshell.execDetached(["welp", "set", modelData, "--transition", transition, "--origin", "random", "--direction", "random", "--duration", 2000])
          }
        }
      }
    }
  }
}
