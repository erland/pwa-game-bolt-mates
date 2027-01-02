import SpriteKit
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
                } else if step.last == "w" {
                    view = core.blink()
                } else if step.last == "t" {
                    view = core.tick()
                } else if step.last == "s" {
                    view = core.sweep(turns: 3)
                } else {
                    view = core.use(robot: robot)
                }
            }
            XCTAssertTrue(view.solved, "Level \(level + 1)")
        }
    }

    /// Every drawing a level needs, along its whole solution, is in the app (a missing one asserts).
    func testDrawsEveryLevel() throws {
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "solutions", withExtension: "json"))
        let solutions = try JSONDecoder().decode([String].self, from: Data(contentsOf: url))
        let core = GameCore(bundle: Bundle(for: GameScene.self))
        let moves: [Character: Direction] = ["u": .up, "d": .down, "l": .left, "r": .right]
        let board = BoardNode()
        let size = CGSize(width: 1720, height: 780)
        for (level, solution) in solutions.enumerated() {
            board.show(core.load(level: level), active: [0, 1], fitting: size)
            for step in solution.split(separator: " ") {
                let robot = step.first!.wholeNumberValue!
                let view = step.last == "w" ? core.blink()
                    : step.last == "t" ? core.tick()
                    : step.last == "s" ? core.sweep(turns: 3)
                    : moves[step.last!].map { core.move(robot: robot, $0) } ?? core.use(robot: robot)
                board.show(view, active: [robot], fitting: size)
                for name in view.sounds {
                    XCTAssertNotNil(Bundle(for: GameScene.self).url(forResource: name, withExtension: "wav"), name)
                }
            }
        }
    }

    func testRestart() {
        let core = GameCore(bundle: Bundle(for: GameScene.self))
        let start = core.load(level: 0)
        XCTAssertNotEqual(core.move(robot: 0, .down).robots[0].position, start.robots[0].position)
        XCTAssertEqual(core.restart().robots[0].position, start.robots[0].position)
    }
}
