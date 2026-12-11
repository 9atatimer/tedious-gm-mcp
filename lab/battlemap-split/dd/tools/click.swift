import CoreGraphics
import Foundation
// click X Y  (global screen points); puts the pointer back where it was.
let x = Double(CommandLine.arguments[1])!, y = Double(CommandLine.arguments[2])!
let p = CGPoint(x: x, y: y)
let home = CGEvent(source: nil)?.location ?? p
let src = CGEventSource(stateID: .hidSystemState)
func post(_ t: CGEventType, _ at: CGPoint) {
    CGEvent(mouseEventSource: src, mouseType: t, mouseCursorPosition: at, mouseButton: .left)?.post(tap: .cghidEventTap)
}
post(.mouseMoved, p); usleep(60000)
post(.leftMouseDown, p); usleep(50000)
post(.leftMouseUp, p); usleep(60000)
post(.mouseMoved, home)
