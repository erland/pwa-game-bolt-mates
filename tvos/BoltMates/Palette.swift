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

/// Same colours as the web prototype.
enum Palette {
    static let background = UIColor(hex: 0x14171f)
    static let ink = UIColor(hex: 0x14171f)
    static let text = UIColor(hex: 0xe8eaf0)
    static let dimText = UIColor(hex: 0xaab1c5)
    static let wall = UIColor(hex: 0x3b4254)
    static let wallTop = UIColor(hex: 0x4a5268)
    static let pit = UIColor(hex: 0x07080b)
    static let pitEdge = UIColor(hex: 0x1b1f2a)
    static let floorEdge = UIColor(hex: 0x232835)
    static let floor = UIColor(hex: 0x272d3c)
    static let exit = UIColor(hex: 0x1f5c3a)
    static let exitArrow = UIColor(hex: 0x7ee2a0)
    static let box = UIColor(hex: 0xa9713d)
    static let boxEdge = UIColor(hex: 0x6e4522)
    static let magnet = UIColor(hex: 0xff5a5a)
    static let exitClosed = UIColor(hex: 0x3a3f4d)
    static let exitClosedArrow = UIColor(hex: 0x6b7286)
    static let cell = UIColor(hex: 0x9be564)
    static let looseCell = UIColor(hex: 0x3f6b4f)
    static let cellCap = UIColor(hex: 0xc9ced9)
    static let tube = UIColor(hex: 0x141821)
    static let tubeRail = UIColor(hex: 0x6b7a99)
    static let piston = UIColor(hex: 0x7db8ff)
    static let lift = UIColor(hex: 0xffe066)
    static let bench = UIColor(hex: 0x5a4a7a)
    static let fireBed = UIColor(hex: 0x5c1f14)
    static let fire = UIColor(hex: 0xff6b35)
    static let flame = UIColor(hex: 0xffc43d)
    static let ice = UIColor(hex: 0x9fcde6)
    static let frost = UIColor(hex: 0xe8f7ff)
    static let crack = UIColor(hex: 0x8a93ab)
    static let shrinker = UIColor(hex: 0x6d3fa0)
    static let shrinkerMark = UIColor(hex: 0xf0dcff)
    static let teleport = UIColor(hex: 0x35d0ff)
    static let laser = UIColor(hex: 0xff3b3b)
    static let glass = UIColor(hex: 0xd8f6ff)
    static let button = UIColor(hex: 0x2b3142)
    static let buttonEdge = UIColor(hex: 0x444c63)
    static let robots = [UIColor(hex: 0xff9f43), UIColor(hex: 0x4dd4c6)]

    static func door(_ id: String) -> UIColor {
        switch id {
        case "a": return UIColor(hex: 0xe8c547)
        case "b": return UIColor(hex: 0xc084fc)
        case "c": return UIColor(hex: 0x60a5fa)
        default: return UIColor(hex: 0xf472b6)
        }
    }
}

enum Fonts {
    static let bold = "HelveticaNeue-Bold"
    static let regular = "HelveticaNeue"
}
