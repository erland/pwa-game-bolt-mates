import SpriteKit

/// Something that stands on the grid and can move: a robot, a crate or a power cell.
class PieceNode: SKNode {
    /// Where the piece is heading, so that redrawing does not restart a move.
    var target: CGPoint?
    /// The grid square of the target.
    var square: GridPoint?
    /// On its way through a teleport, which moves it without rolling.
    var isWarping = false
    /// Time per square on the way there.
    var pace = Repeater.step
}
