import XCTest
@testable import BoltMates

/// Proves that the shared core runs in JavaScriptCore on tvOS. The rules themselves are
/// tested once, in TypeScript.
final class GameCoreTests: XCTestCase {
    /// Shortest solutions from src/core/solver.ts: robot number, then u/d/l/r or a (Använd).
    private let solutions = [
        "0d 0r 0r 1r 0r 0r 0r 0r 1r 1r 0u 0r 0r 1r 1r 1r 1r 1r",
        "0r 0r 0r 0r 0u 0a 0r 0r 0r 0u 1r 1r 1r 1r 1r 1r 0a 0r 0r 1r 1r 1r",
        "0r 0r 0u 0a 0a 0a 0d 0r 0r 0r 1u 1r 1r 1r 1r 1a 1d 1d",
        "0u 0u 1u 1u 1r 0u 0r 0d 0l 0d 0l 0r 1r 0a 0u 0u 0l 1u 1u",
        "0r 1l 0u 0u 0l 0a 0r 0d 0d 0a 0r 0r 0a 0d 1r 1u 1r 1d 1r",
    ]

    func testSolvesTheFirstLevels() {
        let core = GameCore(bundle: Bundle(for: GameScene.self))
        let moves: [Character: Direction] = ["u": .up, "d": .down, "l": .left, "r": .right]
        for (level, solution) in solutions.enumerated() {
            var view = core.load(level: level)
            XCTAssertFalse(view.solved)
            for step in solution.split(separator: " ") {
                let robot = step.first!.wholeNumberValue!
                if let direction = moves[step.last!] {
                    view = core.move(robot: robot, direction)
                } else {
                    view = core.use(robot: robot)
                }
            }
            XCTAssertTrue(view.solved, "Level \(level + 1)")
        }
    }

    func testUndo() {
        let core = GameCore(bundle: Bundle(for: GameScene.self))
        let start = core.load(level: 0)
        XCTAssertTrue(core.move(robot: 0, .down).canUndo)
        XCTAssertEqual(core.undo().robots[0].position, start.robots[0].position)
    }
}
