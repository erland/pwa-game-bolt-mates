import Foundation

/// Fires once on press, then repeats while held. `update` is called every frame, so that the
/// steps keep time with what is drawn.
final class Repeater {
    /// How long a piece takes to roll one square, and so the time between steps while held.
    static let step: TimeInterval = 1.0 / 6
    /// How long a direction has to be held before it repeats, so that a tap is one step.
    static let hold: TimeInterval = 0.3

    /// A direction let go for less than this counts as still held. Some controllers, and clicks
    /// on the Siri Remote, drop out for a moment although the player has not moved their thumb.
    static let grace: TimeInterval = 0.1

    private final class Held {
        let fire: (Bool) -> Void
        var wait = Repeater.hold
        /// How long it has been let go, or nil while held.
        var released: TimeInterval?

        init(_ fire: @escaping (Bool) -> Void) { self.fire = fire }
    }

    private var held: [String: Held] = [:]
    /// Called when a direction has been let go.
    var onRelease: () -> Void = {}

    /// `fire` is told whether it is the step that the press begins with.
    func press(_ id: String, fire: @escaping (Bool) -> Void) {
        if let key = held[id] {
            key.released = nil
            return
        }
        // Registered before firing, so that `fire` may release it again (a menu opening, say).
        held[id] = Held(fire)
        fire(true)
    }

    func update(_ elapsed: TimeInterval) {
        for (id, key) in held {
            guard held[id] === key else { continue }
            key.wait -= elapsed
            if let released = key.released {
                // No steps while let go.
                key.released = released + elapsed
                if released + elapsed >= Self.grace {
                    held[id] = nil
                    onRelease()
                }
                continue
            }
            // The margin swallows rounding errors in the frame times.
            guard key.wait <= 0.0005 else { continue }
            // What is left over counts towards the next step, so the pace does not drift.
            key.wait = max(0, key.wait + Self.step)
            key.fire(false)
        }
    }

    func release(_ id: String) {
        held[id]?.released = 0
    }

    func releaseAll() {
        held.removeAll()
    }
}
