import SpriteKit

/// Something that stands on the grid and can move: a robot, a crate or a power cell.
class PieceNode: SKNode {
    /// Where the piece is heading, so that redrawing does not restart a move.
    var target: CGPoint?
    var hasFallen = false
}
