// Renders the brand SVGs in assets/brand/ to the PNGs app.json and the store listings use.
// macOS only (AppKit's built-in SVG support). Run from the project root:
//   swift scripts/render-brand.swift
import AppKit

let jobs: [(svg: String, png: String, size: Int, opaque: Bool)] = [
  ("icon", "icon", 1024, true),
  ("adaptive-foreground", "android-icon-foreground", 512, false),
  ("adaptive-background", "android-icon-background", 512, true),
  ("adaptive-monochrome", "android-icon-monochrome", 432, false),
  ("splash", "splash-icon", 1024, false),
  ("favicon", "favicon", 48, false),
  ("logo", "logo", 256, false),
  // Store listing icons. Paths are relative to assets/.
  ("icon", "../docs/promotion/ios/app-icon/AppStore-icon-1024", 1024, true),
  ("icon", "../docs/promotion/android/app-icon/PlayStore-icon-512", 512, true),
]

for job in jobs {
  let src = URL(fileURLWithPath: "assets/brand/\(job.svg).svg")
  guard let image = NSImage(contentsOf: src) else { fatalError("Could not read \(src.path)") }
  let w = job.size
  let h = Int((Double(w) * image.size.height / image.size.width).rounded())
  var rect = NSRect(x: 0, y: 0, width: w, height: h)
  guard let cg = image.cgImage(forProposedRect: &rect, context: nil, hints: nil) else { fatalError("Could not render \(src.path)") }
  // Opaque files (the iOS / store icons) must have no alpha channel at all.
  let info = job.opaque ? CGImageAlphaInfo.noneSkipLast.rawValue : CGImageAlphaInfo.premultipliedLast.rawValue
  let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0,
                      space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: info)!
  ctx.interpolationQuality = .high
  ctx.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
  let out = URL(fileURLWithPath: "assets/\(job.png).png")
  let dest = CGImageDestinationCreateWithURL(out as CFURL, "public.png" as CFString, 1, nil)!
  CGImageDestinationAddImage(dest, ctx.makeImage()!, nil)
  guard CGImageDestinationFinalize(dest) else { fatalError("Could not write \(out.path)") }
  print("wrote \(out.path) (\(w)x\(h))")
}
