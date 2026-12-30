import Foundation

/// Mirrors the JSON produced by src/native/bridge.ts.
struct GameView: Decodable {
    let index: Int
    let name: String
    let hint: String
    let width: Int
    let height: Int
    let tiles: [Tile]
    let robots: [Robot]
    let boxes: [Box]
    let solved: Bool
    let canUndo: Bool
}

struct Tile: Decodable {
    let kind: Kind
    /// Letter shared by a button and its door.
    let id: String?
    /// Button pressed, door open or exit powered.
    let active: Bool?
    /// The module lying on a workbench.
    let module: String?

    enum Kind: String, Decodable {
        case void, wall, floor, pit, exit, socket, tube, hurdle, bench, button, door
    }
}

struct GridPoint: Decodable, Equatable {
    let x: Int
    let y: Int
}

/// A crate, or a power cell.
struct Box: Decodable {
    let x: Int
    let y: Int
    let cell: Bool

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

    var position: GridPoint { GridPoint(x: x, y: y) }
}
