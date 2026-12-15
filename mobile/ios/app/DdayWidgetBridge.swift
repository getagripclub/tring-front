import Foundation
import React
import WidgetKit

@objc(DdayWidgetBridge)
final class DdayWidgetBridge: NSObject {
  @objc static func requiresMainQueueSetup() -> Bool { false }

  @objc func apply(_ action: String, owner: String, item: NSDictionary,
                   resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    guard let file = WidgetDday.file else {
      reject("widget_unavailable", "Widget container unavailable", nil)
      return
    }

    do {
      // React Native serializes calls on this module's queue. Never return another account's selection.
      let preferences = UserDefaults.standard
      let key = "tring.widget.owner"
      if owner.isEmpty || preferences.string(forKey: key) != owner {
        if FileManager.default.fileExists(atPath: file.path) {
          try FileManager.default.removeItem(at: file)
          WidgetCenter.shared.reloadTimelines(ofKind: WidgetDday.kind)
        }
        preferences.set(owner, forKey: key)
      }

      let current = WidgetDday.load()
      let id = item["id"] as? String
      if owner.isEmpty || action == "read" || (action != "select" && id != current?.id) {
        resolve(current?.id)
        return
      }

      if action == "remove", current != nil {
        try FileManager.default.removeItem(at: file)
        WidgetCenter.shared.reloadTimelines(ofKind: WidgetDday.kind)
        resolve(nil)
      } else if (action == "select" || action == "update"), let id,
                let name = item["name"] as? String, let date = item["date"] as? String,
                let next = WidgetDday(id: id, name: name, date: date) {
        if next != current {
          try JSONEncoder().encode(next).write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
          WidgetCenter.shared.reloadTimelines(ofKind: WidgetDday.kind)
        }
        resolve(next.id)
      } else {
        reject("widget_invalid", "Invalid widget selection", nil)
      }
    } catch {
      reject("widget_storage", "Cannot update widget", nil)
    }
  }
}
