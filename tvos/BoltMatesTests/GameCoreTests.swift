import XCTest
@testable import BoltMates

/// Proves that the shared core runs in JavaScriptCore on tvOS. The rules themselves are
/// tested once, in TypeScript.
final class GameCoreTests: XCTestCase {
    func testSolvesEveryLevel() throws {
        // One solution per level: robot number, then u/d/l/r or a (Använd). The same file is
        // checked against core.js on Linux, in tests/core-bundle.test.ts.
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "solutions", withExtension: "json"))
        let solutions = try JSONDecoder().decode([String].self, from: Data(contentsOf: url))
        let core = GameCore(bundle: Bundle(for: GameScene.self))
        let moves: [Character: Direction] = ["u": .up, "d": .down, "l": .left, "r": .right]
        XCTAssertEqual(solutions.count, core.levelNames.count)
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
