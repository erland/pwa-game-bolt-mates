import AVFoundation

/// Plays the sound effects in Sound/. Which sounds, and when, is decided by the game core.
final class Sounds {
    private var players: [String: AVAudioPlayer] = [:]

    var enabled: Bool = !UserDefaults.standard.bool(forKey: "muted") {
        didSet {
            UserDefaults.standard.set(!enabled, forKey: "muted")
            if !enabled { stopAll() }
        }
    }

    init() {
        // Sound effects only: whatever the player is listening to keeps playing.
        try? AVAudioSession.sharedInstance().setCategory(.ambient)
    }

    func play(_ name: String, from time: TimeInterval = 0) {
        guard enabled, let player = player(name) else { return }
        player.currentTime = time
        player.play()
    }

    func play(_ names: [String]) {
        names.forEach { play($0) }
    }

    func isPlaying(_ name: String) -> Bool { players[name]?.isPlaying ?? false }

    func stop(_ name: String) { players[name]?.stop() }

    func stopAll() { players.values.forEach { $0.stop() } }

    private func player(_ name: String) -> AVAudioPlayer? {
        if let player = players[name] { return player }
        guard let url = Bundle.main.url(forResource: name, withExtension: "wav"),
              let player = try? AVAudioPlayer(contentsOf: url)
        else {
            assertionFailure("Missing sound \(name). Run: npm run build:sound")
            return nil
        }
        players[name] = player
        return player
    }
}
