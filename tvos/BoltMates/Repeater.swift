import Foundation

/// Fires once on press, then repeats while held. `update` is called every frame, so that the
/// steps keep time with what is drawn.
final class Repeater {
    /// How long a piece takes to roll one square, and so the time between steps while held.
    static let step: TimeInterval = 1.0 / 6
    /// How long a direction has to be held before it repeats, so that a tap is one step.
    static let hold: TimeInterval = 0.22

    private final class Held {
        let fire: () -> Void
        var wait = Repeater.hold

        init(_ fire: @escaping () -> Void) { self.fire = fire }
    }

    private var held: [String: Held] = [:]

    func press(_ id: String, fire: @escaping () -> Void) {
        guard held[id] == nil else { return }
        // Registered before firing, so that `fire` may release it again (a menu opening, say).
        held[id] = Held(fire)
        fire()
    }

    func update(_ elapsed: TimeInterval) {
        for (id, key) in held {
            guard held[id] === key else { continue }
            key.wait -= elapsed
            // The margin swallows rounding errors in the frame times.
            guard key.wait <= 0.0005 else { continue }
            // What is left over counts towards the next step, so the pace does not drift.
            key.wait = max(0, key.wait + Self.step)
            key.fire()
        }
    }

    func release(_ id: String) {
        held[id] = nil
    }

    func releaseAll() {
        held.removeAll()
    }
}
