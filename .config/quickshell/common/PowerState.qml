pragma Singleton
pragma ComponentBehavior: Bound

import Quickshell

Singleton {
  property bool open: false
  property real anchorX: 0
  property real anchorY: 0
  // Name of the monitor whose panel opened the menu.
  property string screen: ""

  function isOn(name) {
    return open && screen === name
  }

  function show(x, y, name) {
    screen = name ?? ""
    anchorX = x
    anchorY = y
    open = true
  }
}
