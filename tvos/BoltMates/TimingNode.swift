#if DEBUG
import SpriteKit

/// For finding stutter on a real Apple TV, over the last second:
/// - the longest frame (17 ms at 60 Hz, 20 ms at 50 Hz) and the slowest step in the game core
/// - the longest stop between two movements of a robot, in frames
/// - the shortest and longest time between two steps, and how often a direction was pressed anew
final class TimingNode: SKNode {
    private let label = SKLabelNode(fontNamed: Fonts.regular)
    private var clock: TimeInterval = 0
    private var shownAt: TimeInterval = 0
    private var longestFrame: TimeInterval = 0
    private var slowestStep: TimeInterval = 0
    private var stepAt: TimeInterval?
    private var intervals: [TimeInterval] = []
    private var still = 0
    private var hasMoved = false
    private var longestStop = 0
    private var presses = 0
    private var source = "-"
    private var gap = "-"

    override init() {
        super.init()
        label.fontSize = 28
        label.fontColor = Palette.text
        label.horizontalAlignmentMode = .left
        label.verticalAlignmentMode = .top
        label.numberOfLines = 0
        addChild(label)
        zPosition = 100
    }

    required init?(coder: NSCoder) { fatalError("not used") }

    func frame(_ duration: TimeInterval) {
        clock += duration
        longestFrame = max(longestFrame, duration)
        guard clock - shownAt >= 1 else { return }
        var pace = "-"
        if let low = intervals.min(), let high = intervals.max() {
            pace = String(format: "%.0f–%.0f ms", low * 1000, high * 1000)
        }
        label.text = String(
            format: "bild %.0f ms, steg %.0f ms\nstopp %d bilder, tryck %d\ntakt %@\nkälla %@, glapp %@",
            longestFrame * 1000, slowestStep * 1000, longestStop, presses, pace, source, gap
        )
        shownAt = clock
        longestFrame = 0
        slowestStep = 0
        longestStop = 0
        presses = 0
        intervals = []
    }

    func press(_ count: Int, from control: String, after released: TimeInterval?) {
        guard count > 0 else { return }
        presses += count
        source = control
        // Kept on screen until the next one, so that it can be read.
        if let released { gap = String(format: "%.0f ms", released * 1000) }
    }

    /// A step was taken, and the game core needed this long for it.
    func step(_ duration: TimeInterval) {
        slowestStep = max(slowestStep, duration)
        // A longer pause is the player letting go.
        if let stepAt, clock - stepAt < 0.5 { intervals.append(clock - stepAt) }
        stepAt = clock
    }

    func motion(_ moving: Bool) {
        if moving {
            if still <= 20 { longestStop = max(longestStop, still) }
            still = 0
            hasMoved = true
        } else if hasMoved {
            still += 1
        }
    }
}
#endif
