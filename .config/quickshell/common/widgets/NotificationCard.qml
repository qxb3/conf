import QtQuick
import QtQuick.Layouts
import Quickshell
import Quickshell.Widgets

import "../../common"
import "../../common/widgets"

// Shared notification row: image on the left, app name and summary, and a two-line body.
// The close button sits in the top-right corner. `scaled` multiplies every size in the card.
// When the sender provides no image, the app's icon is shown instead (see iconSource below).
Rectangle {
  id: root

  required property var notification

  property real scaled: 1.0
  property int imageSize: 72
  property int textLeftMargin: 4

  signal closeRequested()

  // Set by the image below when its source fails to load, so a dead image path falls back to the icon.
  property bool imageFailed: false

  onNotificationChanged: imageFailed = false

  // The sender supplied an image (and it actually loads). Otherwise fall back to the app icon.
  readonly property bool hasImage: !!notification.image && !imageFailed

  // App icon for notifications without an image: the sender's appIcon, then the icon of the
  // desktop entry named by desktopEntry / appName. Empty when nothing resolves.
  readonly property string iconSource: hasImage ? "" : resolveAppIcon()

  // Theme lookup for a name or path; iconPath with check=true returns "" when there is no such icon.
  function iconFile(raw) {
    if (!raw) return ""
    const name = raw.indexOf("file://") === 0 ? raw.slice(7) : raw
    return Quickshell.iconPath(name, true)
  }

  function entryIcon(idOrName) {
    if (!idOrName) return ""
    const entry = DesktopEntries.byId(idOrName) || DesktopEntries.heuristicLookup(idOrName)
    return entry ? iconFile(entry.icon) : ""
  }

  function resolveAppIcon() {
    // DesktopEntries loads asynchronously; touching it makes this binding re-run once entries arrive.
    const appCount = DesktopEntries.applications.values.length
    const n = notification || {}

    let source = iconFile(n.appIcon) || entryIcon(n.appIcon)
      || entryIcon(n.desktopEntry)
      || iconFile(n.desktopEntry) || iconFile((n.desktopEntry || "").replace(/\.desktop$/i, ""))
      || entryIcon(n.appName) || iconFile((n.appName || "").toLowerCase())
    return source
  }

  implicitHeight: row.implicitHeight
  color: Colors.bg
  border.width: 1
  border.color: Colors.border

  RowLayout {
    id: row

    anchors.left: parent.left
    anchors.right: parent.right
    anchors.top: parent.top
    spacing: 0

    Rectangle {
      Layout.preferredWidth: root.imageSize * root.scaled
      Layout.preferredHeight: root.imageSize * root.scaled
      Layout.maximumWidth: root.imageSize * root.scaled
      Layout.maximumHeight: root.imageSize * root.scaled
      Layout.margins: 8 * root.scaled
      Layout.alignment: Qt.AlignVCenter
      clip: true
      color: "transparent"
      border.width: 1
      border.color: Colors.border

      // Sender-provided image (album art, image-path, ...): fills the box.
      Image {
        id: imageItem

        anchors.fill: parent
        visible: root.hasImage
        source: root.notification.image || ""
        fillMode: Image.PreserveAspectCrop
        asynchronous: true
        sourceSize: Qt.size(144 * root.scaled, 144 * root.scaled)
        onStatusChanged: root.imageFailed = status === Image.Error
      }

      // No image: the app icon, inset so it does not touch the border.
      IconImage {
        anchors.centerIn: parent
        width: parent.width * 0.68
        height: parent.height * 0.68
        visible: !root.hasImage && root.iconSource !== ""
        source: root.iconSource
        asynchronous: true
      }

      // Neither image nor app icon: placeholder art.
      Image {
        anchors.fill: parent
        visible: !root.hasImage && root.iconSource === ""
        source: Qt.resolvedUrl("../../assets/art/default.svg")
        fillMode: Image.PreserveAspectCrop
        asynchronous: true
        sourceSize: Qt.size(144 * root.scaled, 144 * root.scaled)
      }
    }

    ColumnLayout {
      Layout.fillWidth: true
      Layout.preferredWidth: 0
      Layout.minimumWidth: 0
      Layout.margins: 8 * root.scaled
      Layout.rightMargin: 32 * root.scaled
      Layout.leftMargin: root.textLeftMargin * root.scaled
      spacing: 2 * root.scaled

      CText {
        Layout.fillWidth: true
        font.pixelSize: 12 * root.scaled
        color: Colors.dim
        elide: Text.ElideRight
        text: root.notification.appName
      }

      CText {
        Layout.fillWidth: true
        font.pixelSize: 14 * root.scaled
        font.bold: true
        elide: Text.ElideRight
        text: root.notification.summary
      }

      Item {
        Layout.fillWidth: true
        implicitHeight: bodyText.implicitHeight

        CText {
          id: bodyText

          width: parent.width
          font.pixelSize: 12 * root.scaled
          color: Colors.dim
          wrapMode: Text.WrapAnywhere
          maximumLineCount: 2
          elide: Text.ElideRight
          text: root.notification.body
        }
      }
    }
  }

  IconButton {
    anchors.top: parent.top
    anchors.topMargin: 4 * root.scaled
    anchors.right: parent.right
    anchors.rightMargin: 4 * root.scaled
    flat: true
    animated: true
    buttonSize: 24 * root.scaled
    iconSize: 14 * root.scaled
    icon: "close"
    onClicked: root.closeRequested()
  }
}
