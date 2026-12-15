import SwiftUI
import WidgetKit

struct DdayEntry: TimelineEntry {
  let date: Date
  let day: WidgetDday?
}

struct DdayProvider: TimelineProvider {
  func placeholder(in context: Context) -> DdayEntry {
    let sample = WidgetDday(id: "00000000-0000-0000-0000-000000000000", name: "제주 여행", date: "2027-01-01")
    return DdayEntry(date: Date(), day: sample)
  }

  func getSnapshot(in context: Context, completion: @escaping (DdayEntry) -> Void) {
    completion(context.isPreview ? placeholder(in: context) : DdayEntry(date: Date(), day: .load()))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<DdayEntry>) -> Void) {
    let day = WidgetDday.load()
    let dates = day == nil ? [Date()] : WidgetDday.timelineDates(from: Date())
    let entries = dates.map { DdayEntry(date: $0, day: day) }
    completion(Timeline(entries: entries, policy: day == nil ? .never : .atEnd))
  }
}

private struct EntryView: View {
  @Environment(\.widgetFamily) private var family
  let entry: DdayEntry

  var body: some View {
    let content = DdayWidgetView(day: entry.day, date: entry.date, family: family)
    if #available(iOS 17, *) {
      content.containerBackground(for: .widget) { Color.tringGreen }
    } else {
      content.background(Color.tringGreen)
    }
  }
}

@main
struct DdayWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: WidgetDday.kind, provider: DdayProvider()) { entry in
      EntryView(entry: entry)
    }
    .configurationDisplayName("트링 디데이")
    .description("트링에서 선택한 디데이 하나를 나이테와 함께 보여 줍니다.")
    .supportedFamilies([.systemSmall, .accessoryRectangular, .accessoryCircular])
    .contentMarginsDisabled()
  }
}
