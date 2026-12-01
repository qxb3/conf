pragma Singleton
pragma ComponentBehavior: Bound

import QtQuick
import Quickshell
import Quickshell.Io

Singleton {
  id: root

  // Shared by every monitor's game and saved to disk, so it survives a reload.
  property int best: 0

  // Sound off, saved to disk with the best score.
  property bool muted: false

  function toggleMute() {
    muted = !muted
    save()
  }

  // In-memory snapshot of the running game, so the game can be unloaded when its tab is closed and restored on open.
  property var snap: null

  function submit(score) {
    if (score <= best) return
    best = score
    save()
  }

  function save() {
    saved.best = best
    saved.muted = muted
    store.writeAdapter()
  }

  Process {
    running: true
    command: ["mkdir", "-p", Quickshell.env("HOME") + "/.local/state/quickshell"]
  }

  FileView {
    id: store

    path: Quickshell.env("HOME") + "/.local/state/quickshell/blocks.json"
    atomicWrites: true

    onLoaded: {
      root.best = Math.max(root.best, saved.best)
      root.muted = saved.muted
    }

    JsonAdapter {
      id: saved

      property int best: 0
      property bool muted: false
    }
  }
}
