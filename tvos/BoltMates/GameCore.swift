import Foundation
import JavaScriptCore

/// Runs the shared TypeScript game core (Resources/core.js). All rules live there; Swift only
/// sends commands and draws the view that comes back.
final class GameCore {
    private let context: JSContext
    private let api: JSValue
    let levelNames: [String]

    init(bundle: Bundle = .main) {
        guard let context = JSContext(),
              let url = bundle.url(forResource: "core", withExtension: "js"),
              let source = try? String(contentsOf: url, encoding: .utf8)
        else { fatalError("core.js is missing from the app bundle. Run: npm run build:core") }
        context.exceptionHandler = { _, error in
            assertionFailure("core.js: \(error?.toString() ?? "unknown error")")
        }
        context.evaluateScript(source, withSourceURL: url)
        guard let api = context.objectForKeyedSubscript("BoltMates"), api.isObject else {
            fatalError("core.js does not define BoltMates")
        }
        self.context = context
        self.api = api
        levelNames = Self.decode(api.invokeMethod("levels", withArguments: []))
    }

    func load(level: Int) -> GameView { call("load", level) }
    func move(robot: Int, _ direction: Direction) -> GameView { call("command", robot, direction.rawValue) }
    func steer(robot: Int, _ direction: Direction) -> GameView { call("steer", robot, direction.rawValue) }
    func use(robot: Int) -> GameView { call("command", robot, "action") }
    func tick() -> GameView { call("tick") }
    func sweep(turns: Int = 1, rolling: [Int] = []) -> GameView { call("sweep", turns, rolling) }
    func blink() -> GameView { call("blink") }
    func collapse() -> GameView { call("collapse") }
    func restart() -> GameView { call("restart") }

    func tip(active: Int, coop: Bool, device: String) -> Tip {
        Self.decode(api.invokeMethod("tip", withArguments: [active, coop, device]))
    }
    func loadTips(_ seen: String) { _ = api.invokeMethod("loadTips", withArguments: [seen]) }
    func switched() { _ = api.invokeMethod("switched", withArguments: []) }
    func help(device: String) -> [String] {
        Self.decode(api.invokeMethod("help", withArguments: [device]))
    }

    private func call(_ method: String, _ arguments: Any...) -> GameView {
        Self.decode(api.invokeMethod(method, withArguments: arguments))
    }

    private static func decode<T: Decodable>(_ value: JSValue?) -> T {
        do {
            return try JSONDecoder().decode(T.self, from: Data((value?.toString() ?? "").utf8))
        } catch {
            fatalError("Unexpected answer from core.js: \(error)")
        }
    }
}
