import Foundation

/// Fires once on press, then repeats while held.
final class Repeater {
    private var timers: [String: Timer] = [:]

    func press(_ id: String, delay: TimeInterval = 0.23, interval: TimeInterval = 0.14, fire: @escaping () -> Void) {
        guard timers[id] == nil else { return }
        // Scheduled before firing, so that `fire` may release it again (a menu opening, say).
        timers[id] = Timer.scheduledTimer(withTimeInterval: delay, repeats: false) { [weak self] _ in
            fire()
            self?.timers[id] = Timer.scheduledTimer(withTimeInterval: interval, repeats: true) { _ in fire() }
        }
        fire()
    }

    func release(_ id: String) {
        timers.removeValue(forKey: id)?.invalidate()
    }

    func releaseAll() {
        timers.values.forEach { $0.invalidate() }
        timers.removeAll()
    }
}
