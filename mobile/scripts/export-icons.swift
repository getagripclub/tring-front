// macOS + cwebp. Run from mobile/ with pnpm icons:export.
import AppKit
import Foundation
import ImageIO

let ios = "ios/app/Images.xcassets"
let android = "android/app/src/main/res"
let sRGB = CGColorSpace(name: CGColorSpace.sRGB)!
// One alpha mask keeps the splash, launcher and notification silhouettes identical.
let symbol = NSImage(contentsOfFile: "assets/notification-icon.svg")!
    .cgImage(forProposedRect: nil, context: nil, hints: nil)!

precondition(symbol.width == symbol.height && symbol.width >= 1024)

enum Style { case appStore, playStore, round, adaptive, transparent, notificationPreview }

func export(_ path: String, _ pixels: Int, _ style: Style, monochrome: Bool = false) throws {
    let bounds = CGRect(x: 0, y: 0, width: pixels, height: pixels)
    let alpha: CGImageAlphaInfo = style == .appStore ? .noneSkipLast : .premultipliedLast
    let context = CGContext(data: nil, width: pixels, height: pixels, bitsPerComponent: 8,
                            bytesPerRow: 0, space: sRGB, bitmapInfo: alpha.rawValue)!
    context.interpolationQuality = .high
    if style == .round {
        context.addEllipse(in: bounds)
        context.clip()
    }
    if style != .transparent && style != .adaptive {
        context.setFillColor(red: 0, green: 93/255, blue: 82/255, alpha: 1)
        context.fill(bounds)
    }

    // Keep the visible foreground inside Android's central 66 dp circle on a 108 dp layer.
    let scale: CGFloat = switch style {
    case .adaptive: 0.56
    case .transparent: 1
    case .notificationPreview: 0.75
    default: 0.76
    }
    let inset = bounds.width * (1 - scale) / 2
    context.clip(to: bounds.insetBy(dx: inset, dy: inset), mask: symbol)
    if monochrome {
        context.setFillColor(gray: 1, alpha: 1)
    } else {
        context.setFillColor(red: 223/255, green: 244/255, blue: 220/255, alpha: 1)
    }
    context.fill(bounds)

    let png = NSMutableData()
    let destination = CGImageDestinationCreateWithData(png, "public.png" as CFString, 1, nil)!
    CGImageDestinationAddImage(destination, context.makeImage()!, nil)
    precondition(CGImageDestinationFinalize(destination))
    let url = URL(fileURLWithPath: path)
    try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    if path.hasSuffix(".webp") {
        let pipe = Pipe()
        let encoder = Process()
        encoder.executableURL = URL(fileURLWithPath: "/usr/bin/env")
        encoder.arguments = ["cwebp", "-quiet", "-lossless", "-o", path, "--", "-"]
        encoder.standardInput = pipe
        try encoder.run()
        try pipe.fileHandleForWriting.write(contentsOf: png as Data)
        try pipe.fileHandleForWriting.close()
        encoder.waitUntilExit()
        precondition(encoder.terminationStatus == 0, "cwebp failed for \(path)")
    } else {
        try (png as Data).write(to: url)
    }
}

try export("assets/splash-icon.png", 1024, .transparent)
try export("assets/icon.png", 1024, .appStore)
try export("\(ios)/AppIcon.appiconset/App-Icon-1024x1024@1x.png", 1024, .appStore)
try export("assets/google-play.png", 512, .playStore)
try export("assets/adaptive-icon.png", 1024, .adaptive)
try export("\(android)/drawable-xxxhdpi/ic_launcher_foreground.png", 432, .adaptive)
try export("assets/notification-icon.png", 96, .transparent, monochrome: true)
try export("assets/notification-preview.png", 128, .notificationPreview, monochrome: true)
try export("assets/monochrome-icon.png", 432, .adaptive, monochrome: true)
try export("\(android)/drawable-xxxhdpi/ic_launcher_monochrome.png", 432, .adaptive, monochrome: true)
for scale in 1...3 {
    try export("\(ios)/SplashScreen.imageset/logo@\(scale)x.png", 112 * scale, .transparent)
}
for (density, size) in [("mdpi", 48), ("hdpi", 72), ("xhdpi", 96), ("xxhdpi", 144), ("xxxhdpi", 192)] {
    try export("\(android)/mipmap-\(density)/ic_launcher.webp", size, .appStore)
    try export("\(android)/mipmap-\(density)/ic_launcher_round.webp", size, .round)
    try export("\(android)/drawable-\(density)/splashscreen_logo.png", 112 * size / 48, .transparent)
}
