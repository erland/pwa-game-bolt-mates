import UIKit

extension UIColor {
    convenience init(hex: UInt32) {
        self.init(
            red: CGFloat((hex >> 16) & 0xff) / 255,
            green: CGFloat((hex >> 8) & 0xff) / 255,
            blue: CGFloat(hex & 0xff) / 255,
            alpha: 1
        )
    }
}

/// Same colours as the web prototype. Most of the look is in the drawings in art/.
enum Palette {
    static let background = UIColor(hex: 0x241a16)
    static let ink = UIColor(hex: 0x3a2418)
    static let text = UIColor(hex: 0xfff1d6)
    static let dimText = UIColor(hex: 0xcbb3a0)
    static let button = UIColor(hex: 0x4a342a)
    static let buttonEdge = UIColor(hex: 0x7a5a48)
    static let shade = UIColor(hex: 0x180e0a).withAlphaComponent(0.88)
    static let rim = UIColor(hex: 0xc9b29c)
    static let pit = UIColor(hex: 0x1a0d08)
    static let tunnelStone = UIColor(hex: 0x3d332e)
    static let grating = UIColor(hex: 0x4a3b36)
    static let warp = UIColor(hex: 0x78e6ff)
    static let cheer = [UIColor(hex: 0xf7943e), UIColor(hex: 0x45c2b4)]
    static let confetti = UIColor(hex: 0xfff3b0)
    static let radar = UIColor(hex: 0x6eff96)
    static let radarArm = UIColor(hex: 0xbeffc8)
    static let watched = UIColor(hex: 0xffe25a)
    static let alarm = UIColor(hex: 0xff3c32)
    static let lanternLight = UIColor(hex: 0xffd45c)
    static let pitEdge = UIColor(hex: 0x4a2c1f)
    static let shadow = UIColor(hex: 0x28120a).withAlphaComponent(0.32)
    static let ring = UIColor(hex: 0xffe9a8)
    static let dust = UIColor(hex: 0xf5dec3).withAlphaComponent(0.45)
    static let magnet = UIColor(hex: 0xff5a5a)
    static let laser = UIColor(hex: 0xff3b3b)
    static let laserCore = UIColor(hex: 0xffe3e3)
    static let fireGlow = UIColor(hex: 0xff8c28)
    static let spark = UIColor(hex: 0xffc24d)
    static let warning = UIColor(hex: 0xff6a3d)
    static let passageShade = UIColor(hex: 0x1e0c04).withAlphaComponent(0.18)
    static let soot = UIColor(hex: 0x190c08).withAlphaComponent(0.9)
    static let smoke = UIColor(hex: 0x463c37).withAlphaComponent(0.55)
    static let robots = [UIColor(hex: 0xff9f43), UIColor(hex: 0x4dd4c6)]
    static let cellGlow = UIColor(hex: 0xb6ff7a)
}

enum Fonts {
    static let bold = "HelveticaNeue-Bold"
    static let regular = "HelveticaNeue"
}
