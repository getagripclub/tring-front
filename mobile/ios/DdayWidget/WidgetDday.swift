import Foundation

// This is the complete payload shared with the widget. Account and session data stay in the app.
struct WidgetDday: Codable, Equatable {
  static let kind = "DdayWidget"
  static var file: URL? {
    FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.club.getagrip.tring")?
      .appendingPathComponent("widget-dday.json")
  }

  let id: String
  let name: String
  let date: String

  private static let seoul: Calendar = {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = TimeZone(identifier: "Asia/Seoul")!
    return calendar
  }()

  init?(id: String, name: String, date: String) {
    let name = name.trimmingCharacters(in: .whitespacesAndNewlines)
    guard UUID(uuidString: id) != nil, !name.isEmpty, name.utf16.count <= 100,
          date.range(of: #"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"#, options: .regularExpression) != nil,
          date.utf8.count == 10 else { return nil }
    self.id = id
    self.name = name
    self.date = date
    guard target.year != 0, target.isValidDate(in: Self.seoul) else { return nil }
  }

  init(from decoder: Decoder) throws {
    let fields = try decoder.container(keyedBy: CodingKeys.self)
    guard let day = try Self(id: fields.decode(String.self, forKey: .id),
                             name: fields.decode(String.self, forKey: .name),
                             date: fields.decode(String.self, forKey: .date)) else {
      throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: "Invalid D-day"))
    }
    self = day
  }

  static func load() -> Self? {
    guard let file, let data = try? Data(contentsOf: file) else { return nil }
    return try? JSONDecoder().decode(Self.self, from: data)
  }

  var url: URL? { URL(string: "tring-dev:///ddays/\(id)") }

  private var target: DateComponents {
    let parts = date.split(separator: "-").compactMap { Int($0) }
    return DateComponents(year: parts[0], month: parts[1], day: parts[2])
  }

  func label(on now: Date) -> String {
    let today = Self.seoul.dateComponents([.year, .month, .day], from: now)
    let days = Self.seoul.dateComponents([.day], from: today, to: target).day!
    if days == 0 { return "D-Day" }
    return days > 0 ? "D−\(days)" : "D+\(-days)"
  }

  static func timelineDates(from now: Date) -> [Date] {
    let today = seoul.startOfDay(for: now)
    return [now] + (1...7).compactMap { seoul.date(byAdding: .day, value: $0, to: today) }
  }
}
