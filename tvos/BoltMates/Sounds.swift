import AVFoundation

/// Plays the sound effects in Sound/. Which sounds, and when, is decided by the game core.
///
/// Starting a sound can take longer than a frame, so the players live on a queue of their own
/// and the drawing never waits for them.
final class Sounds {
    private let queue = DispatchQueue(label: "sounds", qos: .userInteractive)
    /// Only touched on `queue`.
    private var players: [String: AVAudioPlayer] = [:]

    var enabled: Bool = !UserDefaults.standard.bool(forKey: "muted") {
        didSet {
            UserDefaults.standard.set(!enabled, forKey: "muted")
            if !enabled { stopAll() }
        }
    }

    init() {
        queue.async {
            // Sound effects only: whatever the player is listening to keeps playing.
            try? AVAudioSession.sharedInstance().setCategory(.ambient)
            try? AVAudioSession.sharedInstance().setActive(true)
            // Loaded up front, so that the first step does not stumble.
            for url in Bundle.main.urls(forResourcesWithExtension: "wav", subdirectory: nil) ?? [] {
                _ = self.player(url.deletingPathExtension().lastPathComponent)
            }
        }
    }

    func play(_ name: String, from time: TimeInterval = 0) {
        guard enabled else { return }
        queue.async {
            guard let player = self.player(name) else { return }
            player.currentTime = time
            player.play()
        }
    }

    func play(_ names: [String]) {
        names.forEach { play($0) }
    }

    /// Waits for the queue, so this is only for the rare sound that may need restarting.
    func isPlaying(_ name: String) -> Bool { queue.sync { players[name]?.isPlaying ?? false } }

    func stop(_ name: String) {
        queue.async { self.players[name]?.stop() }
    }

    func stopAll() {
        queue.async { self.players.values.forEach { $0.stop() } }
    }

    private func player(_ name: String) -> AVAudioPlayer? {
        if let player = players[name] { return player }
        guard let url = Bundle.main.url(forResource: name, withExtension: "wav"),
              let player = try? AVAudioPlayer(contentsOf: url)
        else {
            assertionFailure("Missing sound \(name). Run: npm run build:sound")
            return nil
        }
        player.prepareToPlay()
        players[name] = player
        return player
    }
}
