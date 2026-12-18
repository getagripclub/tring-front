import SwiftUI
import WidgetKit

extension Color {
  static let tringGreen = Color(red: 0, green: 93 / 255, blue: 82 / 255)
  fileprivate static let tringMint = Color(red: 223 / 255, green: 244 / 255, blue: 220 / 255)
  fileprivate static let cream = Color(red: 1, green: 250 / 255, blue: 241 / 255)
  fileprivate static let ink = Color(red: 18 / 255, green: 59 / 255, blue: 52 / 255)
}

struct DdayWidgetView: View {
  let day: WidgetDday?
  let date: Date
  let family: WidgetFamily
  @Environment(\.widgetRenderingMode) private var renderingMode

  private var fullColor: Bool {
    renderingMode == .fullColor && family == .systemSmall
  }
  private var count: String { day?.label(on: date) ?? "+" }
  private var title: String { day?.name ?? "디데이 선택" }
  private var spokenLabel: String {
    guard let day else { return "트링에서 디데이를 선택해 주세요" }
    let dateText = day.date.replacingOccurrences(of: "-", with: ". ")
    return "\(title), \(count), 기준일 \(dateText)"
  }

  var body: some View {
    layout
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .dynamicTypeSize(...DynamicTypeSize.accessibility2)
      .foregroundStyle(fullColor ? Color.cream : .primary)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(spokenLabel)
      .privacySensitive(day != nil)
      .widgetURL(day?.url ?? URL(string: "tring-dev:///"))
  }

  @ViewBuilder private var layout: some View {
    switch family {
    case .accessoryCircular:
      rings()
    case .accessoryRectangular:
      HStack(spacing: 7) {
        rings(showNumber: false).frame(width: 38)
        VStack(alignment: .leading, spacing: 0) {
          Text(count).font(.title3.bold()).monospacedDigit().minimumScaleFactor(0.3)
          Text(title).font(.caption.weight(.medium)).minimumScaleFactor(0.7)
        }
        .lineLimit(1)
        Spacer(minLength: 0)
      }
    case .systemSmall:
      VStack(spacing: 3) {
        rings()
        Text(title)
          .font(.subheadline.bold())
          .lineLimit(1)
          .minimumScaleFactor(0.8)
          .layoutPriority(1)
      }
      .padding(.horizontal, 12)
      .padding(.top, 10)
      .padding(.bottom, 15)
    default:
      EmptyView()
    }
  }

  private func rings(showNumber: Bool = true) -> some View {
    GeometryReader { geometry in
      let width = min(geometry.size.width, geometry.size.height * 240 / 224)
      let stroke = max(1.25, width * 4.05 / 240)
      let line = fullColor ? Color.tringGreen : .primary
      ZStack {
        if fullColor { TreeRing.outer.fill(Color.tringMint) }
        TreeRing.outer.stroke(line, lineWidth: stroke).scaleEffect(0.9)
        TreeRing.inner.stroke(line.opacity(0.76), lineWidth: stroke * 0.94)
        if showNumber {
          Text(count)
            .font(.system(size: width * 0.225, weight: .heavy, design: .rounded))
            .monospacedDigit()
            .lineLimit(1)
            .minimumScaleFactor(0.3)
            .foregroundStyle(fullColor ? Color.ink : .primary)
            .frame(width: width * 0.55)
        }
      }
      .frame(width: width, height: width * 224 / 240)
      .position(x: geometry.size.width / 2, y: geometry.size.height / 2)
    }
  }
}

// Cubic curves from web/src/assets/illustrations/tree-rings.svg, in its 240 × 224 viewBox.
private enum TreeRing: Shape {
  case outer, inner

  func path(in rect: CGRect) -> Path {
    var path = Path()
    func curve(_ x1: CGFloat, _ y1: CGFloat, _ x2: CGFloat, _ y2: CGFloat, _ x: CGFloat, _ y: CGFloat) {
      path.addCurve(to: CGPoint(x: x, y: y), control1: CGPoint(x: x1, y: y1), control2: CGPoint(x: x2, y: y2))
    }
    switch self {
    case .outer:
      path.move(to: CGPoint(x: 109, y: 8))
      curve(134, 4, 145, 13, 164, 20)
      curve(183, 27, 197, 28, 208, 49)
      curve(219, 70, 216, 77, 225, 98)
      curve(234, 119, 227, 141, 215, 160)
      curve(203, 179, 196, 180, 177, 192)
      curve(158, 204, 151, 215, 125, 216)
      curve(99, 217, 94, 214, 74, 205)
      curve(54, 196, 40, 198, 26, 177)
      curve(12, 156, 18, 145, 11, 122)
      curve(4, 99, 15, 84, 22, 64)
      curve(29, 44, 39, 36, 59, 27)
      curve(79, 18, 84, 12, 109, 8)
    case .inner:
      path.move(to: CGPoint(x: 109, y: 45))
      curve(129, 42, 138, 49, 151, 53)
      curve(164, 57, 177, 61, 184, 76)
      curve(191, 91, 188, 93, 193, 107)
      curve(198, 121, 194, 139, 183, 152)
      curve(172, 165, 165, 161, 152, 172)
      curve(139, 183, 123, 185, 106, 182)
      curve(89, 179, 82, 175, 67, 169)
      curve(52, 163, 52, 148, 48, 134)
      curve(44, 120, 44, 113, 49, 97)
      curve(54, 81, 49, 74, 62, 64)
      curve(75, 54, 86, 50, 109, 45)
    }
    path.closeSubpath()
    return path.applying(CGAffineTransform(scaleX: rect.width / 240, y: rect.height / 224))
  }
}
