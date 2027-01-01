#if DEBUG
import SpriteKit

/// For finding stutter on a real Apple TV: the longest frame and the slowest step of the last
/// second. At 60 Hz a frame should take 17 ms.
final class TimingNode: SKNode {
    private let label = SKLabelNode(fontNamed: Fonts.regular)
    private var elapsed: TimeInterval = 0
    private var longestFrame: TimeInterval = 0
    private var slowestStep: TimeInterval = 0

    override init() {
        super.init()
        label.fontSize = 28
        label.fontColor = Palette.text
        label.horizontalAlignmentMode = .left
        addChild(label)
        zPosition = 100
    }

    required init?(coder: NSCoder) { fatalError("not used") }

    func frame(_ duration: TimeInterval) {
        longestFrame = max(longestFrame, duration)
        elapsed += duration
        guard elapsed >= 1 else { return }
        label.text = String(format: "bild %.0f ms, steg %.0f ms", longestFrame * 1000, slowestStep * 1000)
        elapsed = 0
        longestFrame = 0
        slowestStep = 0
    }

    func step(_ duration: TimeInterval) {
        slowestStep = max(slowestStep, duration)
    }
}
#endif
