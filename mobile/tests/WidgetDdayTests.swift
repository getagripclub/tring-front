import Foundation

// Run on macOS with the widget's Foundation model, without an app or a signed App Group.
@main
struct WidgetDdayTests {
  static func main() throws {
    let id = "6f1b1c3e-8a0d-4e2a-9c3b-1d2e3f4a5b6c"
    let formatter = ISO8601DateFormatter()
    func instant(_ text: String) -> Date { formatter.date(from: text)! }
    let day = WidgetDday(id: id, name: " 제주 여행 ", date: "2027-01-01")!
    precondition(day.name == "제주 여행")
    precondition(day.url?.absoluteString == "tring-dev:///ddays/\(id)")
    let now = instant("2026-12-31T14:59:59Z")
    let timeline = WidgetDday.timelineDates(from: now)
    precondition(timeline.first == now && timeline.count >= 3)
    precondition(timeline[1] == instant("2026-12-31T15:00:00Z"))
    precondition(zip(timeline.dropFirst(), timeline.dropFirst(2)).allSatisfy { $1.timeIntervalSince($0) == 86400 })
    precondition(timeline.prefix(3).map(day.label(on:)) == ["D−1", "D-Day", "D+1"])
    precondition(WidgetDday.timelineDates(from: timeline[1])[1] == timeline[2])
    let leap = WidgetDday(id: id, name: "윤년", date: "2028-02-29")!
    precondition(leap.label(on: instant("2028-02-27T15:00:00Z")) == "D−1")
    precondition(leap.label(on: instant("2028-02-29T15:00:00Z")) == "D+1")

    let data = try JSONEncoder().encode(day)
    let fields = try JSONDecoder().decode([String: String].self, from: data)
    precondition(fields == ["id": id, "name": day.name, "date": day.date])
    let copy = try JSONDecoder().decode(WidgetDday.self, from: data)
    precondition(copy == day)
    for (key, value) in [("id", "../other"), ("name", "  "), ("name", String(repeating: "가", count: 101)),
                         ("date", "0000-01-01"), ("date", "2027-02-29"), ("date", "2027-13-01"),
                         ("date", "2026-01-01\n"), ("date", "2027-1-01")] {
      var invalid = fields
      invalid[key] = value
      let payload = try JSONEncoder().encode(invalid)
      precondition((try? JSONDecoder().decode(WidgetDday.self, from: payload)) == nil, key + " " + value)
    }
    print("WidgetDday tests passed (\(TimeZone.current.identifier))")
  }
}
