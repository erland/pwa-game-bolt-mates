import Foundation

/// Mirrors the JSON produced by src/native/bridge.ts.
/// A camera and how many squares ahead each of its three lanes is clear: left, middle, right.
struct Cone: Decodable {
    let x: Int
    let y: Int
    let dir: Direction
    let lanes: [Int]
}

struct GameView: Decodable {
    let index: Int
    let name: String
    let hint: String
    let width: Int
    let height: Int
    let tiles: [Tile]
    let robots: [Robot]
    let boxes: [Box]
    /// Tiles that laser light reaches right now.
    let beams: [Beam]
    /// Squares that lanterns light.
    let light: [GridPoint]
    /// The time between two steps of the belts, in seconds, or 0 when none are running.
    let beltTime: Double
    /// Where the blinking lasers that are off now will shine.
    let lit: Bool
    /// How long the blinking lasers stay as they are, in seconds, or 0 on a level without any.
    let blinkTime: Double
    /// How long before lighting up they should warn.
    let blinkWarn: Double
    /// "fire", "laser", "fall" or "radar" when a robot has been destroyed.
    let lost: String?
    /// The robots that have just been destroyed.
    let destroyed: [Int]
    /// The robot that a cracked floor is about to give way under.
    let cracking: Cracking?
    /// How long the floor holds, in seconds.
    let crackTime: Double
    let solved: Bool
    /// The squares that cameras watch, and whether they see a robot there.
    let cones: [Cone]
    let alarm: Bool
    /// Where the radars stand, how far their beams have turned, and how long until the next turn, in
    /// seconds.
    let radars: [GridPoint]
    let sweep: Int
    /// The robots that the latest turn of the radars reached standing still.
    let echoes: [Int]
    let radarTime: Double
    /// What the latest command sounded like: names of files in Sound/.
    let sounds: [String]
}

struct Tile: Decodable {
    let kind: Kind
    /// Letter shared by a button and its door.
    let id: String?
    /// Button pressed, door open or exit powered.
    let active: Bool?
    /// The module lying on a workbench.
    let module: String?
    /// Which way a laser points.
    let dir: Direction?
    /// A laser that goes on and off by itself.
    let blinking: Bool?
    /// The robot that a laser plate reacts to.
    let robot: Int?
    /// Ice that the ice beam made, and whether it spans a gap.
    let frozen: Bool?
    let bridge: Bool?

    enum Kind: String, Decodable {
        case void, wall, floor, pit, exit, socket, tube, hurdle, bench, button, door
        case elevator, tunnel, belt, receiver, hidden, camera, radar
        case fire, ice, crack, vent, shrinker, teleport, emitter, sensor
    }
}

struct GridPoint: Decodable, Equatable {
    let x: Int
    let y: Int
}

struct Cracking: Decodable, Equatable {
    let robot: Int
    let x: Int
    let y: Int
}

struct Beam: Decodable {
    let x: Int
    let y: Int
    let horizontal: Bool
    /// On a mirror square the light only goes from the middle to this side.
    let half: Direction?
}

/// A crate, or a power cell.
struct Box: Decodable {
    let id: Int
    let x: Int
    let y: Int
    let cell: Bool
    let glass: Bool
    /// "/" or "\\" for a crate carrying a mirror.
    let mirror: String?

    var position: GridPoint { GridPoint(x: x, y: y) }
}

enum Direction: String, Decodable, CaseIterable {
    case up, down, left, right

    var delta: (x: Int, y: Int) {
        switch self {
        case .up: return (0, -1)
        case .down: return (0, 1)
        case .left: return (-1, 0)
        case .right: return (1, 0)
        }
    }
}

struct Robot: Decodable {
    let x: Int
    let y: Int
    let dir: Direction
    let module: String
    /// Distance to the box the magnet would grab, if any.
    let magnetDistance: Int?
    /// On the other robot's back.
    let carried: Bool
    let small: Bool
    /// Down at tunnel level.
    let below: Bool

    var position: GridPoint { GridPoint(x: x, y: y) }
}

/// A short tip for a new player, and the tips seen so far, to be stored.
struct Tip: Decodable {
    let text: String?
    let seen: [String]
}
